# Lesson 3.1: Replay Before You Deploy

**Covers (Versioning Workflows):** Testing many histories with `Worker.runReplayHistories`, a
per-history report, replaying the Workflows that are running right now (`client.workflow.list()`
and `intoHistories()`), shipping a second change with a patch
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-2-3/`, with `app/histories/delivery-order-2302.json` (and 1201
and 2203 in `app/histories/retired/`); dev server, courier service, and one Worker running.
**Ends at:** `checkpoints/after-3-1/` (the finished app): `replay.test.ts` rewritten,
`src/replay-check.ts` added, and the courier grace period behind a second patch.

## Learning goals

By the end the learner can:
- Replay many histories in one test and see which ones fail.
- Replay what's running on the Temporal Service against new code, before deploying it.
- Ship a new incompatible change with everything from the course: a patch, a check, a deploy.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-3/`. Check `app/histories/delivery-order-2302.json`
exists, and `app/histories/retired/delivery-order-2203.json` for Step 1 (offer to copy either from
`checkpoints/histories/`). One Worker running.

## Step 1: One report per history

ASK: "In lesson 2.3, when the replay test failed, how could you tell which saved history it was?"

STOP

SAY: Only by reading the error, and the test stopped at the first failure. The SDK has a batch
form, `Worker.runReplayHistories`: it takes many `{ workflowId, history }` pairs and yields one
result per history, with an `error` on each one that failed, instead of throwing.

DO: replace `app/src/replay.test.ts` with:

```typescript
// Replay tests: can today's Workflow code still replay every saved booking?
// Save a history with: temporal workflow show --workflow-id <ID> --output json > histories/<ID>.json
// Histories of versions this code no longer supports go in histories/retired/, which this test skips.
import { Worker } from '@temporalio/worker';
import assert from 'node:assert';
import { readdir, readFile } from 'node:fs/promises';

describe('bookDelivery replay', function () {
  this.timeout(30_000);

  it('replays every saved history without a non-determinism error', async function () {
    const files = (await readdir('histories').catch(() => [])).filter((f) => f.endsWith('.json'));
    if (files.length === 0) {
      this.skip(); // nothing saved yet
    }
    // A history doesn't record its Workflow ID; bookDelivery reads its own, so pass it in.
    const histories = await Promise.all(
      files.map(async (file) => ({
        workflowId: file.replace(/\.json$/, ''),
        history: JSON.parse(await readFile(`histories/${file}`, 'utf8')),
      })),
    );
    // Replays them all (one replay Worker), with one result per history, instead of stopping at the first failure.
    const failures: string[] = [];
    for await (const result of Worker.runReplayHistories(
      { workflowsPath: require.resolve('./workflows') },
      histories,
    )) {
      if (result.error) {
        failures.push(`histories/${result.workflowId}.json: ${result.error.name}: ${firstLine(result.error.message)}`);
      }
    }
    assert.strictEqual(failures.length, 0, `\n${failures.join('\n')}\n`);
  });
});

// The SDK's message is long; the part after "Nondeterminism error:" (or its first line) says enough.
function firstLine(message: string): string {
  return message.match(/Nondeterminism error: ([^"]+)/)?.[1] ?? message.split('\n')[0];
}
```

Walk through it briefly: read the files into pairs, replay them all, collect a line per failure,
assert there are none. If `PROGRESS.md` says TypeScript is new to them: `for await` loops over
results as they arrive; `Promise.all` waits for all the file reads.

DO (learner): `npm run typecheck`, `npm test`. Check: **8 passing**.

ASK: "Next you'll copy a retired history, 2203, back in for a moment and run the tests. Which file
will the failure name, and why does it fail?" Give the commands only after they answer.

STOP

EXPECT (with the commands): a colored core `WARN ... Failing workflow task` line above the test
name.

DO (learner):

```bash
cp histories/retired/delivery-order-2203.json histories/
npm test
```

**7 passing, 1 failing**, and the failure reads:
`histories/delivery-order-2203.json: DeterminismViolationError: Non-deprecated patch marker
encountered for change assign-courier, but there is no corresponding change command!`, then
`1 !== 0`. With several bad files it lists one line each (in testing, three files gave three
lines and `3 !== 0`).

DO (learner): `rm histories/delivery-order-2203.json` (the copy; the original stays in
`retired/`), `npm test`. Check: **8 passing**.

## Step 2: The gap

SAY: Saved files only cover the versions someone thought to save.

ASK: "Just before a deploy, which histories would make the best replay test?"

STOP

(The ones the new Worker will actually replay: the Workflows running right now.)

## Step 3: Replay what's running (REQUIRED)

SAY: The client can list Workflows with a List Filter, and `intoHistories()` turns that list into
the same `{ workflowId, history }` pairs, fetched from the Temporal Service. `package.json`
already has a script for it, `npm run replay-check`; the file is new.

DO: create `app/src/replay-check.ts`:

