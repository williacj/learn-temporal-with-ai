# Lesson 1.1: Welcome and Setup

**Covers (Worker Versioning):** About this course, development environment, the starting app
**Time:** about 15 minutes, plus about 10 for the catch-up if they didn't take Temporal 102 here
**Starts from:** a fresh clone (`app/src/` as shipped). **Ends with:** dev server, courier
service, and an unversioned Worker running; one booking completed; `PROGRESS.md` created.

## Learning goals

By the end the learner can:
- Say what problem this course solves and how it is taught.
- Run the starting app: dev server (with this course's settings), courier service, Worker, and a
  booking.
- (Newcomers) Name the parts of a Temporal app, and say which kind of code change breaks
  Workflows that are already running.

---

## Step 1: Welcome

SAY: Welcome them. Every team that runs Temporal in production meets the same question sooner or
later: how do you ship new Workflow code while old Workflows are still running on the old code?
This course answers it with Worker Versioning: two versions of a Worker running side by side, and
the Temporal Service deciding which Workflow goes to which. You'll explain one idea at a time and
wait for them. Mention it's unofficial and covers the same ground as Temporal's free "Worker
Versioning" course.

Show this map as written (6 lessons in three parts), in a code block:

```
Part 1  Foundations   1.1 Setup   1.2 Why Worker Versioning?
Part 2  Rolling out   2.1 Versioned Workers   2.2 Two versions at once   2.3 Test, ramp, and rescue
Part 3  Wrap-up       3.1 Choosing a strategy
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

Create `PROGRESS.md` in this course folder (`worker-versioning/`):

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
it found in one sentence:

```bash
npm run check --prefix app
```

It checks Node, the Temporal CLI (including that it has the `temporal worker deployment` commands
this course uses), whether the app's packages are installed, whether a Temporal Service is
already running, and the courier service's port. `INFO` lines are expected at this point. If it
can't run at all (no Node), fall back to `node --version` and `temporal --version`.

- Node must be 20.3 or newer (the pinned Temporal SDK, 1.27.0, requires it).
- If `temporal` is missing: on macOS, `brew install temporal`. On other systems, point them to
  https://docs.temporal.io/cli#install. Wait while they install it.
- `FAIL The Temporal CLI doesn't have the Worker Deployment commands this course uses`, or a
  `WARN` that the CLI is older than the tested one: they need a newer CLI (`brew upgrade
  temporal`, or the install guide). The course was tested with CLI 1.10.1.
- `OK Something is listening at localhost:7233`: probably a dev server left running from
  Temporal 102. Step 5 replaces it.
- `WARN An older courier service is running on port 4545`: 102's courier, which doesn't know the
  new `/zones` route. Step 5 replaces it too.

STOP if anything shows `FAIL`; once they've fixed it, run the check again. Otherwise continue
to Step 4 in the same message, keeping the check report to that one sentence. If the check says
the packages are already installed, skip Step 4: report the check, ask "Ready to start the
processes?", and STOP; give Step 5 in its own turn.

## Step 4: Install the app

DO: install dependencies in `app/` (in **You drive** mode, the learner runs it):

```bash
cd app && npm install
```

EXPECT: newer npm versions may print a warning that some packages "have install scripts not yet
covered by allowScripts," and may report audit "vulnerabilities" and suggest
`npm audit fix --force`. Tell them in advance: both are harmless here, and they shouldn't run the
audit fix, which can move the pinned packages to other major versions.

ASK: "Tell me when it has finished."

STOP

(The app is Temporal 102's finished app plus two small additions the learner never edits; lessons
2.1 and 2.3 introduce them when they're used. Don't describe them now.)

## Step 5: Start the processes

SAY: The app needs three long-running processes, each in its own terminal window or tab, all in
`app/`. If a dev server or courier from Temporal 102 is still running, stop it first (Ctrl+C in
its terminal): the ports are the same, and the dev server's data is in memory anyway.

1. **The dev server:** `npm run server`. Half a sentence on why: it is `temporal server
   start-dev` plus two settings that make lessons 2.2 and 2.3 faster. Don't explain the settings
   or quote the long first line it prints (the full command); if the learner asks, it's in
   `app/scripts/server.mjs`.

2. **The courier service:** `npm run courier`.
3. **A Worker:** `npm run worker`. For now it is unversioned, exactly as 102 left it.

EXPECT: before the Worker starts, mention that it prints a multi-line block while it bundles the
Workflow code, then a few one-line `INFO` lines (one about Nexus, a feature this course doesn't
use). That's normal.

ASK: "Find the line that says where the Worker is polling. What does it say?"

STOP

Check: `Worker polling task queue "parcel-pigeon" on localhost:7233 (Namespace "default"). Ctrl+C
to stop.` Lesson 2.1 adds a version to the end of that line.

## Step 6: One booking

ASK: "Before you run it: what does a booking do, step by step? If you didn't take 102 here, just
guess from the name `bookDelivery` and a look at `app/src/workflows.ts`."

STOP

DO (learner): in a spare terminal, in `app/`:

```bash
npm run client -- Ada harbor 1101
```

It takes about 30 seconds. They should see `Started Workflow delivery-order-1101`, then
`Result: Ada, your parcel to harbor costs $8.00 and arrives in about 30 minutes.` and
`Receipt: receipts/delivery-order-1101.txt`. The Worker logs each step on one line.

Compare with their prediction: get a quote from the courier service, apply a promo code if one
was given (not here), write a receipt, wait 30 seconds (a durable Timer), send a follow-up, and
return.

If they took Temporal 102 here and it all worked, go straight to the wrap-up in the next turn,
without an extra "any questions?" turn first. If they took it elsewhere,
offer Step 7 (they can skip it). If they didn't take it, do Step 7.

## Step 7: Catch-up (for learners who didn't take Temporal 102 here)

Keep each part to one short turn, and check understanding after each.

7a. SAY: Name the pieces they just used, in Parcel Pigeon terms:
- **Temporal Service** (the dev server): keeps a record of every booking and hands out work. It
  never runs their code.
- **Worker** (`npm run worker`): their process. It runs the Workflow and Activity code.
- **Task Queue** (`parcel-pigeon`): the named queue that bookings are put on and Workers poll.
- **Client** (`npm run client`): starts a booking and waits for the result.

ASK: "If two Workers were polling `parcel-pigeon`, which one would get the next booking?"

STOP

(Either one; any Worker polling the queue can take any task. Hold on to that: it is the problem
this course solves.)

7b. SAY: Open `app/src/workflows.ts` together. `bookDelivery` is a **Workflow**: the booking
process as ordinary code. `getQuote`, `writeReceipt` and `sendFollowUp` are **Activities**, the
steps that touch the outside world, retried automatically when they fail. `sleep(FOLLOW_UP_DELAY)`
is a **Timer**: the Temporal Service keeps the time, so the wait survives the Worker stopping.

ASK: "During those 30 seconds, where does the booking 'live': in the Worker, or somewhere else?"

STOP

(In the Temporal Service, as its Event History. The Worker could be stopped and another one would
pick the booking up when the Timer fires.)

7c. SAY: That pick-up works by **replay**: the Worker that gets the booking next runs
`bookDelivery` from the top, and for every step the history says already happened, it uses the
recorded result instead of doing it again. So the code must ask for the same steps in the same
order every time. If a deploy changes those steps for a booking that's in its wait, replay finds
the code disagreeing with the history: a **non-determinism error**. The booking stays Running and
stuck until compatible code comes back.

ASK: "Which of these changes to `bookDelivery` would break a booking that's in its wait: (a) a
new Activity call before `writeReceipt`, or (b) a different message in the follow-up text inside
`sendFollowUp`?"

STOP

((a). It changes the steps the booking already took, so replay disagrees with the history. (b)
changes only what an Activity does, not which steps the Workflow asks for. Lesson 1.2 starts from
exactly this.)

## Wrap-up

Update `PROGRESS.md` (check off 1.1 with today's date).

SAY (under 80 words): everything is running, and that's the starting point for the course. Leave
the dev server, courier, and Worker running. Next is lesson 1.2: why changing a Workflow's steps
is hard while bookings are in flight, and the ideas behind Worker Versioning. Tell them to say
"start lesson 1.2".

STOP
