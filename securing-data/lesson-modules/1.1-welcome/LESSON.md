# Lesson 1.1: Welcome and Setup

**Covers (Securing Application Data):** About this course, development environment, the starting
app
**Time:** about 20 minutes, plus about 10 for the catch-up if they didn't take Temporal 102 here
**Starts from:** a fresh clone (`app/src/` as shipped). **Ends with:** dev server, courier
service, and Worker running; booking 1101 completed; `PROGRESS.md` created.

## Learning goals

By the end the learner can:
- Say what this course is about and how it works.
- Run the starting app: dev server, courier service, Worker, and a booking.
- (Newcomers) Name the parts of the app and the 102 ideas this course leans on.

---

## Step 1: Welcome

(This lesson has no Step 0 state check and runs no `temporal` command before Step 3: the setup check
in Step 3 does that job. Open straight with the welcome.)

SAY (two or three sentences): Welcome them. Parcel Pigeon's first big business customer, a law
firm, has asked a pointed question: who can read our clients' names and delivery instructions?
This course answers it by changing what the app sends to Temporal, not what the app does. One
sentence must say the course is unofficial and covers the same ground as Temporal's free "Securing
Application Data" course; don't leave it out.

Show this map word for word, lesson names unshortened (eleven lessons in four parts), in a code
block:

```
Part 1  Foundations           1.1 Setup   1.2 What the Temporal Service sees
Part 2  Converting, encoding  2.1 A custom payload converter   2.2 Encrypting payloads
                              2.3 Compression and size limits
Part 3  Reading it back       3.1 A Codec Server   3.2 The Web UI, CORS, and access
                              3.3 Errors leak too   3.4 What stays plain
Part 4  Running it            4.1 Rotating keys   4.2 Wrap-up
```

ASK: "Two quick questions. Did you take Temporal 102, here in `../102` or on learn.temporal.io?
And how comfortable are you with TypeScript: new to it, comfortable, or daily use?"

STOP

## Step 2: Pick a mode

Use their answers to set your pace.

SAY: Explain the two modes from `AGENTS.md` in two short lines each:
- **You drive** (recommended): they type the code and run the commands; you guide and review.
- **I drive**: you make the edits; they predict what each change will do before you run it.

They can switch any time. Either way, key commands (`npm run keygen`) are always theirs to run,
and you never look inside a key file.

ASK: "Which mode would you like?"

STOP

Create `PROGRESS.md` in this course folder (`securing-data/`):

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
it found in one line (more only if something is `WARN` or `FAIL`):

```bash
npm run check --prefix app
```

It checks Node, the Temporal CLI, whether the app's packages are installed, whether a Temporal
Service is already running, whether the courier service's port (4545) and the Codec Server's port
(4546, used from lesson 3.1) are free, and whether encryption keys exist yet. `INFO` lines are
expected at this point, including `No encryption keys yet`. (`--prefix app` runs it in `app/`
without changing folders.) If it can't run at all (no Node), fall back to `node --version` and
`temporal --version`.

- Node must be 20.3 or newer (the pinned Temporal SDK, 1.27.0, requires it).
- If `temporal` is missing: on macOS, `brew install temporal`. On other systems, point them to
  https://docs.temporal.io/cli#install. Wait while they install it.
- A `WARN` about port 4545 or 4546: another program is using it. If they took another course in
  this repository, its helper service may still be running (other courses' helper services, such
  as error-handling's payment service and interacting's dispatch board, also use 4546); ask them
  to stop it with Ctrl+C in its terminal. Otherwise help them pick another port as the message
  says.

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

SAY (only after they report the install finished, as its own turn): This is Temporal 102's
finished app, with four small additions they'll meet one at a time:
- `src/data-converter.ts`: the app's **data converter**, empty for now (SDK defaults) but already
  used by the client, the Worker, the status tool, the tests, and the build. Lesson 2.1 fills it in.
- `src/crypto.ts`: encryption helpers, read together in lesson 2.2.
- key loading at the top of `src/config.ts`, for the keys lesson 2.2 creates.
- `npm run payloads -- <ID>`: a tool that prints what the Temporal Service actually stores for a
  booking. Lesson 1.2 uses it first.

STOP

## Step 5: Start the processes

