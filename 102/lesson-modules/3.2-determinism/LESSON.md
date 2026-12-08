# Lesson 3.2: Determinism

**Covers (Temporal 102):** Why Temporal requires determinism, how replay uses it, common sources
of non-determinism, how the TypeScript SDK's sandbox helps, which changes are safe
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-2-3/`; dev server, courier service, and a Worker running.
**Ends at:** `checkpoints/after-2-3/` (every experiment is undone).

## Learning goals

By the end the learner can:
- Explain why Workflow code must be deterministic, in terms of replay and Commands.
- Name common sources of non-determinism and the safe alternative for each.
- Describe what the TypeScript Workflow sandbox does, and recognize its errors.
- Predict whether a code change is safe for Workflows already running.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-3/`. If two Workers are running from lesson 2.3, ask
the learner to stop one; this lesson restarts the Worker often.

## Step 1: The rule, precisely

SAY: Lesson 3.1 showed that a Workflow's code turns into Commands. During replay, the Worker re-runs
the code and checks each Command it produces against the Events already in the history: "the code
asked to schedule `getQuote`; the history says `getQuote` was scheduled here. Match." If the code
asks for something different from what the history recorded, the Worker can't continue: that's a
**non-determinism error**.

So the rule: given the same history, Workflow code must produce the same Commands in the same
order. It can do anything it likes in between, as long as the decisions come out the same.

ASK: "Which of these could make `bookDelivery` decide differently on replay: reading an
environment variable, checking the current time, picking a random courier, calling an API?"

STOP

(All four. Each can return something different the second time. In TypeScript the sandbox
blocks the first outright, as they'll see in Step 3; in other SDKs it's a quiet bug. Don't invent
other examples that read `process.env` in Workflow code: they can't run here.)

## Step 2: The sandbox

SAY: The TypeScript SDK runs Workflow code in a **sandbox**: an isolated JavaScript environment
inside the Worker. It helps in three ways:
- `Math.random()` is seeded per Workflow Execution, so replay gets the same numbers.
- `Date.now()` and `new Date()` return the time of the current Workflow Task, the same on replay,
  instead of the wall clock.
- Node's APIs aren't available: no `process`, no `fs`, no network.

Things that touch the world go in Activities, where their results are recorded. They'll test the
third point now.

ASK: "Predict: what happens if `greetCustomer` reads `process.env.USER` to sign the greeting?"

STOP

## Step 3: Experiment 1, Node APIs in a Workflow

DO: in `workflows.ts`, replace the whole `greetCustomer` function with:

```typescript
export async function greetCustomer(name: string): Promise<string> {
  return `Hello, ${name}! Greetings from ${process.env.USER}.`;
}
```

`npm run typecheck` passes: TypeScript doesn't know about the sandbox.

EXPECT: tell them first: the Worker will print a warning containing `process is not defined`,
including a line with color codes from the SDK's core.

DO (learner): restart the Worker, then:

```bash
temporal workflow start --type greetCustomer --task-queue parcel-pigeon --workflow-id greet-env --input '"Ada"'
temporal workflow list
```

`greet-env` is **Running**, and its history ends in `WorkflowTaskFailed`
(`temporal workflow show --workflow-id greet-env`). A `ReferenceError` is an ordinary error, so
this is the Workflow Task failure from lesson 1.2: Temporal waits for a fix.

DO (learner): terminate it, since the fix would be to remove the line anyway:
`temporal workflow terminate --workflow-id greet-env --reason "Workflow code used process.env"`.
Then put `greetCustomer` back to the one-line version.
No need to restart the Worker yet: Step 4 changes `workflows.ts` again and restarts it before
anything runs `greetCustomer`.

## Step 4: Experiment 2, a Node module

ASK: "Now suppose someone imports `fs` at the top of `workflows.ts` to write a log file. Predict:
when does that fail, and how?"

STOP

DO: add this line at the top of `workflows.ts`:

```typescript
import { appendFileSync } from 'fs';
```

and make `greetCustomer` use it, as its first line:

```typescript
  appendFileSync('greetings.log', `${name}\n`);
```

(The import has to be used: TypeScript silently drops an import nothing uses, and then the Worker
starts normally. That was observed in testing.)

DO (learner): `npm run typecheck` (it passes: TypeScript is fine with `fs`; the Worker's bundler
is what objects), then restart the Worker.

EXPECT: the Worker exits right away with an error and a long stack trace.

The Worker refuses to start. Have them find the key sentence: `Your Workflow code (or a library
used by your Workflow code) is importing the following disallowed modules`, followed by `'fs'`.
The Worker bundles the Workflow code when it starts and checks it then, so this one is caught
before any Workflow runs.

DO: remove the import and the `appendFileSync` line, and restart the Worker.
Confirm it prints `Worker polling ...` again.

## Step 5: Safe alternatives

SAY: For each need, the safe way:

| Need | In Workflow code |
|---|---|
| Call an API, read a file, read config | An Activity (its result is recorded) |
| The current time | `Date.now()` is safe in the sandbox (it's the Workflow Task's time) |
| A random number | `Math.random()` is safe in the sandbox |
| A unique ID | `uuid4()` from `@temporalio/workflow` |
| Wait | `sleep()` (a Timer). The sandbox also turns `setTimeout` into a Timer, but `sleep` reads better and can be awaited |
| Logging | `log` from `@temporalio/workflow` |

ASK: "Parcel Pigeon wants the follow-up delay to come from a config file so marketing can change
it. Where should the reading happen?"

STOP

(In an Activity called by the Workflow, or by the client, passed in as part of the input. Either
way the value lands in the history.)

## Step 6: Which code changes are safe? (REQUIRED)

SAY: Determinism also matters across deploys. Running Workflows will be replayed by whatever code
the Worker has *now*. A change is safe for them if it produces the same Commands, in the same
order, for the part of the history that already happened.

ASK: "A booking is mid-wait in its 30-second Timer. Which of these changes, deployed now, would
break it on replay: (a) adding a log line, (b) changing `FOLLOW_UP_DELAY` to 20 seconds,
(c) moving `writeReceipt` after the `sleep`?"

STOP

SAY: (a) is safe: logging isn't a Command. (b) is safe in the TypeScript SDK: the Timer already
started keeps its original duration (in testing, a booking caught mid-wait still waited the full
30 seconds), and new bookings use 20. (c) breaks it: replay would ask for a Timer where the history
has `writeReceipt` scheduled. Lesson 3.3 deploys exactly that change, on purpose.

## Wrap-up

Confirm `workflows.ts` matches `checkpoints/after-2-3/` (no `process.env`, no `fs` import) and the
Worker is running.

Update `PROGRESS.md` (check off 3.2 with today's date).

SAY (under 80 words): Workflow code must make the same decisions on replay; the sandbox makes time
and randomness safe and keeps Node APIs out; and a deploy is safe for running Workflows only if
it doesn't change the Commands they already made. Next, lesson 3.3: deploying a change that isn't.
Say "start lesson 3.3".

STOP
