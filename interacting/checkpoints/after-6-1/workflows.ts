import {
  allHandlersFinished,
  ApplicationFailure,
  CancellationScope,
  condition,
  continueAsNew,
  getExternalWorkflowHandle,
  isCancellation,
  log,
  proxyActivities,
  setDefaultSignalHandler,
  setHandler,
  sleep,
  upsertSearchAttributes,
  workflowInfo,
} from '@temporalio/workflow';
import type * as activities from './activities';
import {
  addChargeSignal,
  getStatusQuery,
  getTabQuery,
  parcelDeliveredSignal,
  updateInstructionsSignal,
} from './messages';
import { STAGE_KEY } from './searchAttributes';
import type {
  BookingResult,
  CourierAssignment,
  CourierRequest,
  DeliveryReport,
  DeliveryRequest,
  Stage,
  TabState,
} from './shared';

const { getQuote, applyPromo, writeReceipt, sendFollowUp, sendCancellationNotice, withdrawJob } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 seconds',
  retry: {
    initialInterval: '1 second',
    backoffCoefficient: 2,
    maximumInterval: '10 seconds',
  },
});

// Lesson 6.1: the courier's app completes requestCourier from outside, so nothing on the Worker heartbeats.
// startToCloseTimeout is the only limit on an answer that never comes; COURIER_WAIT below is shorter.
const { requestCourier } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 hour',
});

// Lesson 5.3: how long a booking waits for a courier before giving up. Short so you can watch it; a real one would be longer.
const COURIER_WAIT = '45 seconds';

// Lesson 5.3: wait for a courier, but not forever.
async function waitForCourier(request: CourierRequest): Promise<CourierAssignment> {
  try {
    // A child scope that cancels itself (and so requestCourier) when the time is up.
    return await CancellationScope.withTimeout(COURIER_WAIT, () => requestCourier(request));
  } catch (err) {
    // Our own scope wasn't canceled, so it was the timeout: report that, not a customer cancel.
    if (isCancellation(err) && !CancellationScope.current().consideredCancelled) {
      // Nothing on the Worker hears this cancel any more (lesson 6.1), so take the job down ourselves.
      await CancellationScope.nonCancellable(() => withdrawJob({ workflowId: request.workflowId }));
      throw ApplicationFailure.nonRetryable(`No courier accepted within ${COURIER_WAIT}`, 'NoCourier');
    }
    throw err;
  }
}

// How long after a booking to ask the customer how it went.
const FOLLOW_UP_DELAY = '30 seconds';

export async function greetCustomer(name: string): Promise<string> {
  return `Hello, ${name}! Thanks for flying with Parcel Pigeon.`;
}

