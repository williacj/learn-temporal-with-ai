# Cheat Sheet

The vocabulary and commands from Temporal 102 on one page. Read it any time, or ask your AI tutor
to explain any line. The basics from Temporal 101 (Workflow, Activity, Worker, Task Queue, Event
History, replay, Retry Policy) are summarized at the end.

## Words

| Term | Meaning |
|---|---|
| **Workflow Task** | A unit of work that tells a Worker "advance this Workflow": run (or replay) its code until it is blocked waiting on something, then report back. Not the same thing as an Activity Task. |
| **Activity Task** | A unit of work that tells a Worker "run this Activity once." Each retry is a new attempt of the same Activity. |
| **Command** | What a Worker sends back when it finishes a Workflow Task: "schedule this Activity," "start a Timer," "complete the Workflow." The Temporal Service turns each Command into Events. |
| **Workflow Task failure** | The Workflow code threw an ordinary error, or broke determinism. Temporal treats this as a bug to be fixed: the Workflow stays **Running** and the task is retried, so a fix can rescue it. |
| **Workflow Execution failure** | The Workflow code threw an `ApplicationFailure` (or let one from an Activity escape). The Workflow closes with status **Failed**. |
| **`ApplicationFailure`** | The SDK's error class for failures you mean: in an Activity, set `nonRetryable` to stop retries; in a Workflow, throwing one fails the Workflow on purpose. |
| **Close status** | How a Workflow Execution ended: Completed, Failed, Canceled, Terminated, Timed Out, or Continued As New. |
| **Cancel** | A polite request to stop. The Workflow code is told and can react (in TypeScript, cleanup steps must run inside `CancellationScope.nonCancellable`), then ends as **Canceled**. |
| **Terminate** | A forced stop. The Workflow code is not told and gets no chance to clean up; it ends as **Terminated**. |
| **Workflow ID Reuse Policy** | Whether a new Workflow Execution may use the ID of a closed one. Default: allowed. `REJECT_DUPLICATE` refuses, which makes "one booking per order number" a guarantee. It applies to each start request separately. |
| **Workflow ID Conflict Policy** | What happens when a start request uses the ID of a Workflow that is still running. Default: fail. Alternatives: use the existing one, or terminate it and start anew. |
| **Retention period** | How long the Temporal Service keeps a closed Workflow Execution (and its history) before deleting it. Set per Namespace; 24 hours on the dev server. |
| **Timer** | A durable wait started by `sleep()` in Workflow code. The Temporal Service keeps the time, so a Timer survives every Worker being down. |
| **Sticky execution** | After a Worker runs a Workflow Task, the next task for that Workflow goes first to a queue only that Worker polls, so it can use the state it has cached instead of replaying. If that Worker doesn't pick it up quickly, the task goes back to the normal Task Queue. |
| **Non-determinism error (NDE)** | Replay found the code asking for something different from what the history recorded, usually because a deploy changed Workflow code while executions were in flight. The Workflow Task fails and the Workflow stays Running. |
| **Reset** | Start a new run of a Workflow from a chosen point in its history; the old run is terminated. A way out for a Workflow stuck on a non-determinism error. |
| **Workflow sandbox** | The isolated environment the TypeScript SDK runs Workflow code in. It makes `Math.random()` and `Date` deterministic and refuses Node modules like `fs`. |
| **Time skipping** | A feature of the test environment: while a test waits on a Workflow's result and the Workflow is only waiting on a Timer, the clock jumps ahead, so a 30-second (or 30-day) wait passes in milliseconds. |
| **Replay test** | A test that feeds a saved Event History to today's Workflow code. If the code would make different decisions, it fails with a non-determinism error: before you deploy, not after. |
| **Workflow bundle** | All Workflow code packed into one JavaScript file ahead of time, so a production Worker starts without bundling on every launch. |
| **Identity** | The name a client or Worker reports to the Temporal Service, shown on Events such as `ActivityTaskStarted`. By default `<process ID>@<hostname>`. |

## Commands

```bash
# The processes (each in its own terminal; app/ for the npm ones)
temporal server start-dev                     # local Temporal Service; Web UI at http://localhost:8233
npm run courier                               # courier pricing service on port 4545
npm run worker                                # a Worker (run it twice for two Workers)

# Starting and inspecting bookings (in app/)
npm run client -- Ada harbor 1001 "Leave it at the door"   # customer, zone, order number, instructions
npm run status -- delivery-order-1001                       # look up any booking's status and result
npm test                                                    # run all tests

temporal workflow start --type bookDelivery --task-queue parcel-pigeon \
  --workflow-id delivery-order-1002 --input '{"customer":"Ada","zone":"harbor"}'
temporal workflow list                         # recent Workflow Executions and their status
temporal workflow describe --workflow-id ID    # pending Activities and Workflow Tasks, attempts, last failure
temporal workflow show --workflow-id ID        # the Event History (--detailed for every field)
temporal workflow show --workflow-id ID --output json > histories/ID.json   # save a history for a replay test
temporal workflow cancel --workflow-id ID      # ask a Workflow to stop
temporal workflow terminate --workflow-id ID --reason "why"   # force it to stop
temporal workflow reset --workflow-id ID --event-id N --reason "why"   # re-run from event N
temporal task-queue describe --task-queue parcel-pigeon        # who is polling, and any backlog

# Production-style build (in app/)
npm run build                                  # compile to lib/ and write lib/workflow-bundle.js
npm run start:prod                             # a Worker from the compiled code and the bundle
```

Connecting the CLI to a Temporal Service other than the local dev server: use flags
(`--address`, `--namespace`, `--api-key`, `--tls-cert-path`, `--tls-key-path`), the matching
environment variables (`TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, `TEMPORAL_API_KEY`,
`TEMPORAL_TLS_CLIENT_CERT_PATH`, `TEMPORAL_TLS_CLIENT_KEY_PATH`), or a named profile
(`temporal config set --profile NAME --prop address --value HOST:PORT`, then `--profile NAME`).
`temporal options` lists them all.

## The shape of the app

```
app/src/
  shared.ts            Task Queue name and types        (safe for Workflow code)
  config.ts            addresses from the environment   (never imported by Workflow code)
  workflows.ts         Workflow Definitions             (deterministic; no I/O)
  activities.ts        Activity Definitions             (I/O lives here)
  worker.ts            runs Workflows and Activities    (you run this process)
  client.ts            starts a booking, waits for it   (your application code)
  status.ts            looks up a booking by ID         (lesson 2.2)
  *.test.ts            tests                            (lessons 4.1 to 4.3)
  test-setup.ts        quiets SDK logs during tests
  bundle.ts            writes the Workflow bundle       (lesson 5.1)
```

## From Temporal 101, in one line each

- **Workflow**: your business process as code; each run is a Workflow Execution, named by a Workflow ID.
- **Activity**: a step that touches the outside world and may fail; Temporal retries it by its Retry Policy.
- **Worker**: your process that polls a Task Queue and runs your Workflow and Activity code.
- **Task Queue**: the named queue that connects starters and Workers (`parcel-pigeon`); a typo makes a new, empty one.
- **Temporal Service**: stores histories, keeps time, hands out tasks; never runs your code.
- **Event History**: the append-only record of one Workflow Execution.
- **Replay**: re-running Workflow code against its history to rebuild state, without redoing finished steps.
