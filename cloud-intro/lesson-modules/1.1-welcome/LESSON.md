# Lesson 1.1: Welcome and Setup

**Covers (Introduction to Temporal Cloud):** About this course, the exercise environment, what
the Cloud lessons need
**Time:** about 20 minutes, plus about 10 for the catch-up if they didn't take Temporal 102 here
**Starts from:** a fresh clone (`app/src/` as shipped: Temporal 102's finished app).
**Ends with:** dev server, courier service, and local Worker running; one local booking completed;
`PROGRESS.md` created with their Cloud access recorded.

## Learning goals

By the end the learner can:
- Say what this course adds: running the same app on Temporal Cloud, and what that changes.
- Run the starting app locally: dev server, courier service, Worker, and a booking.
- Say what they need from their Cloud account for lessons 2.1 to 2.3.
- (Newcomers) Name the parts of the app and the 102 ideas later lessons lean on.

---

## Step 1: Welcome

SAY (one sentence): welcome them; Parcel Pigeon moves from a Temporal Service the team runs
itself to Temporal Cloud, and this course is about what that move changes. The map below shows
the plan, so don't describe the lessons in prose; keep this whole first message short.

SAY (required, one sentence, don't drop it): this course is unofficial (not made or endorsed by
Temporal), covers the same ground as Temporal's free "Introduction to Temporal Cloud" course plus
connecting real code, and takes about three hours in 7 lessons.

Show this map exactly as written (7 lessons in three parts), in a code block; required, don't
summarize or skip it:

```
Part 1  Setup and ideas    1.1 Welcome   1.2 What Cloud runs, and Namespaces
Part 2  Hands on Cloud     2.1 API keys and the CLI   2.2 Parcel Pigeon on Cloud   2.3 Finding bookings
Part 3  The account        3.1 People and access   3.2 Metrics, audit logs, and usage
```

ASK, in one message: "Three quick questions. Did you take Temporal 102, here in `../102` or on
learn.temporal.io? How comfortable are you with TypeScript: new to it, comfortable, or daily use?
And do you have a Temporal Cloud Namespace you can practise in: yes, not yet, or not sure?"

STOP

If they answer "not yet" or "not sure" about Cloud, add to your next message, briefly:
- They need their own Temporal Cloud account and a Namespace in it; this course can't create
  either. How to get one: https://docs.temporal.io/cloud/get-started. Sign-up terms and pricing
  are on Temporal's site; don't describe or recommend them.
- Everything in Part 1, the code changes and local `npm run ping` in 2.2, the local Search
  Attributes part of 2.3, and all of Part 3 work without it. The Cloud steps of 2.1 to 2.3 wait
  until they have access.

## Step 2: Pick a mode

Use their answers to set your pace.

SAY: Explain the two modes from `AGENTS.md` in two short lines each:
- **You drive** (recommended): they type the code and run the commands; you guide and review.
- **I drive**: you make the edits and run local commands; they predict what each will do.

One line more: in both modes, anything that talks to their Cloud account runs in *their* terminal,
because only they hold the key. They can switch modes any time.

ASK: "Which mode would you like?"

STOP

Create `PROGRESS.md` in this course folder (`cloud-intro/`):

```markdown
# My Progress

Mode: <You drive | I drive>
TypeScript comfort: <their answer>
Took Temporal 102: <yes, here | yes, elsewhere | no>  (only "yes, here" means they saw 102's exercises)
Cloud access: <yes | partial: ... | not yet>
Namespace ID: (lesson 1.2)
Endpoint: (lesson 1.2)
Retention: (lesson 1.2 or 2.1)
Workflow ID prefix: (lesson 2.2)
Cloud Worker: not started
(Never write the API key here.)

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

It checks Node, the Temporal CLI, the app's packages, the Temporal Service this terminal points
at, the courier service's port, any Temporal Cloud settings in this terminal, and the `temporal`
CLI's config file. It never prints a key's value. In a fresh terminal, expect `INFO No Temporal
Cloud settings in this terminal` and either `INFO No Temporal CLI config file` or a line saying one
was found with its profile names. Those are normal. (`--prefix app` runs it in `app/` without
changing folders.) If it can't run at all (no Node), fall back to `node --version` and
`temporal --version`.

- Node must be 20.3 or newer (the pinned Temporal SDK, 1.27.0, requires it).
- If `temporal` is missing: on macOS, `brew install temporal`. On other systems, point them to
  https://docs.temporal.io/cli#install. Wait while they install it.
- A `WARN` about the courier port: help them free it or choose another port, as the message says.
- A `WARN` that the active CLI profile points away from localhost, or that the terminal has Cloud
  settings already: their `temporal` commands would go to Cloud. Ask them to use a fresh terminal
  for local work for now; lesson 2.1 explains why. Follow `AGENTS.md` rule 19 yourself.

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

(If they ask about the `ping` script in `package.json`: lesson 2.2 adds the file it runs. Until
then it fails with `Cannot find module`.)

## Step 5: Start the processes

SAY: Three long-running processes, each in its own terminal window or tab, none with Cloud
settings in it. List them, then have them start each one:

1. **The dev server** (any folder): `temporal server start-dev`. If 102's dev server is still
   running, they can keep it. If the port is already in use, that is probably why.
2. **The courier service** (in `app/`): `npm run courier`.
3. **The local Worker** (in `app/`): `npm run worker`.

EXPECT: before the Worker starts, mention that it prints a block of bundling output (lines about
`workflow-bundle`, modules, and `webpack ... compiled successfully`) and a line about Nexus, a
feature this course doesn't use. That's normal.

ASK: "Find the line that says where the Worker is polling. What does it say?"

STOP

Check: `Worker polling task queue "parcel-pigeon" on localhost:7233 (Namespace "default"). Ctrl+C
to stop.` Point out the two things in it this course is about: an address and a Namespace.

## Step 6: One local booking

First, rule 16: check yourself that order 1101 is free with
`temporal workflow list --query "WorkflowId = 'delivery-order-1101'"` (no rows means free). A
long-running dev server from 102 might have it; then use 1102 and say so.

ASK: "Before you run it: what does a booking do, step by step, and about how long will the client
wait for the result? If you didn't take 102 here, guess from `app/src/workflows.ts`."

STOP

DO (learner): in a spare terminal (no Cloud settings), in `app/`:

```bash
npm run client -- Ada harbor 1101
```

They should see `Started Workflow delivery-order-1101`, then about 30 seconds later
`Result: Ada, your parcel to harbor costs $8.00 and arrives in about 30 minutes.` and
`Receipt: receipts/delivery-order-1101.txt`. A follow-up file appears in `app/outbox/`.

Compare with their prediction in two or three sentences: get a quote from the courier service (an
Activity), write a receipt (an Activity), wait 30 seconds on a durable Timer, send the follow-up
(an Activity), return.

ASK: "Which of those steps ran on your laptop, and which machine kept track of the 30-second wait?"

STOP

(All the steps ran in their Worker, on their laptop; the dev server kept the Timer. Don't go
further: lesson 1.2 is about exactly this split once the Service is Cloud.)

Answer in two or three sentences and nothing else: don't start the checklist in this message. If
they have Cloud access, end with "Next, a quick look at what your Cloud account needs. Reply when
you're ready." If they said "not yet": when they took 102 here, end with rule 15's line (the
wrap-up comes next); otherwise end with "Next, a short catch-up on the pieces you just used.
Reply when you're ready."

STOP

## Step 7: What the Cloud lessons need (REQUIRED if they have Cloud access)

Skip this step if they said "not yet"; record `Cloud access: not yet` and go to Step 8.

SAY: one short checklist message, one line per item, nothing to create yet. They check each item
in their Cloud UI, or with whoever runs their account:

1. The Namespace uses API keys (not only certificates).
2. They may start and terminate Workflows in it (Write permission).
3. They can get an API key (make one, or be given one).
4. A few bookings' worth of their account's usage is fine.

Detail, only for an item they're unsure about (one item per reply):
- Item 1: each Namespace authenticates with API keys or with client certificates (mTLS), chosen
  when it's created. Lessons 2.1 to 2.3 use API keys; with a certificate-only Namespace they can
  follow those lessons by reading, or ask an admin for an API-key Namespace.
- Item 2: the Namespace permission is called Write (Namespace Admin also works).
- Item 3: they create one in the Cloud UI, or an admin gives them one; admins can switch off key
  creation for users.
- Item 4: each booking counts as a few billable Actions and a little storage under their plan; the
  course starts five or six bookings there. No prices here; the docs have them.

ASK: "Which of the four can you tick off now, and which do you need to find out?"

STOP

Record `Cloud access: yes` if all four, `partial: <which is missing>` otherwise. A missing item
only blocks 2.1 to 2.3; say so and move on.

## Step 8: Catch-up (only for learners who didn't take Temporal 102 here)

If `PROGRESS.md` says they took Temporal 102 here, skip to the wrap-up. Otherwise keep each part to
one short turn, and check understanding after each.

8a. SAY: The pieces they just used, in Parcel Pigeon terms:
- **Temporal Service** (the dev server): keeps a record of every booking, keeps Timers, and hands
  out work. It never runs their code.
- **Worker** (`npm run worker`): their process. It runs the Workflow and Activity code.
- **Task Queue** (`parcel-pigeon`): where the client's work waits for a Worker to pick it up.
- **Client** (`npm run client`): starts a booking and waits for the result.

ASK: "Which of the four calls the courier service?"

STOP

(The Worker, inside the `getQuote` Activity.)

8b. SAY: Every step is recorded in the booking's **Event History**. If a Worker stops, another
Worker re-runs the Workflow code against that history (**replay**) and carries on, without redoing
finished Activities.

DO (learner): `temporal workflow show --workflow-id delivery-order-1101`

ASK: "Find `TimerStarted` and `TimerFired`. What happened between them, and who was waiting?"

STOP

(Nothing ran; the Service kept the Timer. The Worker was free the whole time.)

8c. SAY: The Workflow ID is `delivery-order-<order number>`, started with the reuse policy
`REJECT_DUPLICATE`: once used, that ID can't be booked again while the Service still keeps the old
booking. On the dev server that's a day; on Cloud, the Namespace's retention period (lesson 1.2).

ASK: "What do you expect if you run `npm run client -- Ada harbor 1101` again now?"

STOP

(It's refused at once with `WorkflowExecutionAlreadyStartedError: Workflow execution already
started` and a stack trace. Running it is optional.)

## Wrap-up

Update `PROGRESS.md` (check off 1.1 with today's date). Don't mention this in the wrap-up message.

SAY (under 80 words): the app runs locally, end to end, and they know what their Cloud account
needs. Leave the dev server, courier, and local Worker running. Next, lesson 1.2: what exactly
Temporal Cloud would take over, what it would store, and what a Namespace is. Tell them to say
"start lesson 1.2".

STOP
