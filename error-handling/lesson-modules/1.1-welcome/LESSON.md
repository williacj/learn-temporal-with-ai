# Lesson 1.1: Welcome and Setup

**Covers (Crafting an Error Handling Strategy):** About this course, development environment, the
starting app
**Time:** about 15 minutes, plus about 10 for the catch-up if they didn't take Temporal 102 here
**Starts from:** a fresh clone (`app/src/` as shipped). **Ends with:** dev server, courier
service, payment service, and Worker running; one booking completed; `PROGRESS.md` created.

## Learning goals

By the end the learner can:
- Say what this course is about and how it works.
- Run the starting app: dev server, two helper services, Worker, and a booking.
- (Newcomers) Name the parts of the app and the 102 features it relies on.

---

## Step 1: Welcome

SAY (two or three sentences): Welcome them. Parcel Pigeon's booking app works when everything
goes right; this course is about everything else, such as a declined card or a Worker that crashes
halfway through finding a courier. They'll make each failure happen on purpose, decide what
*should* happen, and make the app do it. Mention it's unofficial and covers the same ground as
Temporal's free "Crafting an Error Handling Strategy" course.

Show this map as written (eleven lessons in four parts), in a code block:

```
Part 1  Concepts               1.1 Setup   1.2 What can go wrong
Part 2  Throwing and handling  2.1 Errors from Activities   2.2 Handling errors in the Workflow
Part 3  Retries and timeouts   3.1 Retry Policies   3.2 Timeouts   3.3 Charged twice: idempotency
                               3.4 Heartbeats
Part 4  Recovering             4.1 Undoing work: the Saga pattern   4.2 Canceling a booking
                               4.3 Wrap-up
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

Create `PROGRESS.md` in this course folder (`error-handling/`):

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
it found, in a sentence or two:

```bash
npm run check --prefix app
```

It checks Node, the Temporal CLI, whether the app's packages are installed, whether a Temporal
Service is already running, and whether the courier service's port (4545) and the payment
service's port (4546) are free. `INFO` lines are expected at this point. (`--prefix app` runs it
in `app/` without changing folders.) If it can't run at all (no Node), fall back to
`node --version` and `temporal --version`.

- Node must be 20.3 or newer (the pinned Temporal SDK, 1.27.0, requires it).
- If `temporal` is missing: on macOS, `brew install temporal`. On other systems, point them to
  https://docs.temporal.io/cli#install. Wait while they install it.
- A `WARN` about a port: another program is using it. Help them stop it, or choose another port
  as the message says (for the payment service: `PAYMENT_PORT` where they run it, `PAYMENT_URL`
  where they run the Worker and the tests). If they took 102 here and its courier service is still
  running, that's fine: the check calls it "the course's courier service", but it's 102's copy,
  which can't dispatch couriers. Ask them to stop it (Ctrl+C) before Step 5.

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

Send the DO and the EXPECT as one short turn, then wait.

STOP

SAY (only after they report the install finished, as its own turn): This is Temporal 102's finished app, with a few additions so this course can start on the
interesting part: a `card` field on bookings (a reference such as `card-1111`, never a real
number, because inputs are stored in the Event History), types for a charge, and a **payment
service** that plays the outside card processor. It can be told to misbehave; lesson 1.2 shows how.

STOP

## Step 5: Start the processes

SAY: The app needs four long-running processes, each in its own terminal window or tab. List
them, then have them start each one:

1. **The dev server** (any folder): `temporal server start-dev`. If 102's dev server is still
   running, they can keep it; it's the same thing.
2. **The courier service** (in `app/`): `npm run courier`.
3. **The payment service** (in `app/`): `npm run payments`.
4. **A Worker** (in `app/`): `npm run worker`.

EXPECT: before the Worker starts, mention that it prints a few `[INFO]` lines and webpack output
while it bundles the Workflow code. That's normal.

ASK: "Find the line that says where the Worker is polling. What does it say?"

STOP

Check: `Worker polling task queue "parcel-pigeon" on localhost:7233 (Namespace "default", process
ID <a number>). Ctrl+C to stop.` SAY: the process ID is new in this course; lesson 3.4 uses it to
crash this exact process on purpose.

## Step 6: One booking

ASK: "Before you run it: what does a booking do today, step by step? If you didn't take 102 here,
just guess from the name `bookDelivery` and a peek at `app/src/workflows.ts`."

STOP

DO (learner): in a spare terminal, in `app/`:

```bash
npm run client -- Ada harbor 1101
```

They see `Started Workflow delivery-order-1101` at once, then about 30 seconds later
`Result: Ada, your parcel to harbor costs $8.00 and arrives in about 30 minutes.` and
`Receipt: receipts/delivery-order-1101.txt`. The Worker logs `Booking started`, `Quote received`,
`Receipt written; waiting before the follow-up`, and 30 seconds later `Follow-up sent` and
`Booking complete`.

Compare with their prediction: quote, receipt, a 30-second durable wait (a Timer), a follow-up
message, then the result. Point out what's missing: nobody paid. Lesson 2.1 adds the charge.

If `PROGRESS.md` says "Took Temporal 102: yes, here" and it all worked, skip to the wrap-up.
Otherwise do Step 7.

## Step 7: Catch-up (only for learners who didn't take Temporal 102 here)

Keep each part to one short turn, and check understanding after each. Point to `../102` for depth
on any of it.

7a. SAY: The parts, in Parcel Pigeon terms: the **Temporal Service** (the dev server) records
every booking and hands out work but never runs their code; the **Worker** runs the Workflow
(`bookDelivery` in `workflows.ts`) and the Activities (`activities.ts`, the steps that touch the
outside world); the **client** (`npm run client`) starts a booking on the `parcel-pigeon` **Task
Queue**. The Workflow ID is `delivery-order-<order number>`, started with `REJECT_DUPLICATE`, so
an order number can be used only once, ever (rule worth knowing: this course gives each lesson its
own numbers).

ASK: "What do you think happens if you run that same command with 1101 again?"

STOP

(It's refused: that Workflow ID was already used. Don't run it; it would just print an error.)

7b. SAY: Three things from 102 this course leans on:
- `proxyActivities` in `workflows.ts` is where the Activities' timeout and **Retry Policy** live
  (1 second first wait, doubling, at most 10 seconds). Part 3 of this course is about exactly this.
- The Worker's log is one line per entry, with the Workflow ID in brackets.
- `npm run status -- delivery-order-1101` looks a booking up later.

DO (learner): `npm run status -- delivery-order-1101`. They see `Status: COMPLETED` and the result
line.

7c. SAY: A Workflow Execution ends in one of these **close statuses**: Completed (returned),
Failed (threw an error meant to end it), Canceled (asked to stop, and did), Terminated (forcibly
stopped; no code runs), Timed Out (hit a time limit set when it started), or Continued As New
(not used here). Running means not closed yet. Cancel and terminate come back in lesson 4.2.

ASK: "Which of those statuses do you think a booking with a declined card *should* end in?"

STOP

(Failed is the usual answer, and lesson 2.2 makes it so. Accept any answer with a reason; there's
nothing to correct yet. If they pick another status, say in one sentence that lesson 2.2 settles
it, without explaining why now.)

## Wrap-up

Update `PROGRESS.md` (check off 1.1 with today's date).

SAY (under 80 words): everything is running, and that's the starting point for the whole course.
Leave the four processes running. Next is lesson 1.2: before writing any error handling, a way to
sort failures into kinds, using the payment service itself. Tell them to say "start lesson 1.2".

STOP
