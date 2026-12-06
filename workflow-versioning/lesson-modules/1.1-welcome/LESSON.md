# Lesson 1.1: Welcome and Setup

**Covers (Versioning Workflows):** About this course, the development environment, a recap of
replay, non-determinism, and the app's tests
**Time:** about 15 minutes, plus about 10 for the catch-up if they didn't take Temporal 102 here
**Starts from:** a fresh clone (`app/src/` as shipped). **Ends with:** dev server, courier
service, and Worker running; one booking completed; `npm test` run; `PROGRESS.md` created.

## Learning goals

By the end the learner can:
- Say what problem this course solves and how it works.
- Run the starting app: dev server, courier service, Worker, a booking, and the tests.
- (Newcomers) Explain replay and a non-determinism error in Parcel Pigeon terms, and say what
  each of the app's three test files checks.

---

## Step 1: Welcome

SAY: Welcome them. The app they'll work on is Parcel Pigeon's booking Workflow, already live, and
its bookings wait a long time before they finish. So every change to the Workflow code lands on
bookings that are halfway through. This course is about shipping those changes without breaking
anything: knowing which changes are risky, two ways to ship them, and how to check before a
deploy. The app is Temporal 102's finished app; the course adds one Activity, one script, and a
few small edits, and the interesting part is *how* each edit ships.

Always include one sentence saying the course is unofficial (not made or endorsed by Temporal) and
covers the same ground as Temporal's free Versioning Workflows course.

Show this map as written (seven lessons in three parts), in a code block:

```
Part 1  Foundations   1.1 Setup   1.2 Which changes need versioning?
Part 2  Versioning    2.1 A new Workflow Type   2.2 Patching   2.3 Retiring a patch
Part 3  Practice      3.1 Replay before you deploy   3.2 Choosing a strategy (wrap-up)
```

ASK: "Two quick questions. Did you take Temporal 102, here in `../102` or on learn.temporal.io?
And how comfortable are you with TypeScript: new to it, comfortable, or daily use?"

STOP

## Step 2: Pick a mode

SAY: Explain the two modes from `AGENTS.md` in two short lines each:
- **You drive** (recommended): they type the code and run the commands; you guide and review.
- **I drive**: you make the edits; they predict what each change will do before you run it.

They can switch any time.

ASK: "Which mode would you like?"

STOP

Create `PROGRESS.md` in this course folder (`workflow-versioning/`):

```markdown
# My Progress

Mode: <You drive | I drive>
TypeScript comfort: <their answer>
Took Temporal 102: <yes, here | yes, elsewhere | no>  (only "yes, here" means they saw 102's exercises)

## Lessons
- [ ] 1.1 Welcome and setup

## Things I found confusing
```

## Step 3: Check the tools

Run the course's setup check yourself (read-only: it starts and changes nothing) and report what
it found in one line:

```bash
npm run check --prefix app
```

It checks Node, the Temporal CLI, whether the app's packages are installed, whether a Temporal
Service is already running, and whether the courier service's port is free. `INFO` lines are
expected at this point. If it can't run at all (no Node), fall back to `node --version` and
`temporal --version`.

- Node must be 20.3 or newer (the pinned Temporal SDK, 1.27.0, requires it).
- If `temporal` is missing: on macOS, `brew install temporal`. On other systems, point them to
  https://docs.temporal.io/cli#install. Wait while they install it.
- `OK ... courier service is already running`: often 102's courier service, which is the same
  program. Keep it, and skip starting the courier in Step 5.
- A `WARN` about the courier port means some other program holds it. Have them stop that program,
  or choose another port as the message says.

STOP if anything shows `FAIL`; once they've fixed it, run the check again. Otherwise continue
to Step 4 in the same turn.

## Step 4: Install the app

If the check said the app's packages are already installed, there's nothing to install: say so,
ASK "Ready to start the three processes?", and STOP (then go to Step 5). Otherwise, DO: install
dependencies in `app/` (in **You drive** mode, the learner runs it):

```bash
cd app && npm install
```

EXPECT: newer npm versions may print a warning that some packages "have install scripts not yet
covered by allowScripts," and may report audit "vulnerabilities" and suggest
`npm audit fix --force`. Tell them in advance: both are harmless here, and they shouldn't run the
audit fix, which can move the pinned packages to other major versions.

STOP

## Step 5: Start the processes

SAY: Three long-running processes, each in its own terminal window or tab:

1. **The dev server** (any folder): `temporal server start-dev`. If one from Temporal 102 is still
   running, keep it. It keeps everything in memory, so leave it running between lessons if you
   can; nothing breaks if it restarts.
2. **The courier service** (in `app/`): `npm run courier`, unless Step 3 found it already
   running. EXPECT: if it exits with `EADDRINUSE`, a courier is already running on that port;
   keep that one.
