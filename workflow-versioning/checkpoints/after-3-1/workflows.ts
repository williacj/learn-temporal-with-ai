import { log, patched, proxyActivities, sleep, workflowInfo } from '@temporalio/workflow';
import type * as activities from './activities';
import type { BookingResult, DeliveryRequest } from './shared';

const { getQuote, applyPromo, assignCourier, writeReceipt, sendFollowUp } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 seconds',
  retry: {
    initialInterval: '1 second',
    backoffCoefficient: 2,
    maximumInterval: '10 seconds',
  },
});

// How long after a booking to ask the customer how it went.
const FOLLOW_UP_DELAY = '1 minute';

export async function greetCustomer(name: string): Promise<string> {
  return `Hello, ${name}! Thanks for flying with Parcel Pigeon.`;
}

export async function bookDelivery(request: DeliveryRequest): Promise<BookingResult> {
  log.info('Booking started', { customer: request.customer, zone: request.zone });
  let quote = await getQuote({ zone: request.zone });
  log.info('Quote received', { price: quote.price });
  if (request.promoCode) {
    quote = await applyPromo({ quote, promoCode: request.promoCode });
  }
  // Lesson 3.1: give the courier app a moment to catch up. Bookings already past this point replay without it.
  if (patched('courier-grace')) {
    await sleep('5 seconds');
  }
  const courier = await assignCourier({ workflowId: workflowInfo().workflowId, zone: quote.zone });
  const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}. Courier: ${courier}.`;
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
}
