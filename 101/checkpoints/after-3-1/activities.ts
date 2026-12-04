import { COURIER_URL } from './config';
import type { Quote } from './shared';

export async function getQuote(zone: string): Promise<Quote> {
  const response = await fetch(`${COURIER_URL}/quote?zone=${encodeURIComponent(zone)}`);
  if (!response.ok) {
    throw new Error(`Courier service returned HTTP ${response.status}`);
  }
  return (await response.json()) as Quote;
}
