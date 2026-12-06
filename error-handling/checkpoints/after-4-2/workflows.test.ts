// Workflow tests (from Temporal 102). These need no dev server and no helper services.
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { ApplicationFailure, WorkflowFailedError } from '@temporalio/client';
import { Worker } from '@temporalio/worker';
import assert from 'node:assert';
import sinon from 'sinon';
import type * as activities from './activities';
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

  it('books, waits, and follows up, using mocked Activities', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'harbor', price: '$8.00', eta: '30 minutes' }),
      chargeCard: sinon.stub().resolves({ id: 'ch_1', reference: 'test-1', amountCents: 800, replayed: false }),
      dispatchCourier: sinon.stub().resolves({ courier: 5 }),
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
    const result = await worker.runUntil(
      env.client.workflow.execute(bookDelivery, {
        workflowId: 'test-1',
        taskQueue: 'test',
        args: [{ customer: 'Ada', zone: 'harbor', card: 'card-1111' }],
      }),
    );

    assert.strictEqual(result.receiptPath, 'receipts/test-1.txt');
    assert.match(result.confirmation, /costs \$8\.00/);
    assert.ok(mocks.getQuote.calledOnceWithExactly({ zone: 'harbor' }));
    assert.ok(mocks.sendFollowUp.calledOnce);
    console.log(`      (the 30-second timer took ${Date.now() - started} ms)`);
  });

  it('fails with PaymentDeclined when the card is declined', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'harbor', price: '$8.00', eta: '30 minutes' }),
      chargeCard: sinon.stub().rejects(
        // Not marked non-retryable: the Workflow's Retry Policy for chargeCard must stop it.
        ApplicationFailure.create({ type: 'CardDeclined', message: 'Card card-0002 was declined' }),
      ),
      writeReceipt: sinon.stub().resolves('receipts/test-2.txt'),
      sendFollowUp: sinon.stub().resolves('outbox/test-2.txt'),
      // The refund is registered before the charge, so a declined card runs it too (refunding nothing).
      refundCharges: sinon.stub().resolves(0),
      releaseCourier: sinon.stub().resolves(false),
    } satisfies Partial<typeof activities>;

    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue: 'test',
      workflowsPath: require.resolve('./workflows'),
      activities: mocks,
    });

    await assert.rejects(
      worker.runUntil(
        env.client.workflow.execute(bookDelivery, {
          workflowId: 'test-2',
          taskQueue: 'test',
          args: [{ customer: 'Bo', zone: 'harbor', card: 'card-0002' }],
        }),
      ),
      (err) => {
        assert.ok(err instanceof WorkflowFailedError);
        assert.ok(err.cause instanceof ApplicationFailure);
        assert.strictEqual(err.cause.type, 'PaymentDeclined');
        return true;
      },
    );
    assert.ok(mocks.writeReceipt.notCalled);
  });

  it('undoes the charge when no courier is free', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'uplands', price: '$16.25', eta: '70 minutes' }),
      chargeCard: sinon.stub().resolves({ id: 'ch_1', reference: 'test-3', amountCents: 1625, replayed: false }),
      dispatchCourier: sinon.stub().rejects(
        ApplicationFailure.create({ type: 'NoCourierAvailable', message: 'No courier is free in uplands', nonRetryable: true }),
      ),
      writeReceipt: sinon.stub().resolves('receipts/test-3.txt'),
      sendFollowUp: sinon.stub().resolves('outbox/test-3.txt'),
      refundCharges: sinon.stub().resolves(1),
      releaseCourier: sinon.stub().resolves(false),
    } satisfies Partial<typeof activities>;

    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue: 'test',
      workflowsPath: require.resolve('./workflows'),
      activities: mocks,
    });

    await assert.rejects(
      worker.runUntil(
        env.client.workflow.execute(bookDelivery, {
          workflowId: 'test-3',
          taskQueue: 'test',
          args: [{ customer: 'Di', zone: 'uplands', card: 'card-1111' }],
        }),
      ),
      WorkflowFailedError,
    );
    // Undo in reverse order: the courier first, then the charge.
    assert.ok(mocks.refundCharges.calledOnceWithExactly({ reference: 'test-3' }));
    assert.ok(mocks.releaseCourier.calledOnce);
    assert.ok(mocks.releaseCourier.calledBefore(mocks.refundCharges));
    assert.ok(mocks.writeReceipt.notCalled);
  });
});
