# Cheat Sheet

The vocabulary and commands from Versioning Workflows on one page. Read it any time, or ask your
AI tutor to explain any line. The basics from Temporal 101 and 102 are summarized at the end.

## Words

| Term | Meaning |
|---|---|
| **Workflow versioning** | Changing Workflow code without breaking the executions already running it. Needed when a change alters the Commands for a part of the Workflow that running executions have already passed. |
| **Workflow Type** | The name a Workflow is started by. In TypeScript, the exported function's name (`bookDelivery`). The Worker runs every Workflow exported from `workflows.ts`. |
| **List Filter** | A query over Workflow Executions, such as `WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"`. Used by `temporal workflow list/count --query` and the Web UI's search box. |
| **Deploy routine** | This course's way to deploy a Workflow change with bookings in flight, with no race: start the bookings, wait for `Receipt written`, stop the Worker, change and test the code, start the Worker. |
| **Patch** | A branch in Workflow code that keeps old executions on the old path: `if (patched('id')) { new code }`. |
| **Patch ID** | The string passed to `patched()` (`'assign-courier'`). One per change; the same ID can guard several places for that change. |
| **`patched(id)`** | Live, the first time an execution reaches it: returns `true` and records a marker. On replay: `true` only if the history has that marker. Once it returns `true` in an execution, later calls with that ID return `true` too; calls replaying code from before the deploy return `false`. |
| **`deprecatePatch(id)`** | The second step of the lifecycle: no old path any more, but patched-era histories still replay. New executions record a marker with `deprecated: true`. |
| **Patch lifecycle** | Patch, then deprecate (when no running execution needs the old path), then remove (when nothing that recorded a non-deprecated marker can replay any more). |
| **Marker** | An Event a patch records: `MarkerRecorded` with `markerName: core_patch`, the patch ID, and `deprecated: true` or `false`. |
| **`TemporalChangeVersion`** | A search attribute the patch sets on the execution: the IDs of patches it took, e.g. `["assign-courier"]`. Query it with `TemporalChangeVersion = "id"` (took that patch) or `(TemporalChangeVersion IS NULL OR TemporalChangeVersion != "id")` (didn't). A list attribute: an execution that took an earlier patch is not NULL. Deprecated-era executions carry it too. |
| **Retired history** | A saved history of a version the code no longer supports, kept in `histories/retired/`, which the replay test skips. |
| **Replay check** | `npm run replay-check`: replays the Workflows running right now (or any List Filter) against the code in the folder, before you deploy it. |
| **Retention period** | How long the Temporal Service keeps a closed execution: 24 hours on the dev server's `default` Namespace. Queries on closed executions replay, so they need code that can replay them. |
| **Worker Versioning** | A different approach, not used in this course. A Workflow set to the Pinned behavior stays on the Worker Deployment Version it started on, so it needs no patch; one set to Auto-Upgrade moves to new versions and still needs patching. See https://docs.temporal.io. |

## Commands

```bash
# The processes (each in its own terminal; app/ for the npm ones)
temporal server start-dev                     # local Temporal Service; Web UI at http://localhost:8233
npm run courier                               # courier pricing service on port 4545
npm run worker                                # the one Worker; starting it is a deploy

# Bookings (in app/)
npm run client -- Ada harbor 2102             # customer, zone, order number
temporal workflow start --type bookDelivery --task-queue parcel-pigeon \
  --workflow-id delivery-order-2201 --input '{"customer":"Ada","zone":"harbor"}'

# Who is running what
temporal workflow list --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"'
temporal workflow list --query 'TemporalChangeVersion = "assign-courier"'
temporal workflow count --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running" AND (TemporalChangeVersion IS NULL OR TemporalChangeVersion != "assign-courier")'   # running, not on this patch
date -u +%Y-%m-%dT%H:%M:%SZ                   # note a deploy time in the format List Filters accept
temporal workflow count --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running" AND StartTime < "2026-01-01T12:00:00Z"'
temporal workflow describe --workflow-id ID    # includes the execution's search attributes
temporal workflow show --workflow-id ID --detailed   # every Event; markers show the patch ID
temporal workflow show --workflow-id ID --detailed | grep -B2 -A8 MarkerRecorded   # just the patch markers
temporal workflow describe --workflow-id ID | grep -o 'TemporalChangeVersion.*'  # just the patch IDs

# Histories and replay (in app/)
temporal workflow show --workflow-id ID --output json > histories/ID.json   # save one
mv histories/ID.json histories/retired/        # retire one the code no longer supports
npm test                                       # includes the replay test over histories/*.json
npm run replay-check                           # replay every running bookDelivery against this code
npm run replay-check -- '<List Filter>'        # or any List Filter

# Other checks
temporal workflow stack --workflow-id ID       # a built-in Query; replays the history, even when closed
temporal task-queue describe --task-queue parcel-pigeon   # Workers polling (stopped ones linger a few minutes)
temporal operator namespace describe -n default           # retention: Config.WorkflowExecutionRetentionTtl
```

## The patch lifecycle in code

```typescript
// 1. Patch: old executions replay without the change.
if (patched('assign-courier')) {
  const courier = await assignCourier({ workflowId: workflowInfo().workflowId, zone: quote.zone });
  confirmation += ` Courier: ${courier}.`;
}

// 2. Deprecate: when no running execution needs the old path.
deprecatePatch('assign-courier');
const courier = await assignCourier({ workflowId: workflowInfo().workflowId, zone: quote.zone });

// 3. Remove: when nothing that recorded a non-deprecated marker can replay any more.
const courier = await assignCourier({ workflowId: workflowInfo().workflowId, zone: quote.zone });
```

## The shape of the app

```
app/src/
  shared.ts            Task Queue name and types        (safe for Workflow code)
  config.ts            addresses from the environment   (never imported by Workflow code)
  workflows.ts         Workflow Definitions             (deterministic; no I/O)
  activities.ts        Activity Definitions             (I/O lives here; assignCourier from 2.1)
  worker.ts            runs Workflows and Activities    (you run this process)
  client.ts            starts a booking, waits for it
  status.ts            looks up a booking by ID
  replay-check.ts      replays what's running           (lesson 3.1)
  *.test.ts            tests; replay.test.ts reads app/histories/*.json
  test-setup.ts        quiets SDK logs during tests
  bundle.ts            writes the Workflow bundle for production
app/histories/         saved Event Histories (retired/ for unsupported versions)
```

## From Temporal 101 and 102, in one line each

- **Workflow**: your business process as code; each run is a Workflow Execution, named by a Workflow ID.
- **Activity**: a step that touches the outside world and may fail; runs at least once, retried by its Retry Policy.
- **Worker**: your process that polls a Task Queue and runs your Workflow and Activity code.
- **Event History**: the append-only record of one Workflow Execution.
- **Command**: what Workflow code asks for (schedule an Activity, start a Timer); the history records the result as Events.
- **Replay**: re-running Workflow code against its history to rebuild state, without redoing finished steps.
- **Non-determinism error**: replay found the code asking for different Commands than the history recorded. The Workflow Task fails and the Workflow stays Running until compatible code is deployed.
- **Replay test**: feeds saved histories to today's code before you deploy.
