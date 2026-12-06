// Workflow tests (102 lesson 4.2). These need no dev server and no courier service.
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { ApplicationFailure } from '@temporalio/common';
import { WorkflowFailedError } from '@temporalio/client';
import { Worker } from '@temporalio/worker';
import assert from 'node:assert';
import sinon from 'sinon';
import type * as activities from './activities';
import { dataConverter } from './data-converter';
import { bookDelivery } from './workflows';

describe('bookDelivery', function () {
  this.timeout(60_000); // the first run downloads the test server
  let env: TestWorkflowEnvironment;

  before(async () => {
    // The test client and Worker use the app's data converter, like the real ones.
    env = await TestWorkflowEnvironment.createTimeSkipping({ client: { dataConverter } });
  });

  after(async () => {
    await env?.teardown();
  });

  it('books, waits, and follows up, using mocked Activities', async () => {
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
      dataConverter,
    });

    const started = Date.now();
    const result = await worker.runUntil(
      env.client.workflow.execute(bookDelivery, {
        workflowId: 'test-1',
        taskQueue: 'test',
        args: [{ customer: 'Ada', zone: 'harbor' }],
      }),
    );

    assert.strictEqual(result.receiptPath, 'receipts/test-1.txt');
    assert.match(result.confirmation, /costs \$8\.00/);
    assert.ok(mocks.getQuote.calledOnceWithExactly({ zone: 'harbor' }));
    assert.ok(mocks.sendFollowUp.calledOnce);
    console.log(`      (the 30-second timer took ${Date.now() - started} ms)`);
  });

  it('rejects instructions the courier app cannot show', async () => {
    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue: 'test',
      workflowsPath: require.resolve('./workflows'),
      activities: { getQuote: sinon.stub().resolves({ zone: 'harbor', price: '$8.00', eta: '30 minutes' }) },
      dataConverter,
    });
    const instructions = `gate code 4417, ${'then follow the path past the fountain, '.repeat(6)}`;
    await worker.runUntil(
      assert.rejects(
        env.client.workflow.execute(bookDelivery, {
          workflowId: 'test-2',
          taskQueue: 'test',
          args: [{ customer: 'Ada', zone: 'harbor', instructions }],
        }),
        (err) => {
          assert.ok(err instanceof WorkflowFailedError);
          assert.ok(err.cause instanceof ApplicationFailure);
          assert.strictEqual(err.cause.type, 'InstructionsTooLong');
          assert.ok(!err.cause.message.includes('4417'), 'the error repeats the customer\'s instructions');
          return true;
        },
      ),
    );
  });
});
