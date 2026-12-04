# Lesson 1.1: Welcome and Setup

**Covers (Temporal 102):** About this course, development environment, the starting app
**Time:** about 15 minutes, plus about 10 for the catch-up if they skipped Temporal 101 here
**Starts from:** a fresh clone (`app/src/` as shipped). **Ends with:** dev server, courier
service, and Worker running; one booking completed; `PROGRESS.md` created.

## Learning goals

By the end the learner can:
- Say what this course adds on top of Temporal 101 and how it works.
- Run the starting app: dev server, courier service, Worker, and a booking.
- (Newcomers) Name the parts of a Temporal app and what each does in Parcel Pigeon.

---

## Step 1: Welcome

SAY: Welcome them. This course picks up where Temporal 101 left off: same app, same tutor, harder
questions. What happens to a running Workflow when you deploy new code? How do you test a
Workflow that waits a day? How do you find out why a booking is stuck? You'll explain one idea at
a time and wait for them. Mention it's unofficial and covers the same ground as Temporal's free
Temporal 102 course.

Show this map as written (13 lessons in five parts), in a code block:

```
Part 1  Foundations   1.1 Setup   1.2 Key concepts, revisited
Part 2  Building      2.1 Inputs and IDs   2.2 Logs and results   2.3 Durable timers
Part 3  Under the hood   3.1 Event History in depth   3.2 Determinism   3.3 A bad deploy
Part 4  Quality       4.1 Testing Activities   4.2 Testing Workflows   4.3 Debugging
Part 5  Shipping      5.1 Toward production   5.2 Wrap-up
```

ASK: "Two quick questions. Did you take Temporal 101, here in `../101` or on learn.temporal.io? And
how comfortable are you with TypeScript: new to it, comfortable, or daily use?"

STOP

## Step 2: Pick a mode

Use their answers to set your pace.

SAY: Explain the two modes from `AGENTS.md` in two short lines each:
- **You drive** (recommended): they type the code and run the commands; you guide and review.
- **I drive**: you make the edits; they predict what each change will do before you run it.

They can switch any time.

ASK: "Which mode would you like?"

STOP

Create `PROGRESS.md` in this course folder (`102/`):

```markdown
# My Progress

Mode: <You drive | I drive>
TypeScript comfort: <their answer>
Took Temporal 101: <yes, here | yes, elsewhere | no>  (only "yes, here" means they saw 101's exercises)

## Lessons
- [ ] 1.1 Welcome and setup

## Things I found confusing
```

## Step 3: Check the tools

Run the course's setup check yourself (read-only: it starts and changes nothing) and report what
it found, in a sentence or two:

```bash
npm run check --prefix app
```

It checks Node, the Temporal CLI, whether the app's packages are installed, whether a Temporal
Service is already running, and whether the courier service's port is free. `INFO` lines are
expected at this point. (`--prefix app` runs it in `app/` without changing folders.) If it can't
run at all (no Node), fall back to `node --version` and `temporal --version`.

- Node must be 20.3 or newer (the pinned Temporal SDK, 1.27.0, requires it).
- If `temporal` is missing: on macOS, `brew install temporal`. On other systems, point them to
  https://docs.temporal.io/cli#install. Wait while they install it.
- A `WARN` about the courier port: help them free it or choose another port, as the message says.

STOP if anything shows `FAIL`; once they've fixed it, run the check again. Otherwise continue
straight to Step 4.

## Step 4: Install the app

DO: install dependencies in `app/` (in **You drive** mode, the learner runs it):

```bash
cd app && npm install
```

EXPECT: newer npm versions may print a warning that some packages "have install scripts not yet
covered by allowScripts," and may report audit "vulnerabilities" and suggest
`npm audit fix --force`. Tell them in advance: both are harmless here, and they shouldn't run the
audit fix, which can move the pinned packages to other major versions.

SAY: This is the finished Temporal 101 app, moved to SDK 1.27.0 (101 used 1.22.0; the code didn't
need to change). This course adds test tools too: Mocha (a test runner), sinon (fake functions),
and `@temporalio/testing`. Each gets explained when it's first used.

STOP

## Step 5: Start the processes

