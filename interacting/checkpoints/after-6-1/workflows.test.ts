// Workflow tests (lesson 4.2). These need no dev server and no courier service.
import { WorkflowFailedError } from '@temporalio/client';
import { ActivityFailure, ApplicationFailure, ApplicationFailureCategory, CancelledFailure } from '@temporalio/common';
import { temporal } from '@temporalio/proto';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import assert from 'node:assert';
import sinon from 'sinon';
import type * as activities from './activities';
import {
  addChargeSignal,
  getStatusQuery,
  getTabQuery,
  parcelDeliveredSignal,
  updateInstructionsSignal,
} from './messages';
import { accountTab, bookDelivery } from './workflows';

// A time-skipping test server knows no custom Search Attributes, so register the course's two first
// (lesson 4.1). Without this, a Workflow that sets one fails every Workflow Task and the test hangs.
async function createTestEnv(): Promise<TestWorkflowEnvironment> {
  const env = await TestWorkflowEnvironment.createTimeSkipping();
  const KEYWORD = temporal.api.enums.v1.IndexedValueType.INDEXED_VALUE_TYPE_KEYWORD;
  await env.connection.operatorService.addSearchAttributes({
    namespace: env.namespace ?? 'default',
    searchAttributes: { DeliveryZone: KEYWORD, DeliveryStage: KEYWORD },
  });
  return env;
}

