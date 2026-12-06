// Workflow tests (lesson 4.2). These need no dev server and no courier service.
import { defaultPayloadConverter } from '@temporalio/common';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import assert from 'node:assert';
import sinon from 'sinon';
import type * as activities from './activities';
import { addChargeSignal, parcelDeliveredSignal, updateInstructionsSignal } from './messages';
import type { TabState } from './shared';
import { accountTab, bookDelivery } from './workflows';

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

  // Lesson 2.4: an account booking signals the account's tab, and survives a missing tab.
  it('charges the account tab when there is one, and still completes when there is none', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'harbor', price: '$8.00', eta: '30 minutes' }),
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
    env = await TestWorkflowEnvironment.createTimeSkipping();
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
    const nextRunInput = await worker.runUntil(async () => {
      const handle = env.client.workflow.getHandle(workflowId);
      // Wait until the first run has continued as new.
      while ((await handle.describe()).runId === firstRunId) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      // The new run's input is the first event of its history.
      const history = await handle.fetchHistory();
      const started = history.events![0].workflowExecutionStartedEventAttributes!;
      return defaultPayloadConverter.fromPayload<TabState>(started.input!.payloads![0]);
    });

    assert.strictEqual(nextRunInput.totalCents, 900); // the first three charges
    assert.strictEqual(nextRunInput.charges, 3);
    assert.deepStrictEqual(nextRunInput.pending, [{ orderNumber: '4', price: '$5.00' }]);
  });
});
