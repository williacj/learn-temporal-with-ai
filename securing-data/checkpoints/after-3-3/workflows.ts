import { ApplicationFailure, log, proxyActivities, sleep, workflowInfo } from '@temporalio/workflow';
import type * as activities from './activities';
import type { BookingResult, DeliveryRequest } from './shared';

const { getQuote, applyPromo, writeReceipt, sendFollowUp } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 seconds',
  retry: {
    initialInterval: '1 second',
    backoffCoefficient: 2,
    maximumInterval: '10 seconds',
  },
});

// How long after a booking to ask the customer how it went.
const FOLLOW_UP_DELAY = '30 seconds';

// The couriers' handheld app shows at most this many characters of instructions.
const MAX_INSTRUCTIONS = 200;

export async function greetCustomer(name: string): Promise<string> {
  return `Hello, ${name}! Thanks for flying with Parcel Pigeon.`;
}

export async function bookDelivery(request: DeliveryRequest): Promise<BookingResult> {
  log.info('Booking started', { customer: request.customer, zone: request.zone });
  if (request.instructions && request.instructions.length > MAX_INSTRUCTIONS) {
    // Say what's wrong without repeating the customer's text: errors are stored and shown too (lesson 3.3).
    throw ApplicationFailure.nonRetryable(
      `Instructions are ${request.instructions.length} characters; the courier app shows at most ${MAX_INSTRUCTIONS}`,
      'InstructionsTooLong',
    );
  }
  let quote = await getQuote({ zone: request.zone });
  log.info('Quote received', { price: quote.price });
  if (request.promoCode) {
    quote = await applyPromo({ quote, promoCode: request.promoCode });
  }
  let confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
  if (request.pickupAt) {
    // UTC, so the text doesn't depend on the Worker machine's time zone.
    const time = `${twoDigits(request.pickupAt.getUTCHours())}:${twoDigits(request.pickupAt.getUTCMinutes())}`;
    confirmation += ` Pickup at ${time} UTC.`;
  }
  const receiptPath = await writeReceipt({
    workflowId: workflowInfo().workflowId,
    customer: request.customer,
    confirmation,
    instructions: request.instructions,
    manifestLines: request.manifest ? request.manifest.trimEnd().split('\n').length : undefined,
  });
  log.info('Receipt written; waiting before the follow-up', { receiptPath, delay: FOLLOW_UP_DELAY });
  await sleep(FOLLOW_UP_DELAY);
  await sendFollowUp({ workflowId: workflowInfo().workflowId, customer: request.customer });
  log.info('Booking complete');
  return { confirmation, receiptPath };
}

function twoDigits(n: number): string {
  return String(n).padStart(2, '0');
}
