# Lesson 2.2: Parcel Pigeon on Cloud

**Covers (Introduction to Temporal Cloud):** The role of Temporal Cloud in practice, Workflows in
the Cloud UI; beyond the class course: connecting the app's client and Worker with an API key
**Time:** about 15 minutes
**Starts from:** `app/src/` as shipped; dev server, courier service, and local Worker running; the
Cloud terminal from 2.1 (or a new one with the three variables loaded again).
**Ends at:** `checkpoints/after-2-2/` (the finished app). Two bookings completed on Cloud; the
Cloud Worker stopped.

Needs Cloud access. Without it, do Steps 1 to 3 locally (the code changes and `npm run ping`
against the dev server) and say the rest waits.

## Learning goals

By the end the learner can:
- Say which files change to move the app to Cloud (none of the booking code).
- Check where a terminal points, and whether it's let in, before running anything there.
- Diagnose a booking nobody picks up, with `temporal task-queue describe`.
- Show where each part of a Cloud booking ran and what Cloud recorded.

---

## Step 0: State check (instructor)

Compare `app/src/` with the shipped app (no changes expected). Follow `AGENTS.md` rules 17 to 19.
Ask whether their Cloud terminal still has its variables; if it's a new terminal, have them load
the three again as in lesson 2.1 (`export` twice, then the `read -s` line).

## Step 1: What has to change?

ASK: "To run Parcel Pigeon's bookings on Cloud, which files in `app/src/` do you think need to
change?"

STOP