3. **One Worker** (in `app/`): `npm run worker`. If a second Worker from 102 is still running,
   stop it: this course always runs exactly one.

EXPECT: before the Worker starts, mention that it prints a block of bundler output and a few
`INFO` lines (the bundle, a state change, and a line about Nexus, a feature this course doesn't
use). That's normal.

ASK: "Find the line that says where the Worker is polling. What does it say?"

STOP

Check: `Worker polling task queue "parcel-pigeon" on localhost:7233 (Namespace "default"). Ctrl+C
to stop.`

## Step 6: One booking, and the tests

If they took Temporal 102 here, ASK: "Before you run it: what will a booking do, and about how
long until the client prints its result?" Everyone else: ASK them to run it and notice how long
the result takes.

STOP

DO (learner): in a spare terminal, in `app/`:

```bash
npm run client -- Ada harbor 1101
```

They see `Started Workflow delivery-order-1101`, then about 30 seconds later
`Result: Ada, your parcel to harbor costs $8.00 and arrives in about 30 minutes.` and
`Receipt: receipts/delivery-order-1101.txt`. The Worker logs the quote and `Receipt written;
waiting before the follow-up (... delay=30 seconds)`, then the follow-up about 30 seconds later.
End the turn with "Tell me what the client printed, and how long it took."

STOP

Compare the result with their prediction (or their timing), then, in the same turn, ASK: "Next,
the tests: three test files, and nothing saved in `histories/` yet. Will all of them pass?"

STOP

EXPECT (give it once, just before they run the command): the first time the tests run on a
machine, they download a test server (about 66 MB) once. A colored `WARN` from the SDK's core
about `Temporal Server 1.16.0 or newer is required ... heartbeat details` appears during the
Workflow test; it doesn't affect these tests.

DO (learner): `npm test` (in `app/`, with the courier service running: two tests call it).

Check: **6 passing, 1 pending**. The pending one is `bookDelivery replay`: there are no saved
histories yet, so it skips. Lesson 1.2 saves the first one. "Pending" means skipped, neither passed
nor failed; if they predicted it would pass or fail, say it did neither.

If they took Temporal 102 here, skip to the wrap-up. Otherwise do Step 7.

## Step 7: Catch-up (only for learners who didn't take Temporal 102 here)

One short turn each; check understanding after each.

7a. SAY: The app in one paragraph. Open `app/src/workflows.ts` together. `bookDelivery` gets a
quote from the courier service (`getQuote`), applies a promo code if there is one, writes a
receipt (`writeReceipt`), waits 30 seconds with `sleep` (a durable Timer; in real life it would be
a day), sends a "how did we do?" message (`sendFollowUp`), and returns. Each booking's Workflow ID
is `delivery-order-<order number>`, and the client refuses an order number that was already used.

ASK: "While a booking waits in that `sleep`, where is the wait kept: in the Worker, or somewhere
else?"

STOP

(The Temporal Service keeps the Timer. No Worker needs to be running while it waits.)

7b. SAY: Replay. When a Worker picks up a booking it has no state for (after a restart, or because
another Worker ran the earlier steps), it runs `bookDelivery` from the top against the booking's
Event History. Each Activity call or Timer the code asks for (a Command) is matched with what the
history says already happened, and finished results are read from the history.

ASK: "A booking is in its wait and the Worker restarts. When the Timer fires, the new Worker
replays the booking. Does it call the courier service and write the receipt again?"

STOP

(No: both already happened, so replay reads their results from the history. Then it carries on
from the wait.)

7c. SAY: A non-determinism error. If the code on the new Worker asks for different Commands than
the history recorded, say a new Activity where the history has `writeReceipt`, replay can't line
them up. The Worker fails the Workflow Task, and the booking stays Running, stuck, until code that
matches its history is deployed. Changing Workflow code while bookings are in flight risks exactly
this. Don't run it now; this course is about never shipping it.

7d. SAY: The three test files, briefly: `activities.test.ts` runs each Activity on its own;
`workflows.test.ts` runs the whole Workflow with fake (mocked) Activities on a test server that
skips time, so the wait takes milliseconds; `replay.test.ts` feeds every saved history in
`app/histories/` to today's Workflow code and fails if replay disagrees. That last one is how you
catch 7c before a deploy.

ASK: "Which of the three would catch a change that strands bookings already in flight?"

STOP

(The replay test, as long as a history from before the change is saved.)

## Wrap-up

Update `PROGRESS.md` (check off 1.1 with today's date).

SAY (under 80 words): everything is running, and the app is the starting point for the whole
course. Leave the dev server, courier, and Worker running. Next is lesson 1.2: which changes need
versioning at all, and a change that looks safe. Tell them to say "start lesson 1.2".

STOP