// Ask a Workflow the same Query until `done` says the answer is the one we're waiting for (at most about 5 seconds).
async function queryUntil<T>(ask: () => Promise<T>, done: (answer: T) => boolean): Promise<T> {
  for (let i = 0; i < 50; i++) {
    const answer = await ask();
    if (done(answer)) return answer;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return ask();
}

describe('bookDelivery', function () {
  this.timeout(60_000); // the first run downloads the test server
  let env: TestWorkflowEnvironment;

  before(async () => {
    env = await createTestEnv();
  });

  after(async () => {
    await env?.teardown();
  });

  it('books, waits for delivery, and follows up, using mocked Activities', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'harbor', price: '$8.00', eta: '30 minutes' }),
      requestCourier: sinon.stub().resolves({ courier: 'Rosa' }), // lesson 6.1 (5.2: findCourier)
      withdrawJob: sinon.stub().resolves(),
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
      // Lesson 3.1: ask the booking where it is, before the courier delivers.
      const status = await queryUntil(
        () => handle.query(getStatusQuery),
        (s) => s.stage === 'out-for-delivery',
      );
      assert.strictEqual(status.stage, 'out-for-delivery');
      assert.strictEqual(status.instructions, 'Door code 4521');
      // Lesson 2.1: the booking now waits for the courier, so the test plays the courier.
      await handle.signal(parcelDeliveredSignal, { courier: 'Rosa' });
      return handle.result();
    });

    assert.strictEqual(result.receiptPath, 'receipts/test-1.txt');
    assert.match(result.confirmation, /costs \$8\.00/);
    assert.strictEqual(result.assignedCourier, 'Rosa');
    assert.strictEqual(result.deliveredBy, 'Rosa');
    assert.strictEqual(result.instructions, 'Door code 4521');
    assert.ok(mocks.getQuote.calledOnceWithExactly({ zone: 'harbor' }));
    assert.ok(mocks.sendFollowUp.calledOnce);
    console.log(`      (the 30-second timer took ${Date.now() - started} ms)`);
  });

  // Lesson 5.1: a canceled booking tells the customer, then ends as canceled.
  it('sends a cancellation notice when canceled while waiting for delivery', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'harbor', price: '$8.00', eta: '30 minutes' }),
      requestCourier: sinon.stub().resolves({ courier: 'Rosa' }), // lesson 6.1 (5.2: findCourier)
      withdrawJob: sinon.stub().resolves(),
      writeReceipt: sinon.stub().resolves('receipts/test-cancel.txt'),
      sendFollowUp: sinon.stub().resolves('outbox/test-cancel.txt'),
      sendCancellationNotice: sinon.stub().resolves('outbox/test-cancel-canceled.txt'),
    } satisfies Partial<typeof activities>;
    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue: 'test-cancel',
      workflowsPath: require.resolve('./workflows'),
      activities: mocks,
    });

    const outcome = await worker.runUntil(async () => {
      const handle = await env.client.workflow.start(bookDelivery, {
        workflowId: 'test-cancel',
        taskQueue: 'test-cancel',
        args: [{ customer: 'Ada', zone: 'harbor' }],
      });
      await queryUntil(() => handle.query(getStatusQuery), (s) => s.stage === 'out-for-delivery');
      await handle.cancel();
      return handle.result().catch((err) => err);
    });

    assert.ok(outcome instanceof WorkflowFailedError);
    assert.ok(outcome.cause instanceof CancelledFailure);
    assert.ok(mocks.sendCancellationNotice.calledOnceWithExactly({ workflowId: 'test-cancel', customer: 'Ada' }));
    assert.ok(mocks.sendFollowUp.notCalled);
  });

  // Lesson 5.3: nobody takes the job, so the booking gives up after the courier wait.
  it('fails with NoCourier when no courier accepts in time', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'harbor', price: '$8.00', eta: '30 minutes' }),
      // Stands in for a courier app that never answers. (A real requestCourier would wait for its answer, but the
      // test server can't skip time while an Activity is waiting.) Each attempt fails and is retried until the
      // courier wait runs out; BENIGN keeps these expected failures out of the test output.
      requestCourier: sinon.stub().rejects(
        ApplicationFailure.create({ message: 'No answer yet', category: ApplicationFailureCategory.BENIGN }),
      ),
      withdrawJob: sinon.stub().resolves(),
      writeReceipt: sinon.stub().resolves('receipts/test-no-courier.txt'),
      sendFollowUp: sinon.stub().resolves('outbox/test-no-courier.txt'),
      sendCancellationNotice: sinon.stub().resolves('outbox/test-no-courier-canceled.txt'),
    } satisfies Partial<typeof activities>;
    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue: 'test-no-courier',
      workflowsPath: require.resolve('./workflows'),
      activities: mocks,
    });

    const started = Date.now();
    const outcome = await worker.runUntil(
      env.client.workflow
        .execute(bookDelivery, {
          workflowId: 'test-no-courier',
          taskQueue: 'test-no-courier',
          args: [{ customer: 'Ada', zone: 'harbor' }],
        })
        .catch((err) => err),
    );

    assert.ok(outcome instanceof WorkflowFailedError);
    assert.ok(outcome.cause instanceof ApplicationFailure);
    assert.strictEqual(outcome.cause.type, 'NoCourier');
    assert.ok(mocks.sendCancellationNotice.notCalled); // a timeout is not a customer cancel
    assert.ok(mocks.withdrawJob.calledOnceWithExactly({ workflowId: 'test-no-courier' }));
    console.log(`      (the 45-second courier wait took ${Date.now() - started} ms)`);
  });

  // Lesson 6.1: the courier's app fails the Activity when the courier declines.
  it('fails with CourierDeclined when the courier declines', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'harbor', price: '$8.00', eta: '30 minutes' }),
      // What the Workflow sees when the courier app calls client.activity.fail with a non-retryable failure.
      requestCourier: sinon.stub().rejects(ApplicationFailure.nonRetryable('Rosa declined the job', 'CourierDeclined')),
      withdrawJob: sinon.stub().resolves(),
      writeReceipt: sinon.stub().resolves('receipts/test-declined.txt'),
      sendFollowUp: sinon.stub().resolves('outbox/test-declined.txt'),
      sendCancellationNotice: sinon.stub().resolves('outbox/test-declined-canceled.txt'),
    } satisfies Partial<typeof activities>;
    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue: 'test-declined',
      workflowsPath: require.resolve('./workflows'),
      activities: mocks,
    });

    const outcome = await worker.runUntil(
      env.client.workflow
        .execute(bookDelivery, {
          workflowId: 'test-declined',
          taskQueue: 'test-declined',
          args: [{ customer: 'Ada', zone: 'harbor' }],
        })
        .catch((err) => err),
    );

    assert.ok(outcome instanceof WorkflowFailedError);
    assert.ok(outcome.cause instanceof ActivityFailure);
    assert.ok(outcome.cause.cause instanceof ApplicationFailure);
    assert.strictEqual(outcome.cause.cause.type, 'CourierDeclined');
    assert.ok(mocks.requestCourier.calledOnce); // non-retryable: no second attempt
  });

  // Lesson 2.4: an account booking signals the account's tab, and survives a missing tab.
  it('charges the account tab when there is one, and still completes when there is none', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'harbor', price: '$8.00', eta: '30 minutes' }),
      requestCourier: sinon.stub().resolves({ courier: 'Rosa' }), // lesson 6.1 (5.2: findCourier)
      withdrawJob: sinon.stub().resolves(),
      writeReceipt: sinon.stub().resolves('receipts/test.txt'),
      sendFollowUp: sinon.stub().resolves('outbox/test.txt'),
    } satisfies Partial<typeof activities>;
    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue: 'test-accounts',
      workflowsPath: require.resolve('./workflows'),
      activities: mocks,
    });

    const [withTab, withoutTab] = await worker.runUntil(async () => {
      // Open a tab for test-shop, the way npm run charge does.
      await env.client.workflow.signalWithStart(accountTab, {
        workflowId: 'account-test-shop',
        taskQueue: 'test-accounts',
        args: [{ account: 'test-shop', totalCents: 0, charges: 0, pending: [] }],
        signal: addChargeSignal,
        signalArgs: [{ orderNumber: 'earlier', price: '$1.00' }],
      });
      const book = async (workflowId: string, account: string) => {
        const handle = await env.client.workflow.start(bookDelivery, {
          workflowId,
          taskQueue: 'test-accounts',
          args: [{ customer: 'Test Shop', zone: 'harbor', account }],
        });
        await handle.signal(parcelDeliveredSignal, { courier: 'Rosa' });
        return handle.result();
      };
      return [await book('test-account-1', 'test-shop'), await book('test-account-2', 'no-such-shop')];
    });

    assert.strictEqual(withTab.billing, 'recorded');
    assert.strictEqual(withoutTab.billing, 'not recorded');
  });
});

