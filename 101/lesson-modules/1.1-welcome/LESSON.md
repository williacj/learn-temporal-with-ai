# Lesson 1.1: Welcome and Setup

**Covers (Temporal 101):** About this course, environment setup
**Time:** about 15 minutes
**Starts from:** a fresh clone. **Ends with:** dev server running, dependencies installed, `PROGRESS.md` created.

## Learning goals

By the end the learner can:
- Say what this course will have them build, and how the course works.
- Start a local Temporal Service with `temporal server start-dev` and open its Web UI.
- Install the app's dependencies.

---

## Step 1: Welcome

SAY: Welcome them. This course teaches Temporal by having them build one small app, step by step,
right here in their AI coding tool. You'll explain one idea at a time and wait for them; they can ask
anything at any point, including "wait, why?" Mention it's unofficial and covers the same ground
as Temporal's free Temporal 101 course.

Show this map as written, in a code block:

```
Part 1  Foundations        1.1 Setup        1.2 What Temporal is
Part 2  Workflows          2.1 First Workflow   2.2 Running it   2.3 Event History   2.4 Changing it
Part 3  Activities         3.1 Activities   3.2 Failure and retries   3.3 The whole picture   3.4 Wrap-up
```

ASK: "Before we start: what made you curious about Temporal? And how comfortable are you with
TypeScript: new to it, comfortable, or daily use?"

STOP

## Step 2: Pick a mode

Use their answer to set your pace (newer to TypeScript: explain syntax as it comes up).

SAY: Explain the two modes from `AGENTS.md` in two short lines each:
- **You drive** (recommended): they type the code and run the commands; you guide and review.
  Typing it is how it sticks.
- **I drive**: you make the edits; they predict what each change will do before you run it.

They can switch any time.

ASK: "Which mode would you like?"

STOP

Create `PROGRESS.md` in the repo root:

```markdown
# My Progress

Mode: <You drive | I drive>
TypeScript comfort: <their answer>
Why Temporal: <their answer, short>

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

- Node must be 20.3 or newer (the pinned Temporal SDK requires it).
- If `temporal` is missing: on macOS, `brew install temporal`. On other systems, point them to
  https://docs.temporal.io/cli#install. Wait while they install it.
- A `WARN` about the courier port: help them free it or choose another port, as the message says.

STOP if anything shows `FAIL`; once they've fixed it, run the check again. Otherwise continue
straight to Step 4.

## Step 4: Start the Temporal Service

SAY: Temporal has a server side, the **Temporal Service**, that keeps track of every Workflow.
In production it's a cluster or Temporal Cloud. For learning, the CLI includes a full single-process
version. Don't explain more than that yet; lesson 1.2 covers the architecture.

DO (learner): open a **new terminal window or tab**, `cd` into this course folder, and run:

```bash
temporal server start-dev
```

Explain: this terminal now belongs to the dev server. Leave it running for the whole session.
It keeps data in memory, so stopping it erases past runs; that's fine for learning.

ASK: "What does it print? You should see a line mentioning the Web UI address."

STOP

Check: they should see `http://localhost:8233` for the Web UI and `localhost:7233` for the
server itself. If port 7233 is already in use, a dev server is probably already running; that
works too.

EXPECT: tell them first: with no Workflows yet, the next command prints nothing at all, and
silence means success.

DO (learner): in a spare terminal (in Claude Code they can also type it here with `!` in front), run `temporal workflow list` to
confirm the CLI can reach the server. No output and no error means it worked.

## Step 5: Open the Web UI

DO (learner): open http://localhost:8233 in a browser.

SAY: This is the Temporal Web UI. Right now the Workflows list is empty. By the end of Part 2 it
will show every Workflow they've run, and they'll be able to open any one to see exactly what
happened, step by step.

ASK: "Do you see the Workflows page, with no Workflows yet?"

NO BROWSER: skip this step; say the CLI shows the same information and they'll use it throughout.

STOP

## Step 6: Install the app

DO: install dependencies in `app/` (in **You drive** mode, the learner runs it; it's a good time
to point out the folder):

```bash
cd app && npm install
```

EXPECT: newer npm versions may print a warning that some packages "have install scripts not yet
covered by allowScripts." Tell them in advance that it's harmless for this course.

SAY: The four Temporal packages are already listed in `app/package.json`, pinned to version 1.22.0,
so `npm install` fetches them. In a new project of their own, this is how they'd add the
TypeScript SDK:

```bash
npm install @temporalio/client @temporalio/worker @temporalio/workflow @temporalio/activity
```

One package per role: `client` starts Workflows, `worker` runs them, `workflow` is imported by
Workflow code, `activity` by Activity code.

While it installs, briefly show the starting files (no need to read them yet, and don't define
the terms; later lessons do):

```
app/
  courier-service/server.mjs   a pretend pricing API, used from lesson 3.1
  src/
    shared.ts                  names the app shares
    config.ts                  where the Temporal Service is
    workflows.ts               empty: you write your first Workflow here in 2.1
    worker.ts                  has two TODOs for 2.1
```

Mention the cheat sheet: `CHEATSHEET.md` has every term and command in the course on one page.

## Wrap-up

Confirm `npm install` finished without errors.

Update `PROGRESS.md` (check off 1.1 with today's date).

SAY (under 80 words): setup is done; next is the "why" lesson, no code, about 15 minutes. Tell
them to say "start lesson 1.2" when ready and to leave the dev server running.

STOP
