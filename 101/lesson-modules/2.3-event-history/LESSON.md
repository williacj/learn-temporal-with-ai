# Lesson 2.3: Seeing What Happened

**Covers (Temporal 101):** Viewing Workflow history with the CLI, Viewing Workflow history from
the Web UI, Hands-on exercise 2
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-2-2/`, dev server and Worker running. **No code changes.**

## Learning goals

By the end the learner can:
- Find any Workflow Execution, its status, input, and result, in the CLI and the Web UI.
- Read an Event History and say what each event means.
- Explain why the Event History is what makes durable execution possible.

---

## Step 0: State check (instructor)

Run `temporal workflow list`. If the dev server restarted and the list is empty, have the learner
run `npm run client -- Ada` once so there's something to look at.

## Step 1: The Event History in the CLI

SAY: Every Workflow Execution has an **Event History**: an append-only log the Temporal Service
writes as things happen. If `PROGRESS.md` or this conversation shows the "notebook and
dispatcher" image from lesson 1.2, call back to it ("this is the notebook"); otherwise just
introduce the idea fresh.

DO (learner): pick a Workflow ID from `temporal workflow list` and run:

```bash
temporal workflow show --workflow-id <ID>
```

ASK: "How many events do you see, and which names can you guess the meaning of?"

STOP

For `greetCustomer` they should see five events. Walk through them using this table:

| # | Event | What it means |
|---|---|---|
| 1 | `WorkflowExecutionStarted` | The client asked for a run. Holds the input (`"Ada"`) and Task Queue. |
| 2 | `WorkflowTaskScheduled` | The Service put a task on the Task Queue: "run some Workflow code." |
| 3 | `WorkflowTaskStarted` | A Worker picked it up. |
| 4 | `WorkflowTaskCompleted` | The Worker ran the code and reported what it decided: "I'm done." |
| 5 | `WorkflowExecutionCompleted` | The result (`"Hello, Ada!"`) is recorded. |

SAY: The pattern in 2 to 4 (scheduled, started, completed) is a **Workflow Task**: one turn of the
Worker running Workflow code until it either finishes or has to wait for something. Simple
Workflows have one. When they add Activities, they'll see more turns.

Add the `--detailed` flag to see each event's details, including the input and result:

```bash
temporal workflow show --workflow-id <ID> --detailed
```

They should find `input[0]: Ada` on the first event and `result[0]: Hello, Ada!` on the last.

EXPECT: `--detailed` also prints internal fields (`sdkMetadata`, build IDs, task IDs). Tell them to
skip those; they're for Temporal's own bookkeeping.
(Optional, if they're curious: `--output json` shows the raw form Temporal stores, where payloads
are base64-encoded JSON.)

## Step 2: Describe

DO (learner):

```bash
temporal workflow describe --workflow-id <ID>
```

EXPECT: `describe` prints a long `SearchAttributes map[BuildIds:...]` line. Tell them to ignore it.

SAY: `show` is the full history; `describe` is the summary: IDs, Task Queue, start and close
time, and history length. For a finished Execution it ends with a Results block (status and
result). For a running one it shows what's still pending instead. When something is stuck,
`describe` is the first thing to run: in lesson 3.2 it will show a pending Activity, how many
times it's been tried, and its last error.

## Step 3: The Web UI

DO (learner): open http://localhost:8233.

ASK: "What's on the Workflows page now that wasn't there in lesson 1.1?"

STOP

Then guide them, one thing at a time:
1. Click one `greetCustomer` Execution.
2. The top shows status, Workflow ID, Run ID, Task Queue, start and end times.
3. **Input and Results** shows `"Ada"` and `"Hello, Ada!"`, decoded.
4. The **Event History** section lists the same five events as the CLI. It offers more than one
   way to view them; ask them to try the views and say which they like. Click an event to expand
   its details.
5. Point out the **Namespace** selector. A Namespace is an isolated group of Workflows inside one
   Temporal Service, commonly used to separate environments (dev, staging, production) or teams.
   Workflow IDs only have to be unique within a Namespace. The dev server starts with one,
   `default`, which is what their Worker and client use.

NO BROWSER: do this step with the CLI instead. `temporal workflow list` is the Workflows page;
`temporal workflow describe --workflow-id <ID>` gives the top-of-page summary and the result; the
`show --detailed` output from Step 1 is Input and Results plus the Event History. Then explain the
Namespace idea from item 5 in words (the CLI uses `default` unless told otherwise).

## Step 4: Exercise 2: find it yourself

SAY first: the client adds a timestamp to every ID it makes (`greet-<name>-<timestamp>`), so they
won't know the exact ID in advance.

DO (learner): run `npm run client -- <a name nobody would guess>`, then find that run in the Web UI
using the search or filter on the Workflows page, and read its result there without the CLI.

NO BROWSER: find it with a query instead. Give them the pattern before they try, because the query
language isn't SQL (`LIKE` won't work):

```bash
temporal workflow list --query "WorkflowId STARTS_WITH 'greet-<their name in lowercase>'"
```

Then `temporal workflow describe --workflow-id <the ID it found>` to read the result.

ASK: "What did you search by, and what was the result?"

STOP

## Step 5: Why this matters

ASK: "Thinking back to lesson 1.2: if a Worker crashed halfway through a Workflow, how could another
Worker figure out where to pick up?"

STOP

Answer: from the Event History. Everything that's happened, and every result, is recorded there.
A new Worker re-runs the Workflow code and uses the history to skip what's already done. That's
replay; they'll see it in 3.2 and walk through it in detail in 3.3.

## Common confusions

- "Is this a log of my `console.log` lines?" No. Application logs go to the Worker's terminal.
  The Event History records Temporal-level facts: what was started, scheduled, completed, and the
  data passed in and out.
- "Does the history grow forever?" Per Execution, yes, until it closes; very long-running
  Workflows use a technique called Continue-As-New to start fresh. That's beyond this course.

## Wrap-up

Update `PROGRESS.md`. In under 80 words: next lesson they change the Workflow's code and roll it
out; say "start lesson 2.4".

STOP
