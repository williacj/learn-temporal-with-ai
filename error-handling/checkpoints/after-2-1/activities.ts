import { ApplicationFailure, log } from '@temporalio/activity';
import { mkdir, writeFile } from 'node:fs/promises';
import { COURIER_URL, PAYMENT_URL } from './config';
import type {
  Charge,
  ChargeRequest,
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

// Charges the customer's card through the card processor (npm run payments).
export async function chargeCard(request: ChargeRequest): Promise<Charge> {
  const amountCents = toCents(request.price);
  log.info('Charging card', { card: request.card, amountCents });
  const response = await fetch(`${PAYMENT_URL}/charges`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ reference: request.reference, customer: request.customer, card: request.card, amountCents }),
  });
  if (response.status === 402 || response.status === 404) {
    // The bank said no, or there's no such card: asking again gives the same answer.
    const body = (await response.json()) as { message: string };
    throw ApplicationFailure.create({
      message: body.message,
      type: response.status === 402 ? 'CardDeclined' : 'UnknownCard',
      nonRetryable: true,
      details: [request.card],
    });
  }
  if (!response.ok) {
    // Anything else (an outage, a rate limit) may pass, so let Temporal retry it.
    throw new Error(`Payment service returned HTTP ${response.status}`);
  }
  const charge = (await response.json()) as Charge;
  log.info('Card charged', { chargeId: charge.id, replayed: charge.replayed });
  return charge;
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
