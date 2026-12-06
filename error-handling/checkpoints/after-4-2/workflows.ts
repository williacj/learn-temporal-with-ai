import {
  ActivityFailure,
  ApplicationFailure,
  CancellationScope,
  log,
  proxyActivities,
  sleep,
  workflowInfo,
} from '@temporalio/workflow';
import type * as activities from './activities';
import type { BookingResult, Charge, DeliveryRequest } from './shared';

const { getQuote, applyPromo, writeReceipt, sendFollowUp } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 seconds',
  retry: {
    initialInterval: '1 second',
    backoffCoefficient: 2,
    maximumInterval: '10 seconds',
  },
});

// The card processor rate-limits callers that retry too eagerly, so charging backs off more gently.
const { chargeCard } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 seconds', // one attempt
  // All attempts together, retries included: then give up and fail the booking. (Minutes, in real life.)
  scheduleToCloseTimeout: '30 seconds',
  retry: {
    initialInterval: '2 seconds',
    backoffCoefficient: 2,
    maximumInterval: '30 seconds',
    // A declined or unknown card won't change by asking again: fail at once.
    nonRetryableErrorTypes: ['CardDeclined', 'UnknownCard'],
  },
});

// Finding a courier can take a while: up to five couriers, a couple of seconds each.
const { dispatchCourier } = proxyActivities<typeof activities>({
  startToCloseTimeout: '30 seconds',
  // No heartbeat for 5 seconds means the Worker is gone: retry now, not when the 30 seconds are up.
  heartbeatTimeout: '5 seconds',
  // On cancel, wait until the Activity has really stopped, so no courier can accept after we release.
  cancellationType: 'WAIT_CANCELLATION_COMPLETED',
  retry: {
    initialInterval: '1 second',
    backoffCoefficient: 2,
    maximumInterval: '10 seconds',
  },
});

// Undoing must keep trying until it works: no overall time limit, and no error that makes it give up.
const { refundCharges, releaseCourier } = proxyActivities<typeof activities>({
  startToCloseTimeout: '10 seconds',
  retry: {
    initialInterval: '2 seconds',
    backoffCoefficient: 2,
    maximumInterval: '30 seconds',
  },
});

// How long after a booking to ask the customer how it went.
const FOLLOW_UP_DELAY = '30 seconds';

export async function greetCustomer(name: string): Promise<string> {
  return `Hello, ${name}! Thanks for flying with Parcel Pigeon.`;
}

export async function bookDelivery(request: DeliveryRequest): Promise<BookingResult> {
  log.info('Booking started', { customer: request.customer, zone: request.zone });
  if (!request.card) {
    // Fail the booking before anything is charged or booked.
    throw ApplicationFailure.create({ type: 'MissingCard', message: `${request.customer} has no card on file` });
  }
  let quote = await getQuote({ zone: request.zone });
  log.info('Quote received', { price: quote.price });
  if (request.promoCode) {
    quote = await applyPromo({ quote, promoCode: request.promoCode });
  }
  // The undo for each step that changes something outside, newest first.
  const compensations: Array<() => Promise<unknown>> = [];
  try {
    // Register each undo BEFORE its step: a step can do its work and still fail (a lost reply).
    compensations.unshift(() => refundCharges({ reference: workflowInfo().workflowId }));
    let charge: Charge;
    try {
      charge = await chargeCard({
        reference: workflowInfo().workflowId,
        customer: request.customer,
        card: request.card,
        price: quote.price,
      });
    } catch (err) {
      // A declined card is the customer's problem to fix, so say so plainly. Keep the original as the cause.
      if (err instanceof ActivityFailure && err.cause instanceof ApplicationFailure && err.cause.type === 'CardDeclined') {
        throw ApplicationFailure.create({
          type: 'PaymentDeclined',
          message: `${request.customer}'s card was declined`,
          cause: err,
        });
      }
      throw err; // anything else: let it fail the booking as it is
    }
    log.info('Payment taken', { chargeId: charge.id });
    compensations.unshift(() => releaseCourier({ reference: workflowInfo().workflowId }));
    const { courier } = await dispatchCourier({ reference: workflowInfo().workflowId, zone: quote.zone });
    log.info('Courier assigned', { courier });
    const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
    const receiptPath = await writeReceipt({
      workflowId: workflowInfo().workflowId,
      customer: request.customer,
      confirmation,
      instructions: request.instructions,
    });
    log.info('Receipt written; waiting before the follow-up', { receiptPath, delay: FOLLOW_UP_DELAY });
    await sleep(FOLLOW_UP_DELAY);
    await sendFollowUp({ workflowId: workflowInfo().workflowId, customer: request.customer });
    log.info('Booking complete');
    return { confirmation, receiptPath };
  } catch (err) {
    log.warn('Booking did not complete; undoing its steps', { steps: compensations.length });
    // If the booking was canceled, this code runs in a canceled scope, where every new Activity is
    // canceled at once. Undoing must run anyway, so shield it from the cancellation.
    await CancellationScope.nonCancellable(async () => {
      for (const compensate of compensations) {
        try {
          await compensate();
        } catch (undoErr) {
          // Keep going: one undo failing must not stop the others. Logged so a person can follow up.
          log.error('An undo step failed', { error: undoErr });
        }
      }
    });
    throw err; // the booking still fails (or is canceled), with the original reason
  }
}
