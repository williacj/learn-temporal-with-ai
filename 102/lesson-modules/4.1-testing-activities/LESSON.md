# Lesson 4.1: Testing Activities

**Covers (Temporal 102):** Introduction to testing Temporal applications, validating correctness
of Activities, `MockActivityEnvironment`, testing expected failures
**Time:** about 20 minutes
**Starts from:** `checkpoints/after-2-3/`; dev server, courier service, and a Worker running.
**Ends at:** `checkpoints/after-4-1/`.

## Learning goals

By the end the learner can:
- Run a test suite with Mocha and read its output.
- Test an Activity with `MockActivityEnvironment`, including one that must fail without retrying.
- Say what an Activity test does and doesn't exercise (it runs the function once: no Worker, no
  Service, no retries).

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-3/`. Check the courier service answers:
`curl "http://localhost:4545/quote?zone=harbor"`.

## Step 1: Why test, and what

SAY: The engineering lead's rule: every change gets tests. A Temporal app has three things worth
testing separately: Activities (ordinary functions that touch the world), Workflows (the order
of steps and decisions), and compatibility with histories already recorded. This lesson does the
first; 4.2 does the other two.

The tools, already installed: **Mocha** runs tests (`describe` groups them, `it` is one test),
Node's built-in `assert` checks results, and `@temporalio/testing` provides Temporal-specific
helpers. `npm test` runs every `src/**/*.test.ts` file. `src/test-setup.ts` (loaded first) only
quiets the SDK's logging during tests.

ASK: "An Activity is mostly a normal async function. Why not just call `getQuote({ zone:
'harbor' })` directly in a test?"

STOP

SAY: For simple ones you can. But Activities may use Activity-only features: `log` from
`@temporalio/activity`, heartbeats, cancellation, `activityInfo()`. Those need an **Activity
Context**, which normally only a Worker provides. `MockActivityEnvironment` provides one, so the
Activity runs as it would on a Worker, minus the Worker.

## Step 2: The first tests

DO: create `app/src/activities.test.ts`:

```typescript
// Activity tests (lesson 4.1). getQuote calls the real courier service, so start it first: npm run courier
import { ApplicationFailure } from '@temporalio/activity';
import { MockActivityEnvironment } from '@temporalio/testing';
import { DefaultLogger } from '@temporalio/worker';
import assert from 'node:assert';
import { readFile, rm } from 'node:fs/promises';
import { getQuote, writeReceipt } from './activities';

// A test environment for Activities that shows only errors from the SDK, so results stay readable.
const newEnv = () => new MockActivityEnvironment(undefined, { logger: new DefaultLogger('ERROR') });

describe('getQuote', () => {
  it('returns the harbor price', async () => {
    const env = newEnv();
    const quote = await env.run(getQuote, { zone: 'harbor' });
    assert.deepStrictEqual(quote, { zone: 'harbor', price: '$8.00', eta: '30 minutes' });
  });
});
```

SAY: `env.run(getQuote, input)` calls the Activity inside the mock context. (Without the logger
option, every `log.info` would print a multi-line block.)

DO (learner): `npm test` (in `app/`).

They see `getQuote` / `✔ returns the harbor price` / `1 passing`.

STOP

## Step 3: Testing a failure on purpose

SAY: `getQuote` makes an unknown zone fail *without retrying*, with
`ApplicationFailure.nonRetryable(..., 'UnknownZone')` (they saw it in lesson 1.2; if they took
101 here, they wrote it in 101's lesson 3.2). That's behavior worth pinning down: if a
refactor turned it into a plain `Error`, Temporal would retry a hopeless booking forever.

DO: add a second test inside `describe('getQuote', ...)`:

```typescript
  it('fails without retrying for an unknown zone', async () => {
    const env = newEnv();
    await assert.rejects(env.run(getQuote, { zone: 'moon' }), (err) => {
      assert.ok(err instanceof ApplicationFailure);
      assert.strictEqual(err.type, 'UnknownZone');
      assert.strictEqual(err.nonRetryable, true);
      return true;
    });
  });
```

`assert.rejects` passes only if the promise fails, and the function checks how.

DO (learner): `npm test`. Two passing.

## Step 4: Files, and cleaning up

DO: add a `writeReceipt` test below the first `describe` block (it checks lesson 2.1's
instructions line, and deletes its file afterwards so tests leave no mess):

```typescript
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
```

DO (learner): `npm test`. Three passing.

## Step 5: What these tests don't do

ASK: "Stop the courier service (Ctrl+C in its terminal) and predict: in a real booking, `getQuote`
would retry until the service came back. What will `npm test` do?"

STOP

DO (learner): run `npm test` with the courier stopped.

EXPECT: two failures with stack traces.

The `getQuote` tests fail right away: the first with `TypeError: fetch failed`, the second
because the error isn't an `ApplicationFailure`. The `writeReceipt` test still passes.

SAY: `MockActivityEnvironment` runs the function exactly once. Retries, timeouts, and Retry
Policies belong to Temporal, not to the Activity: they only happen when a Worker runs the Activity
for a Workflow (lesson 4.3 shows a retry fixing itself in flight). Also notice `getQuote`'s tests depend on a live service; a team might instead stub
`fetch`, or treat these as integration tests. Either is fine as long as it's a choice.

DO (learner): restart the courier service (`npm run courier`) and run `npm test` again: three passing.

## Wrap-up

Compare `app/src/` with `checkpoints/after-4-1/`.

Update `PROGRESS.md` (check off 4.1 with today's date).

SAY (under 80 words): Activities are tested as functions, inside `MockActivityEnvironment` so
Activity features work; test the failures you mean as carefully as the successes. Next, lesson
4.2: testing the Workflow itself, including a 30-second wait that takes milliseconds. Say "start
lesson 4.2".

STOP
