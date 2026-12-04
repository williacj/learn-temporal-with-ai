import { log, proxyActivities, workflowInfo } from '@temporalio/workflow';
import type * as activities from './activities';
import type { BookingResult, DeliveryRequest } from './shared';

const { getQuote, writeReceipt } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 seconds',
  retry: {
    initialInterval: '1 second',
    backoffCoefficient: 2,
    maximumInterval: '10 seconds',
  },
});

export async function greetCustomer(name: string): Promise<string> {
  return `Hello, ${name}! Thanks for flying with Parcel Pigeon.`;
}

export async function bookDelivery(request: DeliveryRequest): Promise<BookingResult> {
  log.info('Booking started', { customer: request.customer, zone: request.zone });
  const quote = await getQuote({ zone: request.zone });
  log.info('Quote received', { price: quote.price });
  const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
  const receiptPath = await writeReceipt({
    workflowId: workflowInfo().workflowId,
    customer: request.customer,
    confirmation,
    instructions: request.instructions,
  });
  log.info('Booking complete', { receiptPath });
  return { confirmation, receiptPath };
}