SAY: The app needs three long-running processes for now, each in its own terminal window or tab.
List them, then have them start each one:

1. **The dev server** (any folder): `temporal server start-dev`. If 102's dev server is still
   running, they can keep it; it's the same thing. Tell them: don't restart it during the course,
   since later lessons look at bookings made earlier, and the dev server forgets them on restart.
2. **The courier service** (in `app/`): `npm run courier`.
3. **A Worker** (in `app/`): `npm run worker`.

EXPECT (one short sentence after the list): the Worker prints webpack output, including two lines
ending in `(ignored)` about custom converters; those are placeholders for things this course adds
later.

ASK: "Find the line that says where the Worker is polling. What does it say?"

STOP

Check: `Worker polling task queue "parcel-pigeon" on localhost:7233 (Namespace "default"). Ctrl+C
to stop.`

## Step 6: One booking with a secret in it

SAY: This booking carries the kind of thing Lantern & Vale worries about: a gate code in the
delivery instructions.

ASK: "Predict two things before you run it: what will the client print at the end, and roughly how
long will it take to come back? If you didn't take 102 here, guess from `app/src/workflows.ts`."

STOP

DO (learner): in a spare terminal, in `app/`:

```bash
npm run client -- Ada harbor 1101 "gate code 4417, ring twice"
```

They see `Started Workflow delivery-order-1101` at once, then about 30 seconds later
`Result: Ada, your parcel to harbor costs $8.00 and arrives in about 30 minutes.` and
`Receipt: receipts/delivery-order-1101.txt`. (In testing, the client returned after 31 seconds.)
The receipt file has the line `Instructions: gate code 4417, ring twice`.

Compare with their prediction: the client waits for the whole Workflow, including the 30-second
Timer before the follow-up message, so it takes about half a minute. Booking 1101 is REQUIRED:
lesson 1.2 looks inside it.

If `PROGRESS.md` says "Took Temporal 102: yes, here" and it all worked, skip to the wrap-up.
Otherwise do Step 7.

## Step 7: Catch-up (only for learners who didn't take Temporal 102 here)

Keep each part to one short turn, and check understanding after each. Point to `../102` for depth
on any of it (lessons 3.2 and 4.2 there cover determinism and replay tests).

7a. SAY: The parts, in Parcel Pigeon terms: the **Temporal Service** (the dev server) stores a
record of every booking and hands out work but never runs their code; the **Worker** runs the
Workflow (`bookDelivery` in `workflows.ts`) and the Activities (`activities.ts`: the quote, the
receipt, the follow-up); the **client** (`npm run client`) starts a booking on the `parcel-pigeon`
**Task Queue**. The Workflow ID is `delivery-order-<order number>`, started with
`REJECT_DUPLICATE`, so each order number can be used only once.

ASK: "Which of those parts do you think ends up holding a copy of the gate code you just typed?"

STOP

(Accept any answer with a reason; don't settle it. Lesson 1.2 opens with exactly this question.)

7b. SAY: Every step of a booking is recorded in its **Event History**, stored by the Temporal
Service: the input, each Activity's input and result, the final result. If a Worker crashes,
another one **replays** the Workflow code against that history to rebuild its state. So Workflow
code must be deterministic, and it runs in a **sandbox** with no network or file access. A plain
bug in Workflow code (say, calling a method that doesn't exist) fails the **Workflow Task**, not
the booking: the booking stays Running and the task is retried, so a fixed Worker can rescue it.
Lesson 2.1 hits exactly that.

ASK: "Why would a bug in Workflow code leave the booking Running instead of marking it Failed?"

STOP

(So a fix can be deployed and the booking can continue; a deliberate `ApplicationFailure` is what
fails a Workflow.)

7c. DO (learner): `npm run status -- delivery-order-1101`. They see `Status: COMPLETED` and the
result line. SAY: that tool looks up any booking later, from a separate process. It, the client,
the Worker and the tests are all separate processes, which matters a lot in this course: each one
turns values into payloads and back on its own.

## Wrap-up

Update `PROGRESS.md` (check off 1.1 with today's date).

SAY (under 80 words): everything is running, and booking 1101 holds a gate code. Leave the dev
server, courier, and Worker running. Next is lesson 1.2: find out exactly where that gate code
went and who can read it. Tell them to say "start lesson 1.2".

STOP