SAY: Open `app/src/config.ts` together. It already reads `TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`,
and `TEMPORAL_API_KEY`, and `client.ts` and `worker.ts` pass the key and set
`tls: Boolean(TEMPORAL_API_KEY)` (TLS on exactly when there's a key). So: nothing in
`workflows.ts` or `activities.ts` changes, ever; the connection settings were already
configurable. Quote any part of their answer that said booking code changes, and explain:
Workflow code never knows which Service it runs against.

ASK: "The app sets `tls: Boolean(TEMPORAL_API_KEY)`. Predict: what happens if a key is left set
in a terminal that points at the local dev server?"

STOP

(TLS turns on, and the dev server doesn't speak TLS, so the connection fails with an error
instead of working. Fix: `unset TEMPORAL_API_KEY` in that terminal. `npm run ping`, added
shortly, names this case in its hint. Don't run it now.)
Confirm in a line, then SAY: this lesson adds
three small things for working in a *shared* Namespace: a personal prefix, a connection check, and
a Worker that says who it is. End the message there with "Ready for the first one?" and start
Step 2's first beat in the next turn.

STOP

## Step 2: A personal prefix

Three turns: the idea and a prediction before any code, then `config.ts`, then the other two files.

2a. SAY: The house rule (`company-context/PARCEL_PIGEON.md`): on the shared Namespace, test
bookings start with `course-test-` and their initials. The prefix does two jobs. In front of the
Workflow ID, it lets lists and clean-up find only their bookings. In front of the Task Queue name,
it keeps their bookings to their own Worker: any Worker polling plain `parcel-pigeon` there would
pick up anyone's booking, and write its receipt on its own machine.

ASK: "Say the prefix is `course-test-ada-`. What Workflow ID and which Task Queue should order 2201
get? And with no prefix set, in a local terminal?"

STOP

(`course-test-ada-delivery-order-2201` on `course-test-ada-parcel-pigeon`; locally,
`delivery-order-2201` on `parcel-pigeon`, unchanged, so the local Worker keeps working.)

2b. DO (learner; in **I drive**, you make it): `config.ts`. Below the comment at the top, add
`import { TASK_QUEUE } from './shared';`. At the end:

```typescript
// Added in front of every booking's Workflow ID and the Task Queue (lesson 2.2), e.g. course-test-ada-. Empty by default.
export const WORKFLOW_ID_PREFIX = process.env.WORKFLOW_ID_PREFIX ?? '';
// The Task Queue this terminal's client books on and its Worker polls: parcel-pigeon locally,
// course-test-ada-parcel-pigeon with a prefix, so only your own Worker picks up your bookings.
export const BOOKING_TASK_QUEUE = `${WORKFLOW_ID_PREFIX}${TASK_QUEUE}`;
```

ASK: "Tell me when it's saved." (Then read the file.)

STOP

2c. DO (learner; in **I drive**, you make them): the two files that use it.

- `client.ts`: add `BOOKING_TASK_QUEUE` and `WORKFLOW_ID_PREFIX` to the import from `./config`,
  delete the line `import { TASK_QUEUE } from './shared';`, change `taskQueue: TASK_QUEUE,` to
  `taskQueue: BOOKING_TASK_QUEUE,`, and replace the line
  `` workflowId: `delivery-order-${orderNumber}`, `` with:

```typescript
    workflowId: `${WORKFLOW_ID_PREFIX}delivery-order-${orderNumber}`,
```

- `worker.ts`: the same import change (`BOOKING_TASK_QUEUE` from `./config`, no `./shared`
  import), and `taskQueue: BOOKING_TASK_QUEUE,`.

Then `npm run typecheck` (in `app/`).

ASK: "What did the typecheck print?" (Read both files.)

STOP

DO (learner), in the Cloud terminal only: `export WORKFLOW_ID_PREFIX=course-test-<initials>-`
with their initials, lower case. Record the prefix in `PROGRESS.md`.

## Step 3: Where does this terminal point?

SAY: Before running anything on Cloud, it helps to ask the terminal where it points and whether
it's let in. The `ping` script in `package.json` has been waiting for a file. Say plainly that this
one finished file is copied in, in both modes, because it's for reading, not typing. In **You
drive**, the learner runs the copy (from this course folder):
`cp checkpoints/after-2-2/ping.ts app/src/`. In **I drive**, you run it and say you did.

Then show them, quoted from `app/src/ping.ts` (read the file), the four lines that matter: the
`Connection.connect({...})` call (same settings as the client), the `getSystemInfo` line (which
server answered), the `describeNamespace` line (the Namespace's retention, which proves the key
may use it), and the `Auth:` line, which prints whether a key is set, never the key.

ASK: "Run `npm run ping` (in `app/`) in a local terminal first, then in the Cloud terminal. What
differs between the two?"

STOP

Locally: `Address: localhost:7233`, `Namespace: default`, `Auth: none (TLS off)`,
`Server: 1.32.2` (their dev server's version may differ), `Retention: 1 day ...`, and
`OK: this terminal can reach that Namespace.` In the Cloud terminal: their endpoint and Namespace
ID, `Auth: API key (TLS on)`, `Server: cloud`, their retention in days, and the same OK line.

(If it fails, it prints the error and one `Hint:` line. A missing key, or the bare Namespace ID
pasted as the address, takes about 10 seconds to fail; the other mistakes fail in a second or two.
An endpoint without `:7233` still works here, because the SDK assumes that port, but the
`temporal` CLI fails with it, so always include the port.)

## Step 4: A booking nobody picks up (REQUIRED)

Check order 2201 is free on Cloud first: have them run
`temporal workflow list --query "WorkflowId = '<prefix>delivery-order-2201'"` in the Cloud terminal.

ASK: "Only your local Worker is running. Predict: if you book order 2201 from the Cloud terminal,
what happens?"

STOP

DO (learner), in the Cloud terminal, in `app/`: `npm run client -- Ada harbor 2201`

It prints `Started Workflow course-test-<initials>-delivery-order-2201` and waits.

SAY: The booking is on Cloud; the local Worker polls the dev server. Now a second Cloud terminal:
a new window, in `app/`, with the three variables loaded as in lesson 2.1 and the same
`export WORKFLOW_ID_PREFIX=...` line (the Worker uses the prefix for its Task Queue). In it:

```bash
temporal task-queue describe --task-queue "${WORKFLOW_ID_PREFIX}parcel-pigeon"
```

ASK: "What does it show under the backlog and under Pollers?"

STOP

(No rows under `Pollers:`: work is waiting and nobody is polling for it on Cloud. That's the
real signal. The `workflow` row's `ApproximateBacklogCount` is at least 1; it's approximate, and
bookings terminated earlier before any Worker polled, for example from a repeat of lesson 2.3, can
add to it until a Worker polls. If a poller does appear, a Worker with their prefix is already
running somewhere: find it and stop it first.)

ASK: "You'll start `npm run worker` in that second Cloud terminal. What will the waiting client
do once it starts, and how soon?"

STOP

DO (learner): in that second Cloud terminal, `npm run worker`. Its polling line now shows
`"course-test-<initials>-parcel-pigeon"`, their endpoint, and `(Namespace "<their namespace ID>")`.
(Answer note: the Worker picks the booking up at once, and about 30 seconds later, after the
follow-up Timer, the waiting client prints the result.)

ASK: "What did the client print in the end, and how long after the Worker started?"

STOP

## Step 5: Which Worker was it?

SAY: Each Worker reports an **identity** to the Service, recorded on the events it handles. By
default it's `<process ID>@<hostname>`. One line in `worker.ts` will print it at startup.

DO (learner; in **I drive**, you make it): in `worker.ts`, just after the `);` that closes the
`console.log(` call printing `Worker polling task queue ...` (that call spans three lines; the new
lines go after all three, not inside it), add:

```typescript
    // How this Worker appears in Event Histories (lesson 2.2), and whether it uses an API key.
    console.log(`Worker identity: ${worker.options.identity} (auth: ${TEMPORAL_API_KEY ? 'API key, TLS on' : 'none, TLS off'})`);
```

Then `npm run typecheck`, and restart both Workers (local and Cloud: Ctrl+C, `npm run worker`).

EXPECT: a Cloud Worker can take several seconds (about 10 in testing) to exit after Ctrl+C, while
the local one stops at once. Tell them before they press it: wait for the shell prompt to come
back before running `npm run worker` again, so two Workers don't overlap. If they ask why it's
slower, don't invent a mechanism: say the docs don't spell it out here, and it's harmless.

ASK: "What identity line does each Worker print?"

STOP

(Local: `Worker identity: <pid>@<host> (auth: none, TLS off)`. Cloud: `... (auth: API key, TLS on)`.)

## Step 6: Where did it run?

ASK: "For booking 2201: on which machine was the courier service called, where is the receipt
file, and where is the record of the booking kept?"

STOP

DO (learner): `ls receipts` in `app/` (the file `course-test-<initials>-delivery-order-2201.txt` is
on their laptop), then in the Cloud terminal:

```bash
temporal workflow show --workflow-id <prefix>delivery-order-2201 --detailed
```

Event 1 has `identity: parcel-pigeon-website` (the client) and `input[0].customer: Ada`; the
Worker's events carry `identity: <pid>@<host>`: their own machine's hostname, the same one the
Cloud Worker's identity line shows now. (The process ID differs: the Worker that ran 2201 was the
one they restarted in the previous step.) The result with the
confirmation is at the end. So: code and files on their machine; the record, including Ada's name,
on Cloud (callback to lesson 1.2's "what Cloud stores" only if `PROGRESS.md` or this conversation
shows they did it).

Web UI: in the Cloud UI, open the Namespace's Workflows list and find the booking; its events are
the same. NO BROWSER: the command above.

## Step 7: A Worker stops mid-booking

Check order 2202 is free, as in Step 4.

ASK: "You'll book 2202, then stop the Cloud Worker right after the receipt is written, during the
30-second wait, and leave it stopped for a minute. Predict: what happens to the booking, and what
happens when you start the Worker again?"

STOP

DO (learner): in the Cloud terminal, `npm run client -- Ada harbor 2202`. As soon as the Cloud
Worker logs `Receipt written; waiting before the follow-up`, press Ctrl+C in its terminal: they
have under 30 seconds, and the earlier the better, since the Worker takes a few seconds to exit.
Wait for its prompt, then a minute more, then, in that (now free) terminal:

```bash
temporal workflow list --query "WorkflowId = '<prefix>delivery-order-2202'"
```

It shows Running. (`temporal workflow describe` doesn't print a status while a Workflow runs,
which is why this uses `list`.) Then `npm run worker` there again.

The booking finishes within a few seconds of the Worker starting, and the client, waiting all
along, prints the result.

Fallback: if the client printed the result before the Worker had exited (the Timer fired first),
the booking simply finished. Say so, check 2203 is free (as in Step 4), and repeat with 2203,
pressing Ctrl+C sooner.

EXPECT: if they look at the history, there's a `WorkflowTaskTimedOut` event after `TimerFired`:
the task was first offered to the stopped Worker, then went back to the normal queue. That's
normal after a Worker stops.

ASK: "Where was the Timer kept while no Worker was running?"

STOP

(On Cloud. Same durability as on the dev server, because it's the same Service, run by someone
else.)

## Step 8: Stop the Cloud Worker (REQUIRED)

DO (learner), in the same message as this step's question: stop the Cloud Worker (Ctrl+C, and wait
for the prompt); leave the local one running. Lesson 2.3 starts without a Cloud Worker.

ASK: "Once it has stopped: your local Worker kept running the whole time. What decides whether
`npm run worker` talks to the dev server or to Cloud?"

STOP

Record `Cloud Worker: stopped` in `PROGRESS.md`. (Only the environment of the terminal it starts
in.) Confirm or correct, and give the takeaway, ending with the rule 15 line only.

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-2/`. Update `PROGRESS.md` (check off 2.2 with today's
date). Don't mention this in the wrap-up message.

SAY (under 80 words): the same app ran on Cloud with three variables changed; their Worker ran the
code and wrote the files, while Cloud kept the record and the Timer. Keep the Cloud terminal open.
Next, lesson 2.3: finding bookings on a busy Namespace, and cleaning up after yourself. Tell them
to say "start lesson 2.3".

STOP
