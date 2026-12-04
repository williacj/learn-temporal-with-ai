# Cheat Sheet

The vocabulary and commands from the course on one page. Read it any time, or ask your AI tutor to
explain any line.

## Words

| Term | Meaning |
|---|---|
| **Durable execution** | Code that keeps running to completion despite crashes, restarts, and outages, because its progress is recorded as it goes. This is what Temporal provides. |
| **Workflow** | Your business process, written as ordinary code: "get a quote, then write a receipt." Defined by a **Workflow Definition** (a function). Each run of it is a **Workflow Execution**. |
| **Workflow Type** | The name a Workflow Definition is known by. In TypeScript, the exported function name (`bookDelivery`). |
| **Workflow ID** | A name you choose for one Workflow Execution, such as `delivery-ada-1712345`. Within a Namespace, only one open Execution can have a given ID at a time. |
| **Activity** | A function that does something that can fail or that touches the outside world: calling an API, writing a file, sending an email. Workflows call Activities; Temporal retries them when they fail. |
| **Worker** | A process **you** run that contains your Workflow and Activity code. It polls a Task Queue, runs the code, and reports back. |
| **Task Queue** | A named queue on the Temporal Service that Workers poll for work. The client (or CLI) and the Worker must use exactly the same name (`parcel-pigeon` in this course). Names are case-sensitive, and a typo silently creates a new, empty queue. |
| **Namespace** | An isolated group of Workflows within one Temporal Service, such as one per environment or team. The dev server starts with `default`. |
| **Temporal Service** | The server side: it stores every Workflow's Event History, keeps time (timers, timeouts, retries), and hands out tasks. It never runs your code. In this course it's the local dev server; in production it's self-hosted (the open-source Temporal Server) or Temporal Cloud. |
| **Command** | A request the Worker sends the Service on a Workflow's behalf, such as "schedule this Activity" or "complete the Workflow." The Service records the outcome as Events. |
| **Event History** | The append-only log of everything that happened in a Workflow Execution: started, Activity scheduled, Activity completed, completed. It's how Temporal knows where to resume. |
| **Replay** | How a Worker rebuilds a Workflow's state: it re-runs the Workflow code and, instead of re-doing finished steps, reads their results from the Event History. |
| **Determinism** | Workflow code must make the same decisions every time it runs with the same history, so replay works. That is why I/O goes through Activities, never directly in Workflow code. (In TypeScript, the sandbox makes `Math.random()` and `Date` deterministic for you.) |
| **Retry Policy** | Rules for retrying a failed Activity: how long to wait first, how fast the wait grows, the maximum wait, and the maximum number of attempts (default: unlimited). |
| **Start-To-Close Timeout** | The longest a single Activity attempt may run before Temporal counts it as failed and retries. Set it a bit above the slowest successful call. It's also how Temporal detects a Worker that crashed mid-Activity. |
| **Non-retryable error** | A failure that retrying can't fix, such as bad input. Marked so Temporal stops retrying right away. |

## Commands

```bash
temporal server start-dev                     # local Temporal Service; Web UI at http://localhost:8233
npm run worker                                # (in app/) start your Worker
npm run courier                               # (in app/) start the courier pricing service
npm run client -- Ada harbor                  # (in app/) start a Workflow from code

temporal workflow start --type greetCustomer --task-queue parcel-pigeon \
  --workflow-id greet-1 --input '"Ada"'       # start a Workflow from the CLI
temporal workflow execute ...                 # same flags; waits and prints the result
temporal workflow list                        # recent Workflow Executions
temporal workflow describe --workflow-id ID   # summary: result if closed; pending Activities, attempts, last error if running
temporal workflow show --workflow-id ID       # the Event History (add --detailed for inputs and results)
temporal workflow terminate --workflow-id ID  # force-stop a Workflow Execution
```

Temporal Cloud (optional lesson 4.1). Set these in one terminal; the app and the `temporal` CLI
both read them, so every command in that terminal then talks to Cloud:

```bash
export TEMPORAL_ADDRESS=<endpoint>:7233        # from your Namespace's page in the Cloud UI
export TEMPORAL_NAMESPACE=<name>.<account-id>  # the full Namespace ID
read -s "TEMPORAL_API_KEY?API key: " && export TEMPORAL_API_KEY   # zsh; keeps the key off screen and out of history
unset TEMPORAL_ADDRESS TEMPORAL_NAMESPACE TEMPORAL_API_KEY       # back to the local dev server
```

## The shape of the app

```
app/src/
  shared.ts       Task Queue name and types       (safe for Workflow code)
  config.ts       addresses from the environment  (never imported by Workflow code)
  workflows.ts    Workflow Definitions            (deterministic; no I/O)
  activities.ts   Activity Definitions            (I/O lives here)
  worker.ts       runs Workflows and Activities   (you run this process)
  client.ts       starts a Workflow, gets result  (your application code)
```
