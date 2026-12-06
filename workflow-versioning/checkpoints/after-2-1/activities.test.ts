// Activity tests (Temporal 102, lesson 4.1). getQuote calls the real courier service, so start it first: npm run courier
import { ApplicationFailure } from '@temporalio/activity';
import { MockActivityEnvironment } from '@temporalio/testing';
import { DefaultLogger } from '@temporalio/worker';
import assert from 'node:assert';
import { readFile, rm } from 'node:fs/promises';
import { applyPromo, assignCourier, getQuote, writeReceipt } from './activities';

// A test environment for Activities that shows only errors from the SDK, so results stay readable.
const newEnv = () => new MockActivityEnvironment(undefined, { logger: new DefaultLogger('ERROR') });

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

describe('assignCourier', () => {
  it('assigns a harbor courier, the same one every time for one booking', async () => {
    const env = newEnv();
    const request = { workflowId: 'delivery-order-2100', zone: 'harbor' };
    const courier = await env.run(assignCourier, request);
    assert.ok(['Wren', 'Pip'].includes(courier), `unexpected courier ${courier}`);
    assert.strictEqual(await env.run(assignCourier, request), courier);
  });
});