```typescript
// Pre-deploy check (lesson 3.1): replay the bookings that are running right now against the
// Workflow code in this folder. Run it after changing workflows.ts and before restarting the Worker.
//   npm run replay-check                 (every running bookDelivery)
//   npm run replay-check -- '<List Filter>'
import { Client, Connection } from '@temporalio/client';
import { DefaultLogger, Runtime, Worker } from '@temporalio/worker';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';

// Print only this script's own lines: no SDK warnings for each replay that fails.
Runtime.install({
  logger: new DefaultLogger('ERROR'),
  telemetryOptions: { logging: { filter: { core: 'ERROR', other: 'ERROR' } } },
});

const DEFAULT_QUERY = 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"';

async function run() {
  const query = process.argv[2] ?? DEFAULT_QUERY;
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE });
  console.log(`Replaying Workflows that match: ${query}`);

  // Fetches each matching Workflow's Event History and replays it on a replay-only Worker.
  const histories = client.workflow.list({ query }).intoHistories();
  let passed = 0;
  let failed = 0;
  for await (const result of Worker.runReplayHistories(
    { workflowsPath: require.resolve('./workflows') },
    histories,
  )) {
    if (result.error) {
      failed += 1;
      const reason = result.error.message.match(/Nondeterminism error: ([^"]+)/)?.[1] ?? result.error.message.split('\n')[0];
      console.log(`FAIL  ${result.workflowId}  ${result.error.name}: ${reason}`);
    } else {
      passed += 1;
      console.log(`ok    ${result.workflowId}`);
    }
  }
  await connection.close();

  if (passed + failed === 0) {
    console.log('Nothing matched, so there was nothing to replay. (A deploy would replay nothing either.)');
  } else {
    console.log(`${passed} ok, ${failed} failed`);
  }
  if (failed > 0) {
    console.log('Do not deploy this code: the Workflows above would fail when the new Worker replays them.');
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

Point out three things: the default List Filter is lesson 1.2's; the `Runtime.install` line keeps
the SDK's warnings out of the report; a failure sets exit code 1, so a deploy script could refuse
to continue.

ASK: "Run `npm run typecheck`, then predict: what will `npm run replay-check` print right now?"

STOP

DO (learner): `npm run replay-check`. With nothing running: `Replaying Workflows that match:
WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"`, then `Nothing matched, so there
was nothing to replay. (A deploy would replay nothing either.)`. (If something is still running,
they'll see an `ok` line for it instead.)

## Step 4: Catch a bad change before the deploy

DO (learner): deploy routine steps 1 to 3 with two bookings:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-3101 --input '{"customer":"Ada","zone":"harbor"}'
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-3102 --input '{"customer":"Bo","zone":"midtown"}'
```

Wait for both `Receipt written` lines, then Ctrl+C the Worker. SAY: these are the bookings a
deploy would replay.

SAY: Operations asks for five seconds before assigning a courier, so the courier app can catch
up. DO: in `workflows.ts`, just above the `const courier = await assignCourier(...)` line:

```typescript
  await sleep('5 seconds');
```

ASK: "`npm run typecheck` passes. What will `npm run replay-check` report for 3101 and 3102?"

STOP

DO (learner): `npm run replay-check`.

Both fail:
`FAIL  delivery-order-3101  DeterminismViolationError: Timer machine does not handle this event:
HistoryEvent(id: 11, ActivityTaskScheduled)`, the same for 3102, then `0 ok, 2 failed` and the
`Do not deploy this code` line. The new code asks for a Timer where their histories have the
`assignCourier` Activity at event 11. (`npm test` fails the same way on 2302's history, at event
13 there: 2302 has a marker and an upsert first.) The wording differs from lesson 2.2's `Activity
type ... does not match` because here the code asks for a Timer where the history has an
Activity; both are a Command of the wrong kind at that point.

If it printed `Nothing matched`, the follow-up Timers fired before the Ctrl+C and the bookings
finished. Remove the `sleep` line first (so the old code goes back out), start the Worker, then
repeat Step 4 with 3103 and 3104 (and use the next number in Step 5).

## Step 5: Ship it properly (REQUIRED)

ASK: "How would you ship this change, with what you know now?"

STOP

DO: wrap it in a new patch:

```typescript
  // Lesson 3.1: give the courier app a moment to catch up. Bookings already past this point replay without it.
  if (patched('courier-grace')) {
    await sleep('5 seconds');
  }
```

(and import `patched` again from `@temporalio/workflow`).

DO (learner): `npm run replay-check`, then `npm test`. Check: `ok` for both, `2 ok, 0 failed`;
**8 passing**.

ASK: "Before you deploy: a new booking, 3103, will start on this code. Will it pause before the
courier is assigned? Will 3101 and 3102?"

STOP

EXPECT (before they start the Worker): 3101's and 3102's follow-up Timers have almost certainly
fired while the Worker was stopped, so both complete within a second or two of the deploy.

DO (learner): deploy with `npm run worker`. Then start one booking on the new code:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-3103 --input '{"customer":"Cy","zone":"harbor"}'
```

ASK: "In the Worker's output for 3103, how far apart are `Quote received` and `Courier assigned`?
And did 3101 and 3102 pause?"

STOP

3103: five seconds (`Courier assigned (courier=Pip)`). 3101 and 3102 completed within a second or
two of the deploy (their Timers fired while the Worker was stopped), with no five-second pause:
they were past that point, so `patched` returned `false` on replay.

SAY: `courier-grace` now begins its own lifecycle, as in lesson 2.3: deprecate it once no running
booking started before this deploy, then remove it once nothing started before the deprecate
deploy is running (and closed bookings someone queries are past retention).

If they ask whether to save 3103's history: yes, it's good practice (one history per path
through the patch). It's optional; no later lesson or checkpoint needs it.

## Wrap-up

Silently compare `app/src/` with `checkpoints/after-3-1/` (mention it only if something differs): the finished app. The Worker runs this code.

Update `PROGRESS.md` (check off 3.1 with today's date).

SAY (under 80 words): `runReplayHistories` replays many histories at once with a result for each,
from saved files or straight from what's running, so the check before a deploy uses the
histories that matter. Next, lesson 3.2, the last one: choosing an approach, a few best practices,
and a self-check. Say "start lesson 3.2".

STOP
