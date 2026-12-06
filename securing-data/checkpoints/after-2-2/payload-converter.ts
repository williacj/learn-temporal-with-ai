// A payload converter that keeps Dates as Dates (lesson 2.1).
// Plain JSON has no date type: JSON.stringify turns a Date into a string, and JSON.parse leaves it a
// string. This converter writes each Date as {"$date": "<ISO time>"} and turns it back on the way in.
//
// It runs inside the Workflow sandbox too (that's why data-converter.ts gives its *path*), so it uses
// no Node APIs: TextEncoder and TextDecoder are available everywhere.
import {
  BinaryPayloadConverter,
  CompositePayloadConverter,
  METADATA_ENCODING_KEY,
  Payload,
  PayloadConverterWithEncoding,
  UndefinedPayloadConverter,
} from '@temporalio/common';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Replace every Date, however deeply nested, with {"$date": "..."} before JSON.stringify runs.
// (A JSON.stringify replacer is too late: Date.prototype.toJSON has already made it a string.)
function tagDates(value: unknown): unknown {
  if (value instanceof Date) {
    return { $date: value.toISOString() };
  }
  if (Array.isArray(value)) {
    return value.map(tagDates);
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, tagDates(child)]));
  }
  return value;
}

// JSON.parse calls this for every value, innermost first: turn each {"$date": "..."} back into a Date.
function reviveDates(_key: string, value: unknown): unknown {
  if (
    value !== null &&
    typeof value === 'object' &&
    Object.keys(value).length === 1 &&
    typeof (value as { $date?: unknown }).$date === 'string'
  ) {
    return new Date((value as { $date: string }).$date);
  }
  return value;
}

class DateJsonPayloadConverter implements PayloadConverterWithEncoding {
  // Still JSON, so the CLI and the Web UI keep showing it as readable JSON.
  public readonly encodingType = 'json/plain';

  toPayload(value: unknown): Payload | undefined {
    if (value === undefined) {
      return undefined; // let the next converter in the chain handle it
    }
    return {
      metadata: { [METADATA_ENCODING_KEY]: encoder.encode('json/plain') },
      data: encoder.encode(JSON.stringify(tagDates(value))),
    };
  }

  fromPayload<T>(payload: Payload): T {
    return JSON.parse(decoder.decode(payload.data), reviveDates) as T;
  }
}

// Tried in order: undefined -> binary/null, Uint8Array -> binary/plain, anything else -> our JSON.
export const payloadConverter = new CompositePayloadConverter(
  new UndefinedPayloadConverter(),
  new BinaryPayloadConverter(),
  new DateJsonPayloadConverter(),
);
