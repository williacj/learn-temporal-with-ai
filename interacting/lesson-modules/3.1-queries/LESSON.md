# Lesson 3.1: Queries: Where Is My Parcel?

**Covers (Interacting with Workflows):** What Queries are, defining and handling them, sending
them from the CLI and from a client, what a Query handler must not do, static and dynamic
definitions, a hands-on exercise adding a Query
**Time:** about 20 minutes
**Starts from:** `checkpoints/after-2-4/`; dev server, courier service, and Worker running;
`account-harbor-bakery` running.
**Ends at:** `checkpoints/after-3-1/`.

## Learning goals

By the end the learner can:
- Say how a Query differs from a Signal.
- Add a Query handler and call it from the CLI and from client code.
- Explain why a Query needs a Worker and what a Query handler must not do.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-4/`. Check for running bookings and offer to
terminate them, as `AGENTS.md` describes. Check that `account-harbor-bakery` is running
(`temporal workflow list --query 'WorkflowId = "account-harbor-bakery"'`); if not, re-open it with
`npm run charge -- harbor-bakery 63190 8.00`.

## Step 1: The request

SAY: Support: when a customer calls, they want to see where the parcel is right now and what the
instructions say. `npm run status` shows only Running or Completed.

ASK: "Could support use a Signal to find out? What's missing?"

STOP

SAY: A Signal is one-way: it can't return anything. A **Query** is the other direction: a
synchronous request that returns a value from a running (or closed) Workflow, read-only. Signals
change state; Queries read it. A Query answers with the state as of the events the Workflow has
already processed.

ASK: "Support asks a booking for its stage. Should that change anything in the booking?"

STOP

(No: a Query only reads.)

## Step 2: Add `getStatus`

DO: three edits.

1. `shared.ts`:

```typescript
// Where a booking has got to (lesson 3.1).
export type Stage = 'booked' | 'quoted' | 'receipt-written' | 'out-for-delivery' | 'delivered' | 'follow-up-sent';

// What the getStatus Query returns (lesson 3.1).
export interface BookingStatus {
  stage: Stage;
  instructions?: string;
  deliveredBy?: string;
}
```

2. `messages.ts`: import `defineQuery` too (and `BookingStatus` as a type):

```typescript
// Query: where is this booking, and what are its instructions? (lesson 3.1)
export const getStatusQuery = defineQuery<BookingStatus>('getStatus');
```

3. `workflows.ts`: import `getStatusQuery` and `Stage`. With the other handlers at the top:

```typescript
  // Queries only read: return a value, change nothing (lesson 3.1).
  let stage: Stage = 'booked';
  setHandler(getStatusQuery, () => ({ stage, instructions, deliveredBy: delivery?.courier }));
```

Then set `stage` as the booking moves: `stage = 'quoted';` after the quote log line,
`stage = 'receipt-written';` after `writeReceipt`, `stage = 'out-for-delivery';` just before the
`condition`, `stage = 'delivered';` after `deliveredBy`, and `stage = 'follow-up-sent';` after
`sendFollowUp`. (`checkpoints/after-3-1/workflows.ts` has them all.)

(If the learner notices: `receipt-written` and `out-for-delivery` are set with no `await` between
them, so a Query never sees `receipt-written`. It does show up in lesson 4.2, where each stage is
also recorded in the history.)

DO (learner): `npm run typecheck`, then restart the Worker.

STOP

## Step 3: Ask a booking

ASK: "Does a Query add events to the history, the way a Signal did?"

STOP

DO (learner): book 63101 and wait until the Worker logs `Receipt written; waiting for delivery`:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-63101 --input '{"customer":"Ada","zone":"harbor","instructions":"Ring the bell"}'
```

Then note the last event number, query twice, and look again:

```bash
temporal workflow show --workflow-id delivery-order-63101
temporal workflow query --workflow-id delivery-order-63101 --name getStatus
temporal workflow query --workflow-id delivery-order-63101 --name getStatus
temporal workflow show --workflow-id delivery-order-63101
```

STOP

Check: each query prints `Query result:` and
`QueryResult {"instructions":"Ring the bell","stage":"out-for-delivery"}`, and the last event
number is the same in both `show`s.

SAY: A Query isn't recorded, because it changes nothing: replay never needs it. That's also why
its handler must not change state.

## Step 4: From code

DO: `status.ts`: add a new import line, `import { getStatusQuery } from './messages';` (the file
has no `./messages` import yet), and after the `Status:` line:

```typescript
  // Ask the booking itself (lesson 3.1). A Worker answers, even for a booking that has finished.
  const status = await handle.query(getStatusQuery);
  console.log(`Stage: ${status.stage}`);
  console.log(`Instructions: ${status.instructions ?? '(none)'}`);
  if (status.deliveredBy) {
    console.log(`Delivered by: ${status.deliveredBy}`);
  }
```

DO (learner): `npm run status -- delivery-order-63101`: `Status: RUNNING`,
`Stage: out-for-delivery`, `Instructions: Ring the bell`.

