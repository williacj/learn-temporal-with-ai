# Lesson 4.2: Tracking a Booking's Stage

**Covers (Interacting with Workflows):** Upserting Search Attributes from a Workflow, reading them
back, clearing a value, what happens to custom attributes when the dev server restarts, removing
one, the attribute types (and the sample on custom Search Attributes)
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-4-1/`; dev server, courier service, and Worker running;
`DeliveryZone` exists.
**Ends at:** `checkpoints/after-4-2/`; the dev server started with the standing command below.

## Learning goals

By the end the learner can:
- Update a Search Attribute from Workflow code with `upsertSearchAttributes`.
- Read Search Attributes back from a client.
- Explain what a dev server restart does to custom attributes, and start it so they're always there.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-4-1/`. This lesson changes `bookDelivery`: check for
running bookings and offer to terminate them, as `AGENTS.md` describes. Then run
`temporal operator search-attribute list`: `DeliveryZone` must be there (if it isn't, the dev
server restarted; recreate it as in lesson 4.1, Step 4) and `DeliveryStage` must **not** be
(Step 3 depends on it missing; on a repeat run, skip Step 3's break and say why).

## Step 1: The request

SAY: Operations, part two: "every harbor booking still waiting for **delivery**." `DeliveryZone`
gives the zone. The stage is in the `stage` variable from lesson 3.1, but a variable can only be
read by asking one booking at a time with a Query. To search by it, the booking must copy its
stage into a Search Attribute whenever it changes. From inside the Workflow that's
`upsertSearchAttributes`.

ASK: "Why not set the stage at start, like the zone?"

STOP

(It changes while the booking runs; only the Workflow knows when.)

## Step 2: Upsert the stage

DO: three edits.

1. `searchAttributes.ts`:

```typescript
// Where a booking has got to, kept up to date by the Workflow itself (lesson 4.2).
export const STAGE_KEY = defineSearchAttributeKey('DeliveryStage', SearchAttributeType.KEYWORD);
```

2. `workflows.ts`: import `upsertSearchAttributes` and `STAGE_KEY`. Under `let stage`:

```typescript
  // The stage lives in a variable (for the getStatus Query) and in a Search Attribute (for List Filters, lesson 4.2).
  const setStage = (next: Stage) => {
    stage = next;
    upsertSearchAttributes([{ key: STAGE_KEY, value: next }]);
  };
```

and change every `stage = '...'` after the quote (`quoted`, `receipt-written`,
`out-for-delivery`, `delivered`, `follow-up-sent`) to `setStage('...')`. The initial `'booked'`
stays a plain assignment.

3. `find.ts`: import `STAGE_KEY` and print `stage=` after `zone=`, as in
`checkpoints/after-4-2/find.ts`.

DO (learner): `npm run typecheck`, then restart the Worker.

STOP

## Step 3: An attribute the Service doesn't know (break on purpose)

ASK: "`DeliveryStage` doesn't exist on the Temporal Service yet. In lesson 4.1 the client's
start was refused. This time the *Workflow* sets it, after the booking has started. Predict what
happens to the booking, and what the Worker prints."

STOP

EXPECT: a long yellow `WARN` line from the SDK after each `Quote received`. That's the clue
this step is about.

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-64201 --input '{"customer":"Ada","zone":"harbor"}' --search-attribute 'DeliveryZone="harbor"'
```

Watch the Worker for half a minute. It logs `Quote received (price=$8.00)` again and again: three
at once, then about 10 seconds apart, then further apart each time. After each one comes a long
`WARN ... Error while completing workflow activation ... BadSearchAttributes: Namespace default
has no mapping defined for search attribute DeliveryStage` line. No Workflow error, though:
`temporal workflow list --query 'WorkflowId = "delivery-order-64201"'` says `Running`.

DO (learner): see what the history recorded:

```bash
temporal workflow show --workflow-id delivery-order-64201 --detailed
```

There are `WorkflowTaskFailed` events with `cause: WORKFLOW_TASK_FAILED_CAUSE_BAD_SEARCH_ATTRIBUTES`
and `BadSearchAttributes: Namespace default has no mapping defined for search attribute DeliveryStage`.
(Only the first couple of failed attempts are written to the history;
`temporal workflow describe --workflow-id delivery-order-64201 --output json` shows the pending
Workflow Task's `attempt` count climbing.)

ASK: "Is this booking Failed or stuck? What does that tell you about how Temporal treats this
kind of error?"

STOP

SAY: Stuck, not Failed: a failed Workflow Task is retried, the way 102 treats a bug, so a fix can
rescue it. The quote Activity isn't called again: its result is in the history. The log line
repeats because the failing task never completed, so each retry handles that part of the history
as new, not as replay.

## Step 4: Create it

ASK: "Predict: once you create `DeliveryStage`, does 64201 recover on its own, or do you need to
do something to it?"

STOP

DO (learner): `temporal operator search-attribute create --name DeliveryStage --type Keyword`.

At its next retry, the Worker logs `Receipt written; waiting for delivery` for 64201. It
recovered by itself. The retries space out the longer a task keeps failing (about 10 seconds
apart at first, over a minute apart after two or three minutes), so this can take a minute or
more: created about 40 seconds in, it typically recovers within about 20 seconds; created two and
a half minutes in, closer to a minute. Keep watching the Worker until it appears.

STOP

## Step 5: Find it, and read it back

DO (learner):

```bash
npm run find -- 'DeliveryZone = "harbor" AND DeliveryStage = "out-for-delivery"'
```

`delivery-order-64201  RUNNING  zone=harbor stage=out-for-delivery` and `1 found`: operations'
question, answered.

SAY: A client can also read one booking's attributes from its description; no Worker needed.

DO: `status.ts`: import `STAGE_KEY` and `ZONE_KEY`, and after the `Status:` line:

```typescript
  // What the Temporal Service has indexed for this booking (lesson 4.2). No Worker needed for this part.
  const zone = description.typedSearchAttributes.get(ZONE_KEY) ?? '(not set)';
  const indexedStage = description.typedSearchAttributes.get(STAGE_KEY) ?? '(not set)';
  console.log(`Search Attributes: DeliveryZone=${zone} DeliveryStage=${indexedStage}`);
```

DO (learner): `npm run status -- delivery-order-64201`:
`Search Attributes: DeliveryZone=harbor DeliveryStage=out-for-delivery` and
`Stage: out-for-delivery`.

ASK: "Now Rosa delivers 64201. Once it finishes, what status and `stage=` will
`npm run find -- 'DeliveryZone = "harbor"'` show for it?"

STOP

DO (learner): `npm run deliver -- 64201 Rosa`; after about 30 seconds,
`npm run find -- 'DeliveryZone = "harbor"'` shows it `COMPLETED ... stage=follow-up-sent`.

STOP

## Step 6: Restart the dev server (REQUIRED)

SAY: Warn first: this wipes every booking and account tab on the dev server, including Harbor
Bakery's tab. That's part of the point.

ASK: "The dev server keeps everything in memory. When you restart it, what happens to
`DeliveryZone` and `DeliveryStage`? And what will `npm run client` do afterward?"

STOP

DO (learner): Ctrl+C the dev server, start it again with `temporal server start-dev`, then:

```bash
temporal operator search-attribute list
temporal workflow list
npm run client -- Ada harbor 64202
```

The two custom attributes are gone, the list is empty, and the client fails as in lesson 4.1:
`Namespace default has no mapping defined for search attribute DeliveryZone`. The Worker
reconnected by itself and printed nothing.

SAY: So from now on, start the dev server with the attributes built in. Have them Ctrl+C it and
start it this way:

```bash
temporal server start-dev --search-attribute DeliveryZone=Keyword --search-attribute DeliveryStage=Keyword
```

DO (learner): `temporal operator search-attribute list` shows both as Keyword. Then
`npm run client -- Ada harbor 64202` starts (Ctrl+C the client if they like; the booking keeps
waiting). Re-open Harbor Bakery's tab: `npm run charge -- harbor-bakery 64203 8.00` (the Worker
logs `total=$8.00`: the old total went with the old server).

DO: update `PROGRESS.md`: `Dev server command: temporal server start-dev --search-attribute
DeliveryZone=Keyword --search-attribute DeliveryStage=Keyword`. (`CHEATSHEET.md` has it too.)

STOP

## Step 7: Removing, and the types

DO (learner): on a scratch attribute, so the course's two survive:

```bash
temporal operator search-attribute create --name ScratchNote --type Text
temporal operator search-attribute remove --name ScratchNote --yes
```

`Search attributes have been removed`; `list` no longer shows it.

SAY: Custom attributes come in seven types: Keyword (exact match), Text (full-text search), Int,
Double, Bool, Datetime, and KeywordList. On Temporal Cloud they're added through Cloud's own
tooling rather than `temporal operator`, and can't be removed; the docs describe both.

ASK: "Which type would you choose for a booking's price, if operations wanted 'bookings over $10'?"

STOP

(A number: Double, or Int in cents.)

## Step 8: The test

ASK: "The Workflow now upserts `DeliveryStage`. Will the tests pass?"

STOP

DO (learner): `npm test`: `8 passing`, `1 pending`, thanks to lesson 4.1's `createTestEnv()`.

ASK: "What would happen if `createTestEnv()` didn't register the attributes?"

STOP

SAY: The same as booking 64201 before the attribute existed, in the test: each Workflow Task fails and is retried, the booking never
finishes, and the two `bookDelivery` tests hang until Mocha's 60-second timeout
(`Timeout of 60000ms exceeded`), with the same `BadSearchAttributes` WARN repeating. The
`accountTab` test after them then fails with `Channel has been shut down`, a side effect of the
stuck tests' teardown. The whole run takes about two minutes. Nothing to change in the test
this time.

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-4-2/`.
Do this silently: mention it only if something differs, and fix that before the wrap-up
message.

Update `PROGRESS.md` (check off 4.2 with today's date; the dev server command is already there).
Don't mention either in the wrap-up message.

SAY (under 80 words): a Workflow keeps a Search Attribute current with `upsertSearchAttributes`;
an unknown attribute stalls the Workflow Task until it exists; the in-memory dev server forgets
custom attributes, so start it with `--search-attribute`. Next, Part 5: lesson 5.1, canceling a
booking with cleanup. Say "start lesson 5.1".

STOP
