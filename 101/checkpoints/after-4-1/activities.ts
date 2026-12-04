import { ApplicationFailure } from '@temporalio/activity';
import { mkdir, writeFile } from 'node:fs/promises';
import { COURIER_URL } from './config';
import type { Quote } from './shared';

export async function getQuote(zone: string): Promise<Quote> {
  const response = await fetch(`${COURIER_URL}/quote?zone=${encodeURIComponent(zone)}`);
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

export async function writeReceipt(workflowId: string, customer: string, confirmation: string): Promise<string> {
  await mkdir('receipts', { recursive: true });
  const path = `receipts/${workflowId}.txt`;
  // Overwriting the same file makes this safe to run twice, which can happen on a retry.
  await writeFile(
    path,
    ['PARCEL PIGEON RECEIPT', `Customer: ${customer}`, confirmation, `Workflow ID: ${workflowId}`, ''].join('\n'),
  );
  return path;
}
