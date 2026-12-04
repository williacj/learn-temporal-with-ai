# Lesson 2.2: Running a Workflow

**Covers (Temporal 101):** Executing a Workflow from the command line, Hands-on exercise 1,
Executing a Workflow from application code
**Time:** about 20 minutes
**Starts from:** `checkpoints/after-2-1/`, Worker running.
**Ends at:** `checkpoints/after-2-2/` (adds `client.ts`).

## Learning goals

By the end the learner can:
- Start a Workflow from the `temporal` CLI and read its result.
- Explain what a Workflow ID is and why it matters.
- Start a Workflow from TypeScript code with the Temporal client.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-1/`. Confirm the Worker is running (ask the learner,
or check that `temporal task-queue describe --task-queue parcel-pigeon` lists a poller).

## Step 1: Start one from the CLI

SAY: The fastest way to run a Workflow is the CLI. Show the command and explain each flag:

```bash
temporal workflow start \
  --type greetCustomer \
  --task-queue parcel-pigeon \
  --workflow-id greet-ada \
  --input '"Ada"'
```

- `--type`: the **Workflow Type**, which is the Workflow Definition's name. In TypeScript that's
  the exported function name.
- `--task-queue`: must match the Worker's *exactly*. Task Queue names are case-sensitive and are
  created on first use, so a typo (`Parcel-Pigeon`) doesn't cause an error: the Workflow just sits
  on a queue no Worker is polling, and never runs.
- `--workflow-id`: a name *you* choose for this run. It's optional; leave it out and the Service
  generates one, but in real apps you'll want to choose it (see Step 2).
- `--input`: JSON. A string in JSON needs its own double quotes, hence `'"Ada"'`.

ASK: "Predict: will this command print the greeting?"

STOP

DO (learner): run it in a spare terminal, from any folder. (In Claude Code they can also run it here
with `!` in front, for example `! temporal workflow start ...`.)

SAY: It doesn't print the greeting. `start` only *starts* the Workflow and returns its Run ID. The
Workflow runs on the Worker; the client doesn't wait. To start and wait for the result, use
`execute` with the same flags.

DO (learner): run it again with `execute` and a new ID, `greet-ada-2`.

They should see `Status COMPLETED` and `Result "Hello, Ada!"`.

EXPECT: `execute` also prints a Progress table with `WorkflowTaskScheduled`, `WorkflowTaskStarted`,
`WorkflowTaskCompleted`. Define the term right away, in two sentences: a **Workflow Task** is one
turn of a Worker running the Workflow's code, until the code finishes or has to wait. The Service
schedules it, a Worker starts it, the Worker reports it completed. (Lesson 2.3 looks at these
events closely.)

ASK: "Does 'Workflow Task' make sense as 'one turn of the Worker running your code'?"

STOP

## Step 2: Workflow IDs

ASK: "What do you think happens if you run `execute` again with `--workflow-id greet-ada-2`, the
ID you just used?"

STOP

DO: let them try it.

It succeeds, and `temporal workflow list` now shows two runs with the ID `greet-ada-2`, each
with its own Run ID.

SAY: Compare with their guess. Keep it to one rule and one example:
- The rule: within a Namespace, a Workflow ID is unique among *open* (still running) Executions.
  Once a run has finished, its ID can be used again by default. That's what just happened.
- The example: use a business identifier like `delivery-order-1234`, and a double-clicked "Book"
  button can't start two deliveries for the same order while the first is in flight.

Instructor notes, only if the learner asks what a duplicate start does while the first is still
running: the TypeScript client throws `WorkflowExecutionAlreadyStartedError`; `temporal workflow
start` quietly returns the run that's already going (same Run ID, new input ignored) unless you add
`--fail-existing`. Either way nothing new runs. Reuse of *closed* IDs can be forbidden with
`--id-reuse-policy` (or the matching client option).

(If the learner's result differs, run `temporal workflow list` and explain what's there. Don't guess.)

## Step 3: Exercise 1: greet three customers

DO (learner): start `greetCustomer` for three names of their choice, with IDs they pick, using
`execute`. Then run:

```bash
temporal workflow list
```

ASK: "What do you see in the list?"

STOP

They should see each Workflow Execution, its ID, type, and status `Completed`.

## Step 4: Start one from code

SAY: Real applications start Workflows from code: a web request, a scheduled job, a button.
That's the **client** in the lesson 1.2 diagram.

DO: create `app/src/client.ts`. In **You drive** mode, show the file below and have them type it;
it's short enough to type and reading it closely is the point. In this message, explain only the
three lines that matter (listed after the file); save the rest for their questions:

```typescript
import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS } from './config';
import { TASK_QUEUE } from './shared';
import { greetCustomer } from './workflows';

async function run() {
  const [name = 'Ada'] = process.argv.slice(2);
  const connection = await Connection.connect({ address: TEMPORAL_ADDRESS });
  const client = new Client({ connection });

  const handle = await client.workflow.start(greetCustomer, {
    taskQueue: TASK_QUEUE,
    workflowId: `greet-${name.toLowerCase()}-${Date.now()}`,
    args: [name],
  });
  console.log(`Started Workflow ${handle.workflowId}`);
  console.log(`Result: ${await handle.result()}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

Explain now:
- `client.workflow.start(...)` asks the Service to start a Workflow, like the CLI's `start`.
- It returns a **handle**: a reference to that Execution.
- `await handle.result()` waits for it to finish, like the CLI's `execute`.

Save for questions or a later turn: passing the function itself (not a string) only gives type
checking on `args` (the client never *runs* `greetCustomer`; it uses its name and types); `args`
is an array, one entry per parameter; `Date.now()` in the ID keeps IDs unique while experimenting
(a real app would use a business ID). Mention the timestamp before 2.3, where they'll search by ID.

ASK: "Tell me when it's typed and I'll check it."

STOP

Read the file, run `npm run typecheck`, and fix anything together.

ASK: "Ready? Run `npm run client -- Grace` in `app/`. Before you do: which terminal will show the
greeting, and will the Worker terminal print anything?"

STOP

They should see `Started Workflow greet-grace-...` and `Result: Hello, Grace!`. The Worker terminal
usually prints nothing new: it ran the task quietly.

## Step 5: Who really ran it?

SAY: The Worker printed nothing, so how do they know it did the work? Test it.

ASK: "Stop the Worker (Ctrl+C in its terminal). Now predict: if you run `npm run client -- Linus`
with no Worker running, what happens?"

STOP

DO (learner): run it. The client prints `Started Workflow ...` and then waits. (You may confirm
with `temporal workflow describe`: the Workflow is open, with a Workflow Task scheduled and no one
to run it.)

ASK: "Now start the Worker again (`npm run worker`) and watch the client's terminal. What happens?"

STOP

The client prints `Result: Hello, Linus!` on its own, moments after the Worker comes back.

SAY: The client only asked the Service; the Workflow waited on the Task Queue until a Worker was
there to run it. That's the diagram from lesson 1.2, working.

## Common confusions

- "The client ran my Workflow." No: the client asked the Service; the Worker ran it (Step 5).
- `--input Ada` without JSON quotes fails to parse. JSON strings need double quotes.

## Wrap-up

Update `PROGRESS.md`. In under 80 words: next lesson shows exactly what happened inside each run;
say "start lesson 2.3"; leave the dev server and Worker running.

STOP