SAY: The app needs three long-running processes, each in its own terminal window or tab. List
them, then have them start each one:

1. **The dev server** (any folder): `temporal server start-dev`. If 101's dev server is still
   running, they can keep it; it's the same thing. If the port is already in use, that is
   probably why.
2. **The courier service** (in `app/`): `npm run courier`.
3. **A Worker** (in `app/`): `npm run worker`.

EXPECT: before the Worker starts, mention that it prints a few multi-line `[INFO]` blocks while it
starts (bundling the Workflow code, state changes, and a line about Nexus, a feature this course
doesn't use). That's normal; lesson 2.2 makes logs tidier.

ASK: "Find the line that says where the Worker is polling. What does it say?"

STOP

Check: `Worker polling task queue "parcel-pigeon" on localhost:7233 (Namespace "default"). Ctrl+C
to stop.` (A couple of `[INFO]` lines come after it; that's fine.)

## Step 6: One booking

ASK: "Before you run it: in 101's app, what does a booking do, step by step? If you didn't take
101 here, just guess from the name `bookDelivery`."

STOP

DO (learner): in a spare terminal, in `app/`:

```bash
npm run client -- Ada harbor
```

They should see `Started Workflow delivery-ada-...` and then
`Result: Ada, your parcel to harbor costs $8.00 and arrives in about 30 minutes.`, and a new file
in `app/receipts/`.

Compare with their prediction: get a quote from the courier service (an Activity), build a
confirmation, write a receipt file (a second Activity), return the confirmation.

If they took Temporal 101 here and it all worked, skip to the wrap-up. Otherwise do Step 7.

## Step 7: Catch-up (only for learners who didn't take Temporal 101 here)

Keep each part to one short turn, and check understanding after each.

7a. SAY: Name the pieces they just used, in Parcel Pigeon terms:
- **Temporal Service** (the dev server): stores a record of every booking and hands out work. It
  never runs their code.
- **Worker** (`npm run worker`): their process. It runs the Workflow and Activity code.
- **Task Queue** (`parcel-pigeon`): the named queue the client puts work on and the Worker polls.
- **Client** (`npm run client`): starts a booking and waits for the result.

ASK: "Which of those four runs the code that calls the courier service?"

STOP

(The Worker.)

7b. SAY: Open `app/src/workflows.ts` together. `bookDelivery` is a **Workflow**: the business
process as ordinary code. `getQuote` and `writeReceipt` are **Activities**, the steps that touch
the outside world (`app/src/activities.ts`). The Workflow calls them through `proxyActivities`,
which is where their timeout and **Retry Policy** are set: if the courier service is down,
Temporal retries `getQuote` with growing waits until it comes back.

ASK: "Why do you think the network call lives in an Activity and not directly in the Workflow?"

STOP

7c. SAY: Because of how Temporal recovers. Every step is recorded in the booking's **Event
History**. If the Worker crashes, another Worker **replays** the Workflow code from the start,
reading finished Activities' results from the history instead of calling them again. That only
works if the Workflow code makes the same decisions every time, so anything unpredictable (I/O,
network) goes in Activities. Part 3 of this course is all about this.

DO (learner): see the history of the booking they just ran:

```bash
temporal workflow show --workflow-id <the ID the client printed>
```

ASK: "Find the two `ActivityTaskCompleted` events. The plain output shows only event types: from
the order of the calls in `bookDelivery`, which Activity do you think each one was?"

STOP

Then have them confirm with `--detailed` (same command plus `--detailed`).

(The first is `getQuote`, the second `writeReceipt`. In `--detailed`, the completed events show
each result; the Activity's name is on the matching `ActivityTaskScheduled` event, 5 and 11.)
If they want more depth on any of this, Temporal 101 in `../101` covers it from scratch.

## Wrap-up

Update `PROGRESS.md` (check off 1.1 with today's date).

SAY (under 80 words): everything is running, and that's the starting point for the whole course.
Leave the dev server, courier, and Worker running. Next is lesson 1.2, a short look at a few
concepts from 101 with sharper edges: what "failed" really means. Tell them to say "start lesson 1.2".

STOP
