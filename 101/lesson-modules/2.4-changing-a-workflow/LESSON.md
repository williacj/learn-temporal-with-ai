# Lesson 2.4: Changing a Workflow

**Covers (Temporal 101):** Making changes to a Workflow, Restarting the Worker process
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-2-2/`, dev server and Worker running.
**Ends at:** `checkpoints/after-2-4/`.

## Learning goals

By the end the learner can:
- Deploy a change to Workflow code by restarting the Worker.
- Explain why a code change doesn't affect Workflows that already finished.
- Say, in one sentence, why changing code under a *running* Workflow needs care.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-2/`.

## Step 1: Make a change

SAY: Parcel Pigeon's marketing team wants a friendlier greeting.

DO (learner): in `app/src/workflows.ts`, change the return value to:

```typescript
return `Hello, ${name}! Thanks for flying with Parcel Pigeon.`;
```

Don't restart anything yet.

ASK: "Predict: if you run `npm run client -- Ada` right now, which greeting do you get?"

STOP

DO (learner): run it.

They get the **old** greeting, `Hello, Ada!`.

SAY: The running Worker loaded the Workflow code when it started. Saving the file doesn't change
the process that's already running. (Nothing in Temporal watches your files.)

## Step 2: Restart the Worker

DO (learner): in the Worker terminal, Ctrl+C, then `npm run worker` again. Then run the client again.

They get the new greeting.

SAY: That's deployment in Temporal, at its simplest: ship the new code, restart the Workers. In
production that's a rolling restart; nothing special is needed on the Temporal Service side.

## Step 3: What about the old runs?

ASK: "Now that the Worker runs the new code, predict: if you look at the earlier run, the one that
returned the old greeting, which greeting will its result show?"

STOP

DO (learner): open that earlier Workflow in the Web UI or with `temporal workflow show --workflow-id <ID>`.

ASK: "What does it show, and why didn't the new code change it?"

STOP

Answer: it was already complete. Its result is recorded in its Event History. Code changes only
affect Workflow code that runs from now on.

## Step 4: The catch (one-sentence version)

SAY: Here's the one thing to know for later. If a Workflow is *still running* when you deploy (say
it's waiting a week for a customer to reply), the new Worker will replay its history using the
*new* code. If the new code would make different decisions than the old code made (calls a
different Activity, or calls them in a different order), the history no longer matches, and the
Worker reports a non-determinism error instead of guessing.

Changes like this one (a different return string, with no new steps) are safe. Adding or reordering
steps in long-running Workflows needs Temporal's **versioning** tools, which Temporal teaches in
its free "Versioning Workflows" course at https://learn.temporal.io, not this course.

ASK: "Which of these would be risky to deploy while bookings are mid-flight: (a) fixing a typo in
the confirmation text, (b) adding a new 'send SMS' step before the receipt?"

STOP

Answer: (b). (a) changes no decisions.

## Wrap-up

Update `PROGRESS.md`. Part 2 is done. They can now write, run, inspect, and change a Workflow.

SAY (under 80 words): Part 3 adds Activities, which talk to the outside world, and what happens
when the outside world fails. Say "start lesson 3.1"; keep the dev server and Worker running.

STOP
