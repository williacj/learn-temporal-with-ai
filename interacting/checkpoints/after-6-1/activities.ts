import { activityInfo, ApplicationFailure, CompleteAsyncError, log } from '@temporalio/activity';
import { mkdir, writeFile } from 'node:fs/promises';
import { COURIER_URL, DISPATCH_URL } from './config';
import type {
  CancellationNoticeRequest,
  CourierAssignment,
  CourierRequest,
  FollowUpRequest,
  PromoRequest,
  Quote,
  QuoteRequest,
  ReceiptRequest,
} from './shared';

export async function getQuote(request: QuoteRequest): Promise<Quote> {
  log.info('Asking the courier service for a quote', { zone: request.zone });
  const response = await fetch(`${COURIER_URL}/quote?zone=${encodeURIComponent(request.zone)}`);
  if (response.status === 400) {
    // A bad zone will be just as bad on the next attempt, so don't retry it.
    const body = (await response.json()) as { error: string };
    throw ApplicationFailure.nonRetryable(body.error, 'UnknownZone');
  }
  if (!response.ok) {
    throw new Error(`Courier service returned HTTP ${response.status}`);
  }
  return (await response.json()) as Quote;
}

export async function writeReceipt(request: ReceiptRequest): Promise<string> {
  await mkdir('receipts', { recursive: true });
  const path = `receipts/${request.workflowId}.txt`;
  const lines = ['PARCEL PIGEON RECEIPT', `Customer: ${request.customer}`, request.confirmation];
  if (request.instructions) {
    lines.push(`Instructions: ${request.instructions}`);
  }
  lines.push(`Workflow ID: ${request.workflowId}`, '');
  // Overwriting the same file makes this safe to run twice, which can happen on a retry.
  await writeFile(path, lines.join('\n'));
  return path;
}

// Stands in for sending an email. Writing a file named after the Workflow ID keeps it safe to repeat.
export async function sendFollowUp(request: FollowUpRequest): Promise<string> {
  await mkdir('outbox', { recursive: true });
  const path = `outbox/${request.workflowId}.txt`;
  await writeFile(path, `To: ${request.customer}\nHow did Parcel Pigeon do? Reply with a score from 1 to 5.\n`);
  log.info('Follow-up sent', { path });
  return path;
}

// Lesson 5.1: tell the customer their booking was canceled. Like sendFollowUp, safe to repeat.
export async function sendCancellationNotice(request: CancellationNoticeRequest): Promise<string> {
  await mkdir('outbox', { recursive: true });
  const path = `outbox/${request.workflowId}-canceled.txt`;
  await writeFile(path, `To: ${request.customer}\nYour Parcel Pigeon booking ${request.workflowId} was canceled.\n`);
  log.info('Cancellation notice sent', { path });
  return path;
}

// Lesson 6.1: post a job on the dispatch board with this attempt's task token, then return without a result.
// The courier's app completes (or fails) this Activity later, from outside the Worker, using the token.
export async function requestCourier(request: CourierRequest): Promise<CourierAssignment> {
  // The token identifies this attempt of this Activity. It's binary, so send it as base64 text.
  const taskToken = Buffer.from(activityInfo().taskToken).toString('base64');
  const posted = await fetch(`${DISPATCH_URL}/jobs`, {
    method: 'POST',
    body: JSON.stringify({ id: request.workflowId, zone: request.zone, instructions: request.instructions, taskToken }),
  });
  if (!posted.ok) {
    throw new Error(`Dispatch board returned HTTP ${posted.status}`);
  }
  // Never log the token: anyone who has it can complete this Activity.
  log.info('Job posted; waiting for a courier to answer');
  // Not a failure: it tells the Worker "the result will come from somewhere else".
  throw new CompleteAsyncError();
}

// Lesson 6.1: take a job off the board when the booking no longer needs a courier. Safe to repeat.
export async function withdrawJob(request: { workflowId: string }): Promise<void> {
  const response = await fetch(`${DISPATCH_URL}/jobs/${encodeURIComponent(request.workflowId)}`, { method: 'DELETE' });
  // 404 means the job was never posted, which is fine: there's nothing to withdraw.
  if (!response.ok && response.status !== 404) {
    throw new Error(`Dispatch board returned HTTP ${response.status}`);
  }
  log.info('Job withdrawn from the dispatch board');
}

// Spring campaign: percent off the quoted price, by promo code.
const PROMOS: Record<string, number> = { SPRING15: 15 };

export async function applyPromo(request: PromoRequest): Promise<Quote> {
  const percent = PROMOS[request.promoCode.toUpperCase()];
  if (percent === undefined) {
    throw ApplicationFailure.nonRetryable(`Unknown promo code "${request.promoCode}"`, 'UnknownPromo');
  }
  const cents = toCents(request.quote.price);
  const discounted = Math.round(cents - (cents * percent) / 100);
  const price = formatCents(discounted);
  log.info('Promo applied', { promoCode: request.promoCode, percent, price });
  return { ...request.quote, price };
}

// Prices are handled in whole cents, never fractions of a dollar, to avoid floating-point surprises.
function toCents(price: string): number {
  return Math.round(Number(price.replace('$', '')) * 100);
}

function formatCents(cents: number): string {
  if (!Number.isInteger(cents)) {
    throw new Error(`Expected a whole number of cents, got ${cents}`);
  }
  return `$${(cents / 100).toFixed(2)}`;
}
