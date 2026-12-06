import { ApplicationFailure, log } from '@temporalio/activity';
import { mkdir, writeFile } from 'node:fs/promises';
import { COURIER_URL } from './config';
import type { FollowUpRequest, PromoRequest, Quote, QuoteRequest, ReceiptRequest, TrackingRequest } from './shared';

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

// Support's request (Worker Versioning lesson 2.2): text a tracking link as soon as a parcel is booked.
// Each zone's parcels leave from a dispatch hub, and each hub has its own tracking page (lesson 2.3).
const ZONE_HUBS: Record<string, { slug: string; name: string }> = {
  harbor: { slug: 'pier-7', name: 'Pier 7' },
  midtown: { slug: 'central-loft', name: 'Central Loft' },
  uplands: { slug: 'ridge-road', name: 'Ridge Road' },
};

// Stands in for sending a text message. Writing a file named after the Workflow ID keeps it safe to repeat.
export async function sendTrackingLink(request: TrackingRequest): Promise<string> {
  const hub = ZONE_HUBS[request.zone];
  const link = `https://track.parcel-pigeon.example/hubs/${hub.slug}/${request.workflowId}`;
  await mkdir('texts', { recursive: true });
  const path = `texts/${request.workflowId}.txt`;
  await writeFile(path, `To: ${request.customer}\nYour parcel leaves from ${hub.name}. Track it: ${link}\n`);
  log.info('Tracking link sent', { link });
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
