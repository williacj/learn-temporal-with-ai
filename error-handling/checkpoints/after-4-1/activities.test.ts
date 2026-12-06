// Activity tests (from Temporal 102). They call the real helper services, so start them first:
// npm run courier, and npm run payments (with its mode set to normal).
import { ApplicationFailure, type Info } from '@temporalio/activity';
import { MockActivityEnvironment } from '@temporalio/testing';
import { DefaultLogger } from '@temporalio/worker';
import assert from 'node:assert';
import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { applyPromo, chargeCard, getQuote, writeReceipt } from './activities';

// A test environment for Activities that shows only errors from the SDK, so results stay readable.
const newEnv = (info?: Partial<Info>) => new MockActivityEnvironment(info, { logger: new DefaultLogger('ERROR') });

describe('getQuote', () => {
  it('returns the harbor price', async () => {
    const env = newEnv();
    const quote = await env.run(getQuote, { zone: 'harbor' });
    assert.deepStrictEqual(quote, { zone: 'harbor', price: '$8.00', eta: '30 minutes' });
  });

  it('fails without retrying for an unknown zone', async () => {
    const env = newEnv();
    await assert.rejects(env.run(getQuote, { zone: 'moon' }), (err) => {
      assert.ok(err instanceof ApplicationFailure);
      assert.strictEqual(err.type, 'UnknownZone');
      assert.strictEqual(err.nonRetryable, true);
      return true;
    });
  });
});

describe('writeReceipt', () => {
  const workflowId = 'test-receipt';
  afterEach(() => rm(`receipts/${workflowId}.txt`, { force: true }));

  it('includes the delivery instructions', async () => {
    const env = newEnv();
    const path = await env.run(writeReceipt, {
      workflowId,
      customer: 'Ada',
      confirmation: 'Ada, your parcel to harbor costs $8.00.',
      instructions: 'Leave it with the doorman',
    });
    const text = await readFile(path, 'utf8');
    assert.match(text, /Instructions: Leave it with the doorman/);
  });
});

describe('applyPromo', () => {
  it('takes 15% off a harbor booking with SPRING15', async () => {
    const env = newEnv();
    const quote = await env.run(applyPromo, {
      quote: { zone: 'harbor', price: '$8.00', eta: '30 minutes' },
      promoCode: 'SPRING15',
    });
    assert.strictEqual(quote.price, '$6.80');
  });

  it('takes 15% off a midtown booking with SPRING15', async () => {
    const env = newEnv();
    const quote = await env.run(applyPromo, {
      quote: { zone: 'midtown', price: '$11.50', eta: '45 minutes' },
      promoCode: 'SPRING15',
    });
    assert.strictEqual(quote.price, '$9.78');
  });
});

describe('chargeCard', () => {
  it('reports a declined card as type CardDeclined', async () => {
    const env = newEnv();
    const request = { reference: 'test-charge', customer: 'Bo', card: 'card-0002', price: '$8.00' };
    await assert.rejects(env.run(chargeCard, request), (err) => {
      assert.ok(err instanceof ApplicationFailure);
      assert.strictEqual(err.type, 'CardDeclined');
      // Whether to retry is now the caller's decision (nonRetryableErrorTypes), not the Activity's.
      assert.strictEqual(err.nonRetryable, false);
      return true;
    });
  });

  it('charges once when an attempt is repeated', async () => {
    // Two attempts of the same call: same run, same Activity ID, different attempt numbers.
    const workflowExecution = { workflowId: 'test-idempotency', runId: randomUUID() };
    const request = { reference: 'test-idempotency', customer: 'Ada', card: 'card-1111', price: '$8.00' };
    const first = await newEnv({ workflowExecution, activityId: '2', attempt: 1 }).run(chargeCard, request);
    const second = await newEnv({ workflowExecution, activityId: '2', attempt: 2 }).run(chargeCard, request);
    assert.strictEqual(second.id, first.id);
    assert.strictEqual(second.replayed, true);
  });
});
