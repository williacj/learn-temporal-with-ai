import { proxyActivities, workflowInfo } from '@temporalio/workflow';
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
  const quote = await getQuote({ zone: request.zone });
  const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
  const receiptPath = await writeReceipt({
    workflowId: workflowInfo().workflowId,
    customer: request.customer,
    confirmation,
    instructions: request.instructions,
  });
  return { confirmation, receiptPath };
}