export async function bookDelivery(request: DeliveryRequest): Promise<BookingResult> {
  // Handlers first, before the first await, so no message arrives before its handler (lesson 2.2).
  let delivery: DeliveryReport | undefined;
  setHandler(parcelDeliveredSignal, (report) => {
    delivery = report;
  });
  let instructions = request.instructions;
  setHandler(updateInstructionsSignal, (newInstructions) => {
    instructions = newInstructions;
    log.info('Instructions changed', { instructions });
  });
  // Queries only read: return a value, change nothing (lesson 3.1).
  let stage: Stage = 'booked';
  // The stage lives in a variable (for the getStatus Query) and in a Search Attribute (for List Filters, lesson 4.2).
  const setStage = (next: Stage) => {
    stage = next;
    upsertSearchAttributes([{ key: STAGE_KEY, value: next }]);
  };
  let assignedCourier: string | undefined;
  setHandler(getStatusQuery, () => ({ stage, instructions, deliveredBy: delivery?.courier, assignedCourier }));
  // Any Signal name without its own handler lands here, so a typo shows up in the Worker's log.
  setDefaultSignalHandler((signalName) => {
    log.warn('Signal with no handler', { signalName });
  });

  log.info('Booking started', { customer: request.customer, zone: request.zone });
  let quote = await getQuote({ zone: request.zone });
  log.info('Quote received', { price: quote.price });
  setStage('quoted');
  if (request.promoCode) {
    quote = await applyPromo({ quote, promoCode: request.promoCode });
  }
  const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
  const receiptPath = await writeReceipt({
    workflowId: workflowInfo().workflowId,
    customer: request.customer,
    confirmation,
    instructions: request.instructions,
  });
  setStage('receipt-written');
  log.info('Receipt written', { receiptPath });
  // Lesson 5.1: from here on, a customer may cancel. Cancellation arrives as an error at whatever we're awaiting.
  try {
    // Lesson 5.2: post a job and wait until a courier takes it.
    setStage('awaiting-courier');
    const assignment = await waitForCourier({ workflowId: workflowInfo().workflowId, zone: request.zone, instructions });
    assignedCourier = assignment.courier;
    log.info('Courier assigned', { assignedCourier });
    setStage('out-for-delivery');
    // Wait, for as long as it takes, until the parcelDelivered Signal's handler has set `delivery`.
    await condition(() => delivery !== undefined);
    const deliveredBy = delivery!.courier;
    if (deliveredBy !== assignedCourier) {
      // Two facts, kept apart: who took the job and who handed the parcel over.
      log.warn(`Delivered by ${deliveredBy}, but the job was assigned to ${assignedCourier}`);
    }
    setStage('delivered');
    let billing: BookingResult['billing'];
    if (request.account) {
      // Put this delivery on the account's tab: a Signal from one Workflow to another (lesson 2.4).
      const tab = getExternalWorkflowHandle(`account-${request.account}`);
      try {
        await tab.signal(addChargeSignal, { orderNumber: workflowInfo().workflowId, price: quote.price });
        billing = 'recorded';
        log.info('Charge sent to the account tab', { account: request.account, price: quote.price });
      } catch (err) {
        // The parcel was delivered; a missing tab is finance's problem, not a reason to fail the booking.
        billing = 'not recorded';
        log.error('Could not charge the account tab', { account: request.account, error: err });
      }
    }
    log.info('Delivered; waiting before the follow-up', { deliveredBy, delay: FOLLOW_UP_DELAY });
    await sleep(FOLLOW_UP_DELAY);
    await sendFollowUp({ workflowId: workflowInfo().workflowId, customer: request.customer });
    setStage('follow-up-sent');
    log.info('Booking complete');
    return { confirmation, receiptPath, assignedCourier, deliveredBy, instructions, billing };
  } catch (err) {
    if (isCancellation(err)) {
      setStage('canceled');
      log.info('Booking canceled; telling the customer');
      // The booking's scope is canceled, so clean up in a scope that can't be canceled.
      await CancellationScope.nonCancellable(async () => {
        // Lesson 6.1: take the job off the board. Harmless if a courier already took it or it was never posted.
        await withdrawJob({ workflowId: workflowInfo().workflowId });
        await sendCancellationNotice({ workflowId: workflowInfo().workflowId, customer: request.customer });
      });
    }
    throw err; // let the booking end as Canceled
  }
}

// How many charges one run of an account tab handles before it continues as new (lesson 2.3).
// Small on purpose, so you can watch it happen. In production you'd rely on continueAsNewSuggested alone.
const CHARGES_PER_RUN = 3;

// One long-running Workflow per business account: Workflow ID account-<name> (lesson 2.3).
export async function accountTab(state: TabState): Promise<void> {
  const pending = [...state.pending];
  let { totalCents, charges } = state;
  // The handler only queues the charge. The main loop below does the adding up.
  setHandler(addChargeSignal, (charge) => {
    pending.push(charge);
  });
  setHandler(getTabQuery, () => ({ account: state.account, totalCents, charges, pending }));

  let chargesThisRun = 0;
  while (chargesThisRun < CHARGES_PER_RUN && !workflowInfo().continueAsNewSuggested) {
    await condition(() => pending.length > 0);
    const charge = pending.shift()!;
    totalCents += toCents(charge.price);
    charges += 1;
    chargesThisRun += 1;
    log.info('Charge added', { orderNumber: charge.orderNumber, price: charge.price, total: formatCents(totalCents) });
  }

  // Let any handler that's still running finish, then start a fresh run with the same Workflow ID.
  await condition(allHandlersFinished);
  log.info('Continuing as new', { charges, total: formatCents(totalCents), waiting: pending.length });
  // Carry the charges still waiting: anything not in the new run's input is gone.
  await continueAsNew<typeof accountTab>({ account: state.account, totalCents, charges, pending });
}

// Plain arithmetic is deterministic, so it can live in Workflow code (no Activity needed).
function toCents(price: string): number {
  return Math.round(Number(price.replace('$', '')) * 100);
}

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
