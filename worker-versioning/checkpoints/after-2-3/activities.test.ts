// Activity tests (lesson 4.1). getQuote and the sendTrackingLink test call the real courier service,
// so start it first: npm run courier
import { ApplicationFailure } from '@temporalio/activity';
import { MockActivityEnvironment } from '@temporalio/testing';
import { DefaultLogger } from '@temporalio/worker';
import assert from 'node:assert';
import { readFile, rm } from 'node:fs/promises';
import { applyPromo, getQuote, sendTrackingLink, writeReceipt } from './activities';
import { COURIER_URL } from './config';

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

// Worker Versioning lesson 2.3: every zone the courier delivers to needs a hub for its tracking link.
describe('sendTrackingLink', () => {
  it('builds a hub tracking link for every zone the courier serves', async () => {
    const response = await fetch(`${COURIER_URL}/zones`);
    const { zones } = (await response.json()) as { zones: string[] };
    for (const zone of zones) {
      const workflowId = `test-tracking-${zone}`;
      const env = newEnv();
      const path = await env.run(sendTrackingLink, { workflowId, customer: 'Ada', zone });
      const text = await readFile(path, 'utf8');
      assert.match(text, /https:\/\/track\.parcel-pigeon\.example\/hubs\/[a-z0-9-]+\//);
      await rm(path, { force: true });
    }
  });
});
