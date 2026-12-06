import {
  condition,
  log,
  proxyActivities,
  setDefaultSignalHandler,
  setHandler,
  sleep,
  workflowInfo,
} from '@temporalio/workflow';
import type * as activities from './activities';
import { parcelDeliveredSignal, updateInstructionsSignal } from './messages';
import type { BookingResult, DeliveryReport, DeliveryRequest } from './shared';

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
  // Any Signal name without its own handler lands here, so a typo shows up in the Worker's log.
  setDefaultSignalHandler((signalName) => {
    log.warn('Signal with no handler', { signalName });
  });

  log.info('Booking started', { customer: request.customer, zone: request.zone });
  let quote = await getQuote({ zone: request.zone });
  log.info('Quote received', { price: quote.price });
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
  log.info('Receipt written; waiting for delivery', { receiptPath });
  // Wait, for as long as it takes, until the parcelDelivered Signal's handler has set `delivery`.
  await condition(() => delivery !== undefined);
  const deliveredBy = delivery!.courier;
  log.info('Delivered; waiting before the follow-up', { deliveredBy, delay: FOLLOW_UP_DELAY });
  await sleep(FOLLOW_UP_DELAY);
  await sendFollowUp({ workflowId: workflowInfo().workflowId, customer: request.customer });
  log.info('Booking complete');
  return { confirmation, receiptPath, deliveredBy, instructions };
}
