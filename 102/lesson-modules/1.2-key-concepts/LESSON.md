# Lesson 1.2: Key Concepts, Revisited

**Covers (Temporal 102):** Review of Workflows, Activities, and Workers; the Temporal Service's
architecture; Workflow Execution states and how they close
**Time:** about 20 minutes
**Starts from:** `app/src/` as shipped; dev server, courier service, and Worker running.
**Ends at:** the same code (the experiment in this lesson is undone).

## Learning goals

By the end the learner can:
- Tell a Workflow Task failure (a bug: the Workflow keeps running) from a Workflow Execution
  failure (the Workflow is Failed), and say which error causes which.
- Name the four services inside a Temporal Service and what each does.
- List the ways a Workflow Execution can close.

---

## Step 0: State check (instructor)

Compare `app/src/` with the shipped start state (`greetCustomer` and `bookDelivery` in
`workflows.ts`, no `status.ts`). Check `temporal workflow list` works.

## Step 1: Two kinds of "failed"

SAY: A booking to an unknown zone such as `moon` ends with status **Failed**: `getQuote` throws a
non-retryable error (see `activities.ts`), and the Workflow lets it escape. (Only if `PROGRESS.md`
says they took 101 here: they did this in 101's lesson 3.2.) Today's question: what if the
*Workflow code itself* throws?

DO: add two deliberate failures to `greetCustomer` in `app/src/workflows.ts`. Add
`ApplicationFailure` to the existing import from `@temporalio/workflow`, then replace the whole
`greetCustomer` function with:

```typescript
export async function greetCustomer(name: string): Promise<string> {
  if (name === 'Bug') {
    throw new Error('Pretend bug');
  }
  if (name === 'Refused') {
    throw ApplicationFailure.create({ message: 'We do not greet this customer', type: 'Refused' });
  }
  return `Hello, ${name}! Thanks for flying with Parcel Pigeon.`;
}
```

DO (learner): `npm run typecheck`, then restart the Worker (Ctrl+C, `npm run worker`). The Worker
bundles Workflow code without type-checking it, so a typo in the import would only show up later.

ASK: "You'll start one greeting for 'Bug' (a plain `Error`) and one for 'Refused' (an
`ApplicationFailure`). Predict each one's status a few seconds later: Running, Completed, or
Failed?"

STOP

## Step 2: Run it

EXPECT: tell them first: the Worker will log a warning that says `Workflow failed` with
`Pretend bug`, and a colored line from the SDK's core about `Failing workflow task`. Despite the
wording, the Workflow is not Failed; that's what they're about to see.

DO (learner):

```bash
temporal workflow start --type greetCustomer --task-queue parcel-pigeon --workflow-id greet-bug --input '"Bug"'
temporal workflow start --type greetCustomer --task-queue parcel-pigeon --workflow-id greet-refused --input '"Refused"'
temporal workflow list
```

`greet-refused` is **Failed**. `greet-bug` is **Running**.

ASK: "Surprised by either? Now look inside the running one:
`temporal workflow show --workflow-id greet-bug`. What is the last event?"

STOP

The history ends in `WorkflowTaskFailed`.

## Step 3: Why they differ

SAY: Two different units of work are failing.
- A **Workflow Task** is the job "run this Workflow's code until it's waiting on something."
  An ordinary `Error` fails the *task*, and Temporal assumes it's a bug: it keeps the Workflow
  open and retries the task, so that a fixed deploy can rescue it.
- An `ApplicationFailure` (or an Activity failure the Workflow doesn't catch) fails the
  *Workflow Execution*. That's a deliberate business outcome, so it closes as **Failed**.

DO (learner, or you): `temporal workflow describe --workflow-id greet-bug`. If it shows a pending
Workflow Task, point out its attempt count. Between retries it may show none; the history's
`WorkflowTaskFailed` is the reliable sign.

ASK: "If this were a real booking with a bug in it, which behavior would you want, and why?"

STOP

(Staying open is usually the kinder one: no customer's booking is thrown away for a typo in the
code. Lesson 4.3 uses the same idea with an Activity bug.)

## Step 4: Fix it while it's stuck

DO: remove both `if` blocks and the `ApplicationFailure` import, so `greetCustomer` is back to the
one-line version. Then restart the Worker.

ASK: "Predict: what happens to `greet-bug` now, without starting anything new?"

STOP

DO (learner): `temporal workflow list` after a few seconds (it may take a little while). Let them
look and report; don't run it yourself or announce the status first. Give Step 5 in the next turn.

`greet-bug` is **Completed**: the fixed code ran on the next retry of the Workflow Task.
`greet-refused` stays Failed; a closed Workflow doesn't come back.

## Step 5: What's inside the Temporal Service

SAY: So far the Temporal Service has been one box. Inside, it's four services, each scaling on its own
(the dev server runs all four in one process):
- **Frontend**: the front door. Every client, Worker, and CLI talks only to it (port 7233 here).
- **History**: keeps each Workflow's state and Event History and decides what happens next.
- **Matching**: hosts the Task Queues and hands tasks to polling Workers.
- **Worker service**: runs Temporal's own internal background jobs. Not your Workers, despite the
  name.

The Service keeps its state in a database. In production each service runs as several
processes; clients reach the Frontend copies through a load balancer, and the internal services
find each other directly. With Temporal Cloud you see none of it.

ASK: "Which of the four did your `temporal workflow start` talk to?"

STOP

(Only the Frontend. Clients never reach the others or the database directly.)

## Step 6: How a Workflow Execution ends

SAY: A Workflow Execution is either **Running** (open) or closed. It closes in one of six ways:

| Status | How |
|---|---|
| Completed | The Workflow function returned |
| Failed | An `ApplicationFailure` or an uncaught Activity failure ended it |
| Canceled | Someone asked it to stop, and it did |
| Terminated | Someone forced it to stop |
| Timed Out | It ran past a Workflow timeout someone set |
| Continued As New | It finished this run and started a fresh one with a new history (an advanced technique for very long Workflows) |

Cancel versus terminate is asking someone to wrap up versus pulling the plug: cancel tells the
code and lets it react; terminate just stops it. They'll try both on a booking in lesson 2.3.

ASK: "Which status did `greet-bug` end with, even though it had a bug in it?"

STOP

(Completed.)

## Wrap-up

Check `app/src/workflows.ts` is back to the shipped version (no `if` blocks, no
`ApplicationFailure` import) and the Worker was restarted.

Update `PROGRESS.md` (check off 1.2 with today's date).

SAY (under 80 words): an ordinary error in Workflow code leaves the Workflow running and waiting
for a fix; an `ApplicationFailure` ends it as Failed. Next, lesson 2.1: the support team's first
two requests, delivery instructions and booking IDs they can find. Say "start lesson 2.1".

STOP