STOP

ASK: "Next you'll deliver 63101 and query it straight away. Predict: what stage will it report,
and will it show who delivered it?"

STOP

DO (learner): `npm run deliver -- 63101 Rosa`, then query again with the CLI
(`temporal workflow query --workflow-id delivery-order-63101 --name getStatus`): stage
`delivered`, `"deliveredBy":"Rosa"`.

STOP

ASK: "After the follow-up, the booking is Completed. Can you still query it? Predict before you
try."

STOP

DO (learner): after about 30 seconds, `temporal workflow query --workflow-id delivery-order-63101 --name getStatus`.

It works: `{"deliveredBy":"Rosa","instructions":"Ring the bell","stage":"follow-up-sent"}`.

## Step 5: Who answers? (break on purpose)

ASK: "Nothing is running in a completed booking. So who computed that answer?"

STOP

SAY: A Worker did: it replayed the booking's history to rebuild its state, then ran the Query
handler. The Temporal Service never runs Workflow code.

ASK: "So predict: stop the Worker, then query 63101 again. What happens?"

STOP

EXPECT: the command seems to hang for about 30 seconds, then fails. Tell them first.

DO (learner): stop the Worker (Ctrl+C), then run the same query.

After about 30 seconds: `Error: querying workflow failed: no poller seen for task queue recently,
worker may be down`. (`npm run status` prints `Status: COMPLETED` at once, since describing needs
no Worker, then fails the same way at the Query.)

DO (learner): start the Worker again.

STOP

## Step 6: What a Query handler can't do

SAY: Because a Query isn't recorded, its handler must return a value and do nothing else: no state
changes, no Activities, no Timers. It also can't be `async`.

DO (learner, optional): change the handler to `async () => ({ ... })` and run
`npm run typecheck`: `error TS2769: No overload matches this call.` Then put it back.

STOP

## Step 7: The tab's Query (the course's exercise)

SAY: Finance wants to see a tab's total without waiting for an invoice. Their turn to write it.

DO: in **You drive** mode, ask them to add a `getTab` Query to `accountTab` that returns its
current `TabState`, with a hint if needed: define `getTabQuery = defineQuery<TabState>('getTab')`
in `messages.ts`, and in `accountTab`, after the Signal handler:

```typescript
  setHandler(getTabQuery, () => ({ account: state.account, totalCents, charges, pending }));
```

ASK: "Harbor Bakery's tab is running on the old code right now. When you restart the Worker with a
new Query handler in `accountTab`, will that running tab break?"

STOP

DO (learner): `npm run typecheck`, restart the Worker, then:

```bash
temporal workflow query --workflow-id account-harbor-bakery --name getTab
```

It answers with its current state, for example
`{"account":"harbor-bakery","charges":3,"pending":null,"totalCents":2750}` (the CLI prints an
empty queue as `null`). The Worker logs no errors.

SAY: Registering a handler isn't a Command, so replay is unaffected: adding a Query to a running
Workflow is safe.

STOP

## Step 8: Static and dynamic

SAY: This app defines every Signal and Query once, at module level in `messages.ts`: one place,
type-checked on both sides. For names known only at runtime, you can define them inline or use
one handler that decides from its arguments.

ASK: "A Signal with a misspelled name was accepted and recorded. Predict: what happens if you
query 63101 with a misspelled name, `getStatuss`?"

STOP

DO (learner): `temporal workflow query --workflow-id delivery-order-63101 --name getStatuss`

`Error: querying workflow failed: Workflow did not register a handler for getStatuss. Registered
queries: [__stack_trace __enhanced_stack_trace __temporal_workflow_metadata getStatus]`. The
first three are built into the SDK.

STOP

## Step 9: The test

ASK: "Will the tests still pass?"

STOP

DO (learner): `npm test`: `8 passing`, `1 pending`.

DO: update `workflows.test.ts` as in `checkpoints/after-3-1/workflows.test.ts` (in **You drive**
mode, copy it; two turns, as `AGENTS.md` says). What's new: a small helper, `queryUntil`, repeats a Query for
up to about 5 seconds until the answer is the one expected. The booking test asks `getStatus`
before sending the delivery Signal and expects `out-for-delivery` with the updated instructions.
The tab test now waits for the new run, then asks `getTab` until it has 4 charges (1400 cents).

SAY (only if they ask why the tab test waits for the new run): a Query sent while the tab is
partway through continuing as new can hang the test until Mocha's timeout, so the test waits for
the new run first.

DO (learner): `npm test`: `8 passing`, `1 pending`.

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-3-1/`.
Do this silently: mention it only if something differs, and fix that before the wrap-up
message.

Update `PROGRESS.md` (check off 3.1 with today's date).
Don't mention either in the wrap-up message.

SAY (under 80 words): a Query reads a Workflow's state and returns it; it isn't recorded, a Worker
answers it (even for closed Workflows), and its handler must not change anything. Next, Part 4:
lesson 4.1 finds bookings without knowing their IDs. Say "start lesson 4.1".

STOP
