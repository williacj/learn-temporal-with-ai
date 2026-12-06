# Lesson 1.1: Welcome and Setup

**Covers (Interacting with Workflows):** About this course, the exercise environment, conventions
**Time:** about 15 minutes, plus about 10 for the catch-up if they didn't take Temporal 102 here
**Starts from:** a fresh clone (`app/src/` as shipped: Temporal 102's finished app).
**Ends with:** dev server, courier service, and Worker running; one booking completed;
`PROGRESS.md` created.

## Learning goals

By the end the learner can:
- Say what this course adds: talking to a Workflow while it runs.
- Run the starting app: dev server, courier service, Worker, and a booking.
- (Newcomers) Name the parts of the app and the 102 ideas later lessons lean on.

---

## Step 1: Welcome

SAY: Welcome them. Until now, a Parcel Pigeon booking ran from start to finish on its own. This
course is about talking to Workflows while they run: sending them news (Signals), asking them
questions (Queries), finding them (Search Attributes), stopping them politely (cancellation), and
letting the outside world finish their work (asynchronous Activity completion). You'll explain one
idea at a time and wait for them.

SAY (required, one sentence, don't drop it): this course is unofficial (not made or endorsed by
Temporal), covers the same ground as Temporal's free "Interacting with Workflows" course, and
takes about 4.5 hours in 13 lessons.

Show this map exactly as written (13 lessons in six parts), in a code block; required, don't
summarize or skip it:

```
Part 1  Setup           1.1 Welcome
Part 2  Signals         2.1 Signals   2.2 Changing a booking in flight   2.3 Business accounts   2.4 Bookings that report back
Part 3  Queries         3.1 Where is my parcel?
Part 4  Visibility      4.1 Finding bookings   4.2 Tracking a booking's stage
Part 5  Cancellation    5.1 Canceling a booking   5.2 Waiting for a courier   5.3 Giving up on a courier
Part 6  Async           6.1 Let the courier answer   6.2 Wrap-up
```

ASK: "Two quick questions. Did you take Temporal 102, here in `../102` or on learn.temporal.io?
And how comfortable are you with TypeScript: new to it, comfortable, or daily use?"

STOP

## Step 2: Pick a mode

Use their answers to set your pace.

SAY: Explain the two modes from `AGENTS.md` in two short lines each:
- **You drive** (recommended): they type the code and run the commands; you guide and review.
- **I drive**: you make the edits; they predict what each change will do before you run it.

They can switch any time.

ASK: "Which mode would you like?"

STOP

Create `PROGRESS.md` in this course folder (`interacting/`):

```markdown
# My Progress

Mode: <You drive | I drive>
TypeScript comfort: <their answer>
Took Temporal 102: <yes, here | yes, elsewhere | no>  (only "yes, here" means they saw 102's exercises)
Dev server command: temporal server start-dev   (lesson 4.2 changes this)

## Lessons
- [ ] 1.1 Welcome and setup

## Things I found confusing
```

## Step 3: Check the tools

Run the course's setup check yourself (read-only: it starts and changes nothing) and report what
it found in one sentence (more only if something needs fixing):

```bash
npm run check --prefix app
```

It checks Node, the Temporal CLI, whether the app's packages are installed, whether a Temporal
Service is already running, and whether the ports for the courier service and the dispatch board
are free. `INFO` lines are expected at this point. If a dev server is already running, it also
lists the course's Search Attributes; "not created yet" is expected (lessons 4.1 and 4.2 create
them). The dispatch board line mentions lesson 5.2, where they'll start it. (`--prefix app` runs
the check in `app/` without changing folders.) If it can't run at all (no Node), fall back to
`node --version` and `temporal --version`.

- Node must be 20.3 or newer (the pinned Temporal SDK, 1.27.0, requires it).
- If `temporal` is missing: on macOS, `brew install temporal`. On other systems, point them to
  https://docs.temporal.io/cli#install. Wait while they install it.
- A `WARN` about a port: help them free it or choose another port, as the message says.

STOP if anything shows `FAIL`; once they've fixed it, run the check again. Otherwise continue
straight to Step 4, in the same message.

## Step 4: Install the app

DO: install dependencies in `app/` (in **You drive** mode, the learner runs it):

```bash
cd app && npm install
```

EXPECT: newer npm versions may print a warning that some packages "have install scripts not yet
covered by allowScripts," and may report audit "vulnerabilities" and suggest
`npm audit fix --force`. Tell them in advance: both are harmless here, and they shouldn't run the
audit fix, which can move the pinned packages to other major versions.

ASK: "Tell me when it's finished."

STOP

