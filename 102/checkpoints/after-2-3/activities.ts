import { ApplicationFailure, log } from '@temporalio/activity';
import { mkdir, writeFile } from 'node:fs/promises';
import { COURIER_URL } from './config';
import type { FollowUpRequest, Quote, QuoteRequest, ReceiptRequest } from './shared';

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
