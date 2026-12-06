import { activityInfo, ApplicationFailure, cancellationSignal, heartbeat, log } from '@temporalio/activity';
import { mkdir, writeFile } from 'node:fs/promises';
import { COURIER_URL, PAYMENT_URL } from './config';
import type {
  Charge,
  ChargeRequest,
  Dispatch,
  DispatchRequest,
  FollowUpRequest,
  PromoRequest,
  Quote,
  QuoteRequest,
  ReceiptRequest,
  UndoRequest,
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
  // The same for every attempt of this call, and different for every other call: this run of the
  // Workflow, plus this Activity's ID within the run. The processor charges once per key.
  const info = activityInfo();
  const idempotencyKey = `${info.workflowExecution?.runId}-${info.activityId}`;
  log.info('Charging card', { card: request.card, amountCents, idempotencyKey });
  const response = await fetch(`${PAYMENT_URL}/charges`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ reference: request.reference, customer: request.customer, card: request.card, amountCents }),
  });
  if (response.status === 402 || response.status === 404) {
    // Report what happened as a type; each caller's Retry Policy decides whether to try again.
    const body = (await response.json()) as { message: string };
    throw ApplicationFailure.create({
      message: body.message,
      type: response.status === 402 ? 'CardDeclined' : 'UnknownCard',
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

// Asks the zone's couriers one at a time until one takes the order. Each ask takes a couple of seconds.
const COURIERS = 5;

export async function dispatchCourier(request: DispatchRequest): Promise<Dispatch> {
  // On a retry, carry on from the last progress this Activity reported, instead of from courier 1.
  const progress = activityInfo().heartbeatDetails as { nextCourier: number } | undefined;
  const first = progress?.nextCourier ?? 1;
  if (first > 1) {
    log.info('Resuming dispatch', { nextCourier: first });
  }
  for (let courier = first; courier <= COURIERS; courier++) {
    log.info('Asking courier', { courier });
    const params = new URLSearchParams({ zone: request.zone, courier: String(courier), order: request.reference });
    // If the booking is canceled, the next heartbeat brings the news, and this signal stops the ask in flight.
    const response = await fetch(`${COURIER_URL}/dispatch?${params}`, { signal: cancellationSignal() });
    if (!response.ok) {
      throw new Error(`Courier service returned HTTP ${response.status}`);
    }
    const answer = (await response.json()) as { accepted: boolean };
    if (answer.accepted) {
      log.info('Courier accepted', { courier });
      return { courier };
    }
    // "I'm alive, and this courier said no": the next attempt can start at the next courier.
    heartbeat({ nextCourier: courier + 1 });
  }
  // Asking the same couriers again would get the same answers, whoever is calling.
  throw ApplicationFailure.create({
    type: 'NoCourierAvailable',
    message: `No courier is free in ${request.zone}`,
    nonRetryable: true,
  });
}

// Compensation for chargeCard: refunds every charge for this order. Safe to repeat, and safe when
// nothing was charged (the processor then refunds nothing).
export async function refundCharges(request: UndoRequest): Promise<number> {
  const response = await fetch(`${PAYMENT_URL}/refunds`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ reference: request.reference }),
  });
  if (!response.ok) {
    throw new Error(`Payment service returned HTTP ${response.status}`);
  }
  const { refunded } = (await response.json()) as { refunded: number };
  log.info('Charges refunded', { refunded });
  return refunded;
}

// Compensation for dispatchCourier: frees the courier holding this order, if any. Safe to repeat.
export async function releaseCourier(request: UndoRequest): Promise<boolean> {
  const response = await fetch(`${COURIER_URL}/release?order=${encodeURIComponent(request.reference)}`, { method: 'POST' });
  if (!response.ok) {
    throw new Error(`Courier service returned HTTP ${response.status}`);
  }
  const { released, courier } = (await response.json()) as { released: boolean; courier: number | null };
  log.info('Courier released', { released, courier });
  return released;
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