(If they ask about the extra npm scripts in `package.json`, such as `deliver` or `accept`: they're
for files later lessons add, and won't work until then.)

## Step 5: Start the processes

SAY: The app needs three long-running processes, each in its own terminal window or tab. List
them, then have them start each one:

1. **The dev server** (any folder): `temporal server start-dev`. If 102's dev server is still
   running, they can keep it. If the port is already in use, that is probably why.
2. **The courier service** (in `app/`): `npm run courier`.
3. **A Worker** (in `app/`): `npm run worker`.

EXPECT: before the Worker starts, mention that it prints a block of bundling output (lines about
`workflow-bundle`, modules, and `webpack ... compiled successfully`) and a line about Nexus, a
feature this course doesn't use. That's normal; after it, the app's own logs are one line each.

ASK: "Find the line that says where the Worker is polling. What does it say?"

STOP

Check: `Worker polling task queue "parcel-pigeon" on localhost:7233 (Namespace "default"). Ctrl+C
to stop.`

## Step 6: One booking

ASK: "Before you run it: what does a booking do today, step by step, and how long does it take?
If you didn't take 102 here, guess from the file `app/src/workflows.ts`."

STOP

DO (learner): in a spare terminal, in `app/`:

```bash
npm run client -- Ada harbor 61101
```

They should see `Started Workflow delivery-order-61101`, then, about 30 seconds later,
`Result: Ada, your parcel to harbor costs $8.00 and arrives in about 30 minutes.` and
`Receipt: receipts/delivery-order-61101.txt`. A follow-up file appears in `app/outbox/`.

SAY (REQUIRED), with the command: order numbers in this course have five digits, `6NMxx` for
lesson N.M (this is lesson 1.1, so 61101). A number can be used only once, so each lesson has its
own hundred.

ASK: "Tell me what it printed."

STOP

Compare with their prediction: get a quote (an Activity), write a receipt (an Activity), wait 30
seconds on a durable Timer, send the follow-up (an Activity), return. Keep the comparison to two or
three sentences, then ask:

ASK: "Right now, once a booking has started, can anyone change it or ask it anything while it
runs? What can you do to a running booking at all?"

STOP

SAY: Close it: today you can only start it, cancel or terminate it, and read its history. You
can't tell it "delivered" or ask it "where are you?" That is what this course adds.

If `PROGRESS.md` says they took Temporal 102 here, skip to the wrap-up. Otherwise do Step 7.

## Step 7: Catch-up (only for learners who didn't take Temporal 102 here)

Keep each part to one short turn, and check understanding after each. Newcomers without
Temporal 101 either should be pointed to `../101` and `../102` first.

7a. SAY: The app as it stands, in a code block:

```
bookDelivery(request)          input: customer, zone, instructions?, promoCode?
  getQuote        Activity     courier service on port 4545
  applyPromo      Activity     only with a promo code
  writeReceipt    Activity     receipts/<workflow ID>.txt
  sleep(30 s)     Timer        kept by the Temporal Service
  sendFollowUp    Activity     outbox/<workflow ID>.txt
```

The client (`src/client.ts`) starts it; the Worker (`src/worker.ts`) runs it.

ASK: "Which process runs the code that calls the courier service: the client, the Worker, or the
dev server?"

STOP

(The Worker.)

7b. SAY: The Workflow ID is `delivery-order-<order number>`, started with the reuse policy
`REJECT_DUPLICATE`: a closed booking's ID can never be used again, so one order number means one
booking. That's why each lesson uses fresh numbers, and why a number used on a detour is gone.

ASK: "If you run `npm run client -- Ada harbor 61101` again now, what do you expect?"

STOP

(It's refused: that ID was already used. Running it is optional.)

7c. SAY: Workers recover by **replay**: they re-run the Workflow code from the top against the
Event History. So changing Workflow code while a booking is waiting can break that booking when it
next moves (a non-determinism error) or make it do something it never planned. That's why lessons
that change `bookDelivery` start by terminating old bookings that are still running.

ASK: "Why does a booking that's waiting on its Timer survive a Worker restart?"

STOP

(The Timer is kept by the Temporal Service; any Worker replays the history and carries on.)

7d. SAY: Cancel vs terminate, in one line each: **cancel** asks the Workflow to stop and lets its
code react and clean up; **terminate** closes it at once without running any more of its code.
Part 5 builds on this.

7e. SAY: Two tools they'll use every lesson. `npm test` runs Activity tests (they call the real
courier service, so it must be running) and Workflow tests in a **time-skipping** test
environment with mocked Activities, where a 30-second Timer passes in milliseconds.
`npm run status -- <workflow ID>` shows a booking's status. Have them run `npm test`.

EXPECT: one `WARN` line from the test server about `Temporal Server 1.16.0 or newer` and
heartbeat details appears in every test run in this course. It's harmless. The summary is
`6 passing` and `1 pending` (a replay test that has no saved histories yet).

ASK: "How long did the test's 30-second timer take? It prints it."

STOP

(Tens of milliseconds: time skipping.)

## Wrap-up

Update `PROGRESS.md` (check off 1.1 with today's date).
Don't mention this in the wrap-up message.

SAY (under 80 words): everything is running, and a booking still runs on its own from start to
finish. Leave the dev server, courier service, and Worker running. Next is lesson 2.1: couriers
get a way to tell a running booking "delivered." Tell them to say "start lesson 2.1".

STOP
