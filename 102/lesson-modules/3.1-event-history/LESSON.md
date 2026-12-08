# Lesson 3.1: Event History in Depth

**Covers (Temporal 102):** How Workflow code maps to Commands, how Commands map to Events,
Workflow Task states, sticky execution, Event History limits, interpreting Event History
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-2-3/`; dev server, courier service, and at least one Worker running.
**Ends at:** the same code (nothing changes in this lesson).

## Learning goals

By the end the learner can:
- Walk through a booking's Event History and say which line of Workflow code produced each group
  of Events.
- Explain the Workflow Task cycle (Scheduled, Started, Completed) and what a Worker sends back.
- Say what sticky execution is and find it in a history.
- Name the Event History limits and why they matter for long Workflows.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-3/`. Check `delivery-order-2002` exists
(`temporal workflow list`); if the dev server was restarted, have the learner run
`npm run client -- Grace midtown 3001` and use that ID instead below.

## Step 1: Commands, not calls

SAY: "The Worker sends Commands" has come up before (in 1.1's catch-up, or in 101 if
`PROGRESS.md` says they took it here). Make that precise. When the Workflow code reaches
`await getQuote(...)`, it doesn't call the courier service. It produces a **Command**, "schedule
the Activity `getQuote` with this input," and stops at the `await`. When the code can go no
further, the Worker sends all pending Commands to the Temporal Service in one go, and the Service
records each as an Event and acts on it.

ASK: "`bookDelivery` has four `await`s: `getQuote`, `writeReceipt`, `sleep`, `sendFollowUp`. What
Command do you think each produces?"

STOP

(Schedule Activity, schedule Activity, start Timer, schedule Activity. And returning from the
function produces a fifth: complete the Workflow Execution.)

## Step 2: Read a full history

DO (learner):

```bash
temporal workflow show --workflow-id delivery-order-2002
```

A completed booking has 28 Events. Group them with the learner:

| Events | What happened | Code |
|---|---|---|
| 1 | `WorkflowExecutionStarted` (input recorded) | the client's `start` |
| 2-4 | Workflow Task Scheduled, Started, Completed | code runs to `await getQuote` |
| 5-7 | `ActivityTaskScheduled`, `Started`, `Completed` | `getQuote` runs |
| 8-10 | Workflow Task | code continues to `await writeReceipt` |
| 11-13 | Activity Task | `writeReceipt` runs |
| 14-16 | Workflow Task | code continues to `await sleep` |
| 17-18 | `TimerStarted`, `TimerFired` | the 30-second wait |
| 19-21 | Workflow Task | code continues to `await sendFollowUp` |
| 22-24 | Activity Task | `sendFollowUp` runs |
| 25-27 | Workflow Task | code returns |
| 28 | `WorkflowExecutionCompleted` (result recorded) | `return` |

ASK: "Events 5 and 17 aren't part of any Workflow Task in the table. Which earlier Event caused
each one to be written?"

STOP

SAY: The Workflow Task Completed just before (4 and 16). The Worker sent its Commands along with
that completion, and the Service recorded each one as the next Event. In `--detailed`, event 5's
`workflowTaskCompletedEventId` points back to 4.
Each Workflow Task is one step of the cycle: the Service schedules a Workflow Task, a Worker picks
it up (Started), runs the code until it blocks, and replies with Commands (Completed).

## Step 3: What Events record

DO (learner): show the details of one Activity:

```bash
temporal workflow show --workflow-id delivery-order-2002 --detailed
```

NO BROWSER: the CLI output is all they need. With a browser: open the Workflow in the Web UI
at http://localhost:8233 and click events 6 and 7; the details are the same.

ASK: "In event 6, what are `attempt` and `identity`? And what did event 7 record?"

STOP

(`attempt: 1`; `identity` is the Worker's `<process ID>@<hostname>`; event 7 has the Activity's
`result`.)

SAY: One surprise: while an Activity is failing and retrying, the history gets no Event per
attempt. It ends at `ActivityTaskScheduled` until the Activity succeeds or gives up; only then
are `ActivityTaskStarted` (with the final attempt number) and the outcome written. Watch attempts
live with `temporal workflow describe`; lesson 4.3 does.

STOP

## Step 4: Sticky execution

ASK: "In lesson 2.3, a different Worker finished `delivery-order-2002` by replaying it from the
start. If replay always started from event 1, a long Workflow would get slower every step. How
might Temporal avoid replaying every time?"

STOP

SAY: Workers cache recently run Workflows. After a Worker completes a Workflow Task, the Service
sends that Workflow's next task to a **sticky queue** only that Worker polls, so it continues from
memory without replaying. If the Worker doesn't start it in time (`stickyQueueScheduleToStartTimeout`,
10 seconds by default in the TypeScript SDK), the task goes back to the normal Task Queue, where
any Worker can take it and replay. In 2.3 there was no wait: the stopped Worker wasn't polling, and
in testing the other Worker took the task within a second.

DO (learner): in the `--detailed` output, find the `taskQueue.kind` on each `WorkflowTaskScheduled`
event.

ASK: "Which is `TASK_QUEUE_KIND_NORMAL` and which `TASK_QUEUE_KIND_STICKY`?"

STOP

(Event 2 is always normal: no Worker has the Workflow yet. Later ones are usually sticky. In a
single-Worker run they all go to the same Worker either way; the difference is whether it replays.
In 2002, the event after `TimerFired` still names the stopped Worker's sticky queue: the Event
records where the task was first scheduled, and the Service redirected it without writing another
Event.)

## Step 5: Limits

SAY: An Event History can't grow forever. Temporal's documented limits (they can change; see
https://docs.temporal.io): warnings start at 10,240 Events or 10 MB, and past 51,200 Events or
50 MB the Workflow Execution is terminated. The payloads in one request, such as a result, are
limited to 2 MB in total. A booking uses 28 Events, so Parcel Pigeon is nowhere near.

ASK: "Which of Parcel Pigeon's inputs or results could get dangerously large if someone wasn't
careful?"

STOP

(Anything unbounded: for example, putting a whole PDF of the receipt in a result instead of its
path. Pass references, like the receipt path, rather than big data.)

STOP

SAY: a Workflow that loops, say checking something every minute for a year, does
reach the Event limit. The usual answer is **Continue-As-New**: end the run and start a fresh one
with a new history, carrying the state forward. It's beyond this course; the docs cover it.

STOP

## Wrap-up

Update `PROGRESS.md` (check off 3.1 with today's date).

SAY (under 80 words): each `await` in a Workflow becomes a Command, each Command becomes Events,
and Workflow Tasks are the cycle that moves the Workflow along; sticky queues spare a Worker from
replaying. Next, lesson 3.2: the rule that makes replay possible, determinism, tested by breaking
it. Say "start lesson 3.2".

STOP