// Lesson 2.3: an account tab must carry charges that are still waiting into its next run.
describe('accountTab', function () {
  this.timeout(60_000);
  let env: TestWorkflowEnvironment;

  before(async () => {
    env = await createTestEnv();
  });

  after(async () => {
    await env?.teardown();
  });

  it('carries waiting charges across Continue-As-New', async () => {
    const workflowId = 'account-test-tab';
    // Four charges before any Worker runs, as in the lesson: the first run sees all four at once.
    let firstRunId = '';
    for (const [orderNumber, price] of [['1', '$2.00'], ['2', '$3.00'], ['3', '$4.00'], ['4', '$5.00']]) {
      const handle = await env.client.workflow.signalWithStart(accountTab, {
        workflowId,
        taskQueue: 'test-tab',
        args: [{ account: 'test', totalCents: 0, charges: 0, pending: [] }],
        signal: addChargeSignal,
        signalArgs: [{ orderNumber, price }],
      });
      firstRunId ||= handle.signaledRunId;
    }

    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue: 'test-tab',
      workflowsPath: require.resolve('./workflows'),
    });
    const tab = await worker.runUntil(async () => {
      const handle = env.client.workflow.getHandle(workflowId);
      // Wait until the first run has continued as new (it handles three charges, then starts a new run).
      while ((await handle.describe()).runId === firstRunId) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      // Lesson 3.1: ask the new run what the tab holds, until it has added up the fourth charge.
      return queryUntil(
        () => handle.query(getTabQuery),
        (t) => t.charges === 4,
      );
    });

    assert.strictEqual(tab.charges, 4);
    assert.strictEqual(tab.totalCents, 1400); // $2 + $3 + $4 + $5
  });
});
