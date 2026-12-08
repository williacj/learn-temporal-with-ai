# Lesson 1.2: Which Changes Need Versioning?

**Covers (Versioning Workflows):** What Workflow versioning is for, which changes need it,
finding open executions of a Workflow Type, saving an Event History, what the determinism check
compares (and what it doesn't), the approaches in one line each
**Time:** about 10 minutes
**Starts from:** `app/src/` as shipped; dev server, courier service, and one Worker running.
**Ends at:** `checkpoints/after-1-2/`, with `app/histories/delivery-order-1201.json` saved.

## Learning goals

By the end the learner can:
- Say when a change to Workflow code needs versioning: it changes the Commands for a part of the
  Workflow that running executions have already passed.
- List the running executions of a Workflow Type with a List Filter.
- Save an Event History as JSON and use it in the replay test.
- Explain why a change can pass replay and still not do what was meant.

---

## Step 0: State check (instructor)

`app/src/` should be as shipped (Temporal 102's finished app): `workflows.ts` still says
`FOLLOW_UP_DELAY = '30 seconds'`. Check the three processes are running (one
Worker). `app/histories/` doesn't exist yet in a fresh course; if it holds files from an earlier
attempt, ask before moving them aside.

## Step 1: The question (REQUIRED)

SAY: Versioning means changing Workflow code without breaking the executions already running it.
Trouble needs two things together: (a) the change alters the Commands (Activity calls, Timers,
their order) in a part of the Workflow that some execution has already passed, and (b) such
executions exist. Without both, there's nothing to version.

ASK (first batch, answer all three together): "Do these need versioning, yes or no? a) Change the
receipt's wording inside `writeReceipt` in `activities.ts`. b) Change `client.ts` to name bookings
`booking-<n>` instead of `delivery-order-<n>`. c) Start booking a new zone value."

STOP

All three: no. (a) is Activity code: replay never re-runs a completed Activity, it reads the
result from the history. (b) is client code, which isn't in the Workflow at all. (c) is input data.
Give this answer on its own and end the turn with "Ready for two harder ones?" The second batch
goes in the next message.

STOP

ASK (second batch): "d) Call a new Activity in `bookDelivery` before `writeReceipt`. e) Change
`FOLLOW_UP_DELAY` from 30 seconds to 1 minute."

STOP

(d) is yes: a booking already past the quote has `writeReceipt` next in its history, and the new
code would ask for something else. Lessons 2.1 to 2.3 are about exactly this change. For (e),
don't reveal the answer: "we'll run it in Step 4."

## Step 2: Who is running right now? (REQUIRED)

SAY: Condition (b) is a question you can ask the Temporal Service. A **List Filter** is a query
over Workflow Executions, by type, status, start time, and more.

ASK: "You'll start one booking, then immediately list the running `bookDelivery` executions. How
many rows do you expect?"

STOP

DO (learner): run these straight after each other, in `app/`:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-1201 --input '{"customer":"Ada","zone":"harbor"}'
temporal workflow list --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"'
```

The first prints `Running execution:` with the WorkflowId, RunId, Type, Namespace, and TaskQueue.
The list shows one row: Running, `delivery-order-1201`, `bookDelivery`. Without the
`ExecutionStatus` part it would also list 1101, Completed.

If the list printed nothing, more than 30 seconds passed and 1201 already finished. Start 1202
with the same commands (and use the next number for every later booking in this lesson).

Web UI (http://localhost:8233): the same filter text works in the search box on the Workflows
page. NO BROWSER: the CLI command above is the whole step.

SAY: Before any risky deploy, this is the question: if the list is empty and nothing new will
start, there's nothing to break. These filters work out of the box on the dev server; other
setups are covered in the docs.

## Step 3: Save version 0 (REQUIRED)

DO (learner): once 1201 has completed (about 30 seconds after it started; the Worker logs
`Booking complete`), save its history:

```bash
mkdir -p histories
temporal workflow show --workflow-id delivery-order-1201 --output json > histories/delivery-order-1201.json
```

(The file name must be the Workflow ID: the replay test passes it in. `histories/` doesn't exist
in a fresh clone, hence the `mkdir`.)

Web UI: a Workflow's history page can download the history as JSON. NO BROWSER: the command above.

ASK: "Run `npm test`. The replay test skipped in lesson 1.1. What now?"

STOP

**7 passing**: the replay test replayed 1201's history against today's code. SAY: This file is a
recording of the current version of `bookDelivery`. Keep it; later lessons test every change
against it. End the turn with "Ready for the first change?"

STOP

## Step 4: A change that looks safe (REQUIRED)

SAY: Marketing's request: the follow-up arrives too early. Set `FOLLOW_UP_DELAY` to 1 minute (in
real life, two days instead of one). This is also the first deploy of the course, so introduce
the **deploy routine** from `AGENTS.md`, which every later lesson uses:

1. Start the bookings that should be in flight, with the old Worker running.
2. Wait for each one's `Receipt written; waiting before the follow-up` line.
3. Stop the Worker (Ctrl+C). Bookings stay Running; their Timers still fire on the server.
4. Change the code, `npm run typecheck`, `npm test`.
5. Start the Worker: that's the deploy.

A running Worker ignores file edits: it bundled `workflows.ts` when it started, so a change ships
only when the Worker starts again.

ASK: "Why can step 4 take as long as you like?"

STOP

(The Worker is stopped, and the bookings' Timers are kept and fired by the Temporal Service; each
booking simply waits for a Worker to come back.)

DO (learner), steps 1 to 3:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-1202 --input '{"customer":"Bo","zone":"midtown"}'
```

Wait for 1202's `Receipt written` line (a second or two), then Ctrl+C in the Worker's terminal.
If more than 30 seconds pass before the Ctrl+C, 1202 finishes on the old code: start 1203 the same
way and use it instead. End the turn with "Tell me when the Worker is stopped."

STOP

DO (learner), step 4, the edit: in `workflows.ts`, `const FOLLOW_UP_DELAY = '1 minute';`. In
`workflows.test.ts`, change the log line's text to `(the 1-minute timer took ...)` so it stays
true.

ASK: "Before you run the tests, two predictions. Will the replay test pass against 1201's
history? And when the Worker starts, will 1202 wait 30 seconds in total, or a minute?"

STOP

DO (learner): `npm run typecheck` and `npm test`.

Check: **7 passing**, and the log line says the 1-minute timer took well under a second. In this
turn, only confirm the first prediction (one sentence on why is enough: the check doesn't compare
durations; the full answer comes after the history). Keep the second prediction open. End the
turn with "Ready to deploy?"

STOP

EXPECT: before they start the Worker and look at the history, tell them two things. If 1202's 30
seconds ran out while the Worker was stopped, it finishes within about a second of the Worker
starting: the Timer wasn't skipped; it fired on time and the booking was waiting for a Worker. In
that case the history also shows a `WorkflowTaskTimedOut` after `TimerFired`: the task waited
about 10 seconds for the stopped Worker before going back to the Task Queue. Not an error.

DO (learner), step 5: `npm run worker`. Then:

```bash
temporal workflow show --workflow-id delivery-order-1202
```

ASK: "Find `TimerStarted` and `TimerFired`. How far apart are their times?"

STOP

30 seconds (events 17 and 18 in testing): the old duration.

SAY: The determinism check compares *which* Commands happen in *which order*: an Activity of
this type, a Timer, the Workflow completing. It doesn't compare a Timer's duration or an Activity's
arguments. And a Timer that already started keeps the duration it started with. So (e) passes
replay and needs no versioning, but it doesn't do what Marketing meant for bookings already
waiting. "Passes replay" and "behaves as you meant" are different questions.

ASK: "A booking started now: what delay will its `Receipt written` line show?"

STOP

DO (learner): start one booking on the new code and find its `Receipt written` line in the
Worker's output:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-1203 --input '{"customer":"Cy","zone":"uplands"}'
```

(Use the next free number if 1203 was used above.) Check: the line ends `delay=1 minute`.

## Step 5: The ways to ship change (d)

SAY: For a change like (d), there are three approaches, one line each:
- **A new Workflow Type**: copy the Workflow under a new name, start new bookings on it, delete
  the old one when none are running. Lesson 2.1.
- **Patching**: one Workflow with a branch, `patched()`, that keeps old executions on the old path.
  Lessons 2.2 and 2.3.
- **Worker Versioning**: can keep each execution on the Worker version it started on. A separate
  topic; lesson 3.2 says a word about it.

ASK: "From the one-liners alone: which would you reach for first, and why?"

STOP

(Any answer is fine; lesson 3.2 compares them after they've used two.)

## Wrap-up

Silently compare `app/src/` with `checkpoints/after-1-2/` (mention it only if something differs) (`FOLLOW_UP_DELAY = '1 minute'` and the test's
log line). The Worker should be running the new code. `app/histories/` holds
`delivery-order-1201.json`.

Update `PROGRESS.md` (check off 1.2 with today's date).

SAY (under 80 words): a change needs versioning when it alters Commands that running executions
already passed; the List Filter shows whether any exist, and passing replay isn't the same as
behaving as meant. Next, lesson 2.1: shipping a real incompatible change as a new Workflow Type.
Say "start lesson 2.1".

STOP
