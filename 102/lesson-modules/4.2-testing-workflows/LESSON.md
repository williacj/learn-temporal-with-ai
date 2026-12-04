# Lesson 4.2: Testing Workflows

**Covers (Temporal 102):** Testing Workflow Definitions, the time-skipping test environment,
mocking Activities, testing compatibility with replay (hands-on exercise 2)
**Time:** about 30 minutes
**Starts from:** `checkpoints/after-4-1/`; dev server, courier service, and a Worker running.
**Ends at:** `checkpoints/after-4-2/`, plus one saved history in `app/histories/`.

## Learning goals

By the end the learner can:
- Run a Workflow in a test with `TestWorkflowEnvironment`, and explain time skipping.
- Replace Activities with mocks to test the Workflow's own logic.
- Write a replay test from a saved history, and show it catches an incompatible change that the
  other tests miss.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-4-1/`. `npm test` should show three passing.

## Step 1: The problem with testing a Workflow

ASK: "`bookDelivery` waits 30 seconds, and in real life it would wait a day. What would make a
test of it slow or flaky, if you just ran it against the dev server?"

STOP

SAY: The wait, the courier service, and the shared state of a real server. This lesson uses
`TestWorkflowEnvironment.createTimeSkipping()`: it starts a separate, lightweight test server just
for the tests. Its trick is **time skipping**: while the test is waiting on a Workflow's result
and the Workflow is only waiting on a Timer, the test server jumps its clock ahead instead of
waiting. With mocked Activities there are no outside services either. (The other option,
`TestWorkflowEnvironment.createLocal()`, starts a full local server without time skipping; the
SDK suggests it for general Workflow testing, when long waits aren't the issue.)

## Step 2: A Workflow test

DO: create `app/src/workflows.test.ts`:

```typescript
// Workflow tests (lesson 4.2). These need no dev server and no courier service.
import { TestWorkflowEnvironment } from '@temporalio/testing';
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
        args: [{ customer: 'Ada', zone: 'harbor' }],
      }),
    );

    assert.strictEqual(result.receiptPath, 'receipts/test-1.txt');
    assert.match(result.confirmation, /costs \$8\.00/);
    assert.ok(mocks.getQuote.calledOnceWithExactly({ zone: 'harbor' }));
    assert.ok(mocks.sendFollowUp.calledOnce);
    console.log(`      (the 30-second timer took ${Date.now() - started} ms)`);
  });
});
```

Walk through the new parts, one at a time, checking understanding:
- `sinon.stub().resolves(x)` makes a fake async function that returns `x` and records its calls.
  The Worker is given these instead of the real Activities, registered under the same names.
- `satisfies Partial<typeof activities>` makes TypeScript check the mocks have the real
  Activities' names (a misspelled key is a type error), without changing the object's own type.
  REQUIRED if `PROGRESS.md` says they're new to TypeScript: explain this before the ASK.
- `worker.runUntil(promise)` runs the Worker until the Workflow finishes, then shuts it down.
- `execute` starts the Workflow and waits for its result.

ASK: "Predict: how long will the 30-second timer take in this test?"

STOP

## Step 3: Run it

EXPECT: tell them first: the first run downloads the test server (a single file of about 66 MB)
into the system's temp folder, so it takes longer once; later runs reuse it. They'll also see a
colored `WARN` from the SDK's core mentioning `Temporal Server 1.16.0 or newer is required ...
heartbeat details`. The test server doesn't advertise that feature; it doesn't affect these tests.

DO (learner): `npm test`.

Four passing. The log line shows the timer took tens of milliseconds (in testing, between about
50 and 100 ms).

SAY: This test needs no dev server and no courier: stop either and it still passes. It tests the
Workflow's logic: the right Activities, with the right inputs, in a Workflow that reaches its end.

## Step 4: The test this doesn't replace (REQUIRED)

ASK: "In lesson 3.3, moving `writeReceipt` after the `sleep` broke bookings in flight. Would this
test have caught that change?"

STOP

SAY: Let them answer, then check: in testing, the reordered code passes this test. Same
Activities, same result; it's a fine Workflow for *new* bookings. What breaks is compatibility with
*recorded* histories. That needs a **replay test**: feed a real saved history to today's code and
see whether replay agrees.

DO (learner): book one, then save its history once it completes:

```bash
npm run client -- Ada harbor 4201
mkdir -p histories
temporal workflow show --workflow-id delivery-order-4201 --output json > histories/delivery-order-4201.json
```

(The file name must be the Workflow ID: the replay test uses it. `histories/` isn't committed to
git in this course; in a real project you'd commit a few representative histories.)

NO BROWSER: this step is CLI-only anyway. The Web UI can also show a history as JSON; this
course uses the CLI file, which is what was tested with the replay test.

## Step 5: A replay test

DO: create `app/src/replay.test.ts`:

```typescript
// Replay tests (lesson 4.2): can today's Workflow code still replay real bookings?
// Save a history with: temporal workflow show --workflow-id <ID> --output json > histories/<ID>.json
import { Worker } from '@temporalio/worker';
import { readdir, readFile } from 'node:fs/promises';

describe('bookDelivery replay', function () {
  this.timeout(30_000);

  it('replays every saved history without a non-determinism error', async function () {
    const files = (await readdir('histories').catch(() => [])).filter((f) => f.endsWith('.json'));
    if (files.length === 0) {
      this.skip(); // nothing saved yet
    }
    for (const file of files) {
      const history = JSON.parse(await readFile(`histories/${file}`, 'utf8'));
      // A history doesn't record its Workflow ID; bookDelivery reads its own, so pass it in.
      await Worker.runReplayHistory(
        { workflowsPath: require.resolve('./workflows') },
        history,
        file.replace(/\.json$/, ''),
      );
    }
  });
});
```

SAY: `Worker.runReplayHistory` is a Worker that runs no real tasks: it replays one history through
the Workflow code and throws if the code disagrees with it. No server involved.

DO (learner): `npm test`. Five passing.

## Step 6: Catch the bad deploy

DO: make lesson 3.3's change again: in `workflows.ts`, rearrange the end of `bookDelivery`
exactly as in lesson 3.3, Step 2 (`writeReceipt` below `await sleep(FOLLOW_UP_DELAY)`, and the
log line before the `sleep` no longer mentioning `receiptPath`).

ASK: "Predict which of the five tests fail."

STOP

DO (learner): `npm test`.

EXPECT: one failure with a long message.

Only the replay test fails, with `DeterminismViolationError: Replay failed with a nondeterminism
error`, and the same `Timer machine does not handle this event: HistoryEvent(id: 11,
ActivityTaskScheduled)` details they saw in 3.3, now before any deploy. The mocked Workflow test
still passes.

DO: put the end of `bookDelivery` back as in `checkpoints/after-4-2/workflows.ts`, and run
`npm test`: five passing.

## Wrap-up

Compare `app/src/` with `checkpoints/after-4-2/`. No Worker restart is needed: the code is back
to what the Worker is already running.

Update `PROGRESS.md` (check off 4.2 with today's date).

SAY (under 80 words): a time-skipping test environment and mocked Activities test the Workflow's
logic in milliseconds; a replay test checks new code against real histories, the one thing that
catches a 3.3-style change before it ships. Next, lesson 4.3: debugging, including a bug a
teammate shipped. Say "start lesson 4.3".

STOP
