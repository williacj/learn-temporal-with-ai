// Workflow tests (lesson 4.2). These need no dev server and no courier service.
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import assert from 'node:assert';
import sinon from 'sinon';
import type * as activities from './activities';
import { parcelDeliveredSignal, updateInstructionsSignal } from './messages';
import { bookDelivery } from './workflows';

describe('bookDelivery', function () {
  this.timeout(60_000); // the first run downloads the test server
  let env: TestWorkflowEnvironment;

  before(async () => {
    env = await TestWorkflowEnvironment.createTimeSkipping();
  });

  after(async () => {
    await env?.teardown();
  });

  it('books, waits for delivery, and follows up, using mocked Activities', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'harbor', price: '$8.00', eta: '30 minutes' }),
      writeReceipt: sinon.stub().resolves('receipts/test-1.txt'),
      sendFollowUp: sinon.stub().resolves('outbox/test-1.txt'),
    } satisfies Partial<typeof activities>;

    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue: 'test',
      workflowsPath: require.resolve('./workflows'),
      activities: mocks,
    });

    const started = Date.now();
    const result = await worker.runUntil(async () => {
      const handle = await env.client.workflow.start(bookDelivery, {
        workflowId: 'test-1',
        taskQueue: 'test',
        args: [{ customer: 'Ada', zone: 'harbor', instructions: 'Ring the bell' }],
      });
      // Lesson 2.2: the customer changes the instructions while the booking waits.
      await handle.signal(updateInstructionsSignal, 'Door code 4521');
      // Lesson 2.1: the booking now waits for the courier, so the test plays the courier.
      await handle.signal(parcelDeliveredSignal, { courier: 'Rosa' });
      return handle.result();
    });

    assert.strictEqual(result.receiptPath, 'receipts/test-1.txt');
    assert.match(result.confirmation, /costs \$8\.00/);
    assert.strictEqual(result.deliveredBy, 'Rosa');
    assert.strictEqual(result.instructions, 'Door code 4521');
    assert.ok(mocks.getQuote.calledOnceWithExactly({ zone: 'harbor' }));
    assert.ok(mocks.sendFollowUp.calledOnce);
    console.log(`      (the 30-second timer took ${Date.now() - started} ms)`);
  });
});
