// Tests for the Date-keeping payload converter (lesson 2.1). No dev server needed.
import assert from 'node:assert';
import { payloadConverter } from './payload-converter';

// Value -> payload -> value, the trip every Workflow input and result takes.
const roundTrip = <T>(value: T): T => payloadConverter.fromPayload<T>(payloadConverter.toPayload(value));

describe('payloadConverter', () => {
  it('keeps nested Dates as Dates', () => {
    const pickupAt = new Date('2026-03-01T14:15:00.000Z');
    const back = roundTrip({ customer: 'Ada', pickupAt, stops: [{ at: pickupAt }] });
    assert.ok(back.pickupAt instanceof Date);
    assert.strictEqual(back.pickupAt.toISOString(), '2026-03-01T14:15:00.000Z');
    assert.ok(back.stops[0].at instanceof Date);
  });

  it('writes Dates as readable JSON', () => {
    const payload = payloadConverter.toPayload({ pickupAt: new Date('2026-03-01T14:15:00.000Z') });
    assert.strictEqual(new TextDecoder().decode(payload.metadata?.encoding), 'json/plain');
    assert.strictEqual(new TextDecoder().decode(payload.data), '{"pickupAt":{"$date":"2026-03-01T14:15:00.000Z"}}');
  });

  it('leaves undefined as undefined', () => {
    assert.strictEqual(roundTrip(undefined), undefined);
  });

  it('leaves values without Dates unchanged', () => {
    const request = { customer: 'Ada', zone: 'harbor', instructions: 'ring twice', count: 2, ok: true, none: null };
    assert.deepStrictEqual(roundTrip(request), request);
  });
});
