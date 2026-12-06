# Cheat Sheet

The vocabulary and commands from the Worker Versioning course on one page. Read it any time, or
ask your AI tutor to explain any line. The basics from Temporal 101 and 102 are summarized at the
end.

## Words

| Term | Meaning |
|---|---|
| **Worker Versioning** | Letting the Temporal Service know which build of the code each Worker runs, so it can send each Workflow to Workers of the right version. Several versions run side by side. |
| **Worker Deployment** | A name for one service's Workers across all their builds: `pigeon-booking` in this course. Created automatically when a versioned Worker first polls. |
| **Build ID** | The name of one build of the code: `v1` to `v4` here, usually a commit hash or CI build number in real pipelines. A new Build ID for every change to the code. |
| **Worker Deployment Version** | A deployment name plus a Build ID, such as `pigeon-booking:v2`. Every Worker running that build reports it. Often just "version". |
| **Unversioned Worker** | A Worker started without versioning options (the app as shipped). With no Current Version, new Workflows go to these. |
| **Current Version** | The version that gets new Workflows (apart from any ramp share). Setting it is the rollout; setting it back is the rollback. |
| **Ramping Version** | A second version that gets a percentage of new Workflows, chosen by Workflow ID. AUTO_UPGRADE Workflows follow the ramp the same way. |
| **Versioning behavior** | What happens to a running Workflow when the Current Version changes: PINNED or AUTO_UPGRADE. Declared per Workflow type (`setWorkflowOptions`) or as the Worker's default (`defaultVersioningBehavior`, required when versioning is on). The Workflow's own setting wins. |
| **PINNED** | The Workflow stays on the version it started on until it finishes, unless someone moves it with an override. Needs no patching. |
| **AUTO_UPGRADE** | At its next Workflow Task, the Workflow moves to the Current (or Ramping) Version. Every change must be safe to replay its history, or it fails with a non-determinism error. |
| **Versioning override** | A behavior set on one Workflow from outside its code, which takes precedence: at start (`versioningOverride` in the SDK) or later (`temporal workflow update-options`). `describe` shows `Behavior` (declared) and `OverrideBehavior` (in effect). Stays until removed. |
| **Pre-deployment test** | A trial Workflow started with a pinned override on a version that gets no traffic yet (`npm run try`). |
| **Drainage status** | For a version that isn't Current or Ramping: `draining` while PINNED Workflows on it are still open, `drained` once none are. Then its Workers can be stopped (later, if old Workflows still get Queries). |
| **Rolling / blue-green / rainbow** | Ways to replace Workers: a few at a time (old and new mixed), all at once with a switch, or each version kept running while it has work. Worker Versioning supports rainbow deployments. |
| **Patching** | The alternative: the Workflow code keeps the old and new steps behind a check, so old histories replay; the old branch is removed once old Workflows finish. |

## Commands

```bash
# The processes (each in its own terminal, in app/)
npm run server                    # dev server with fast drainage reporting; Web UI at http://localhost:8233
npm run courier                   # courier pricing service on port 4545
npm run worker -- v1              # a versioned Worker: pigeon-booking:v1 (Build ID required)

# Bookings (in app/)
npm run client -- Ada harbor 2102           # customer, zone, order number; waits for the result
npm run status -- delivery-order-2102       # RUNNING or COMPLETED, and the result
npm run try -- v3 uplands                    # a trial booking pinned to one version; returns at once
npm test                                     # all tests (the courier must be running)

temporal workflow start --type bookDelivery --task-queue parcel-pigeon \
  --workflow-id delivery-order-2201 --input '{"customer":"Dee","zone":"harbor"}'
temporal workflow describe --workflow-id ID          # has a "Versioning Info:" block (no status while running)
temporal workflow list --query 'TemporalWorkerDeploymentVersion="pigeon-booking:v1"'

# Deployments and versions
temporal worker list                       # which Workers are running, and their versions (rows appear ~1 min after start)
temporal worker deployment list
temporal worker deployment describe --name pigeon-booking
temporal worker deployment describe-version --deployment-name pigeon-booking --build-id v1
temporal worker deployment set-current-version --deployment-name pigeon-booking --build-id v2 -y
temporal worker deployment set-ramping-version --deployment-name pigeon-booking --build-id v3 --percentage 50 -y
temporal worker deployment set-ramping-version --deployment-name pigeon-booking --delete -y   # remove the ramp

# Overrides on running Workflows (one by ID, or many by query)
temporal workflow update-options --workflow-id ID --versioning-override-behavior auto_upgrade
temporal workflow update-options --query 'QUERY' --versioning-override-behavior pinned \
  --versioning-override-deployment-name pigeon-booking --versioning-override-build-id v2 --reason "why" -y
temporal workflow update-options --workflow-id ID --versioning-override-behavior unspecified   # remove it
```

`-y` skips the confirmation question. Without it, `set-current-version` shows the deployment and
asks `Continue with set Current? y/N`.

## In the code

```typescript
// worker.ts: this Worker runs pigeon-booking:<build ID>
workerDeploymentOptions: {
  useWorkerVersioning: true,
  version: { deploymentName: DEPLOYMENT_NAME, buildId },
  defaultVersioningBehavior: 'PINNED',
},

// workflows.ts: the Workflow declares its own behavior
setWorkflowOptions({ versioningBehavior: 'PINNED' }, bookDelivery);

// try-build.ts: start one Workflow pinned to a chosen version
versioningOverride: { pinnedTo: { deploymentName: DEPLOYMENT_NAME, buildId } },
```

The TypeScript SDK 1.27.0 has no client method to change an override on a running Workflow; use
`temporal workflow update-options`.

## The shape of the app

```
app/src/
  shared.ts            Task Queue and deployment names, types   (safe for Workflow code)
  config.ts            addresses from the environment          (never imported by Workflow code)
  workflows.ts         bookDelivery                             (deterministic; no I/O)
  activities.ts        getQuote, applyPromo, sendTrackingLink, writeReceipt, sendFollowUp
  worker.ts            a versioned Worker                       (npm run worker -- <build ID>)
  fingerprint.ts       the "code" fingerprint on the startup line (provided)
  client.ts            starts a booking, waits for it
  try-build.ts         a trial booking on one version          (lesson 2.3)
  status.ts            looks up a booking by ID
  *.test.ts            Activity, Workflow and replay tests
  bundle.ts            writes the Workflow bundle for production builds
app/scripts/server.mjs the dev server command with its drainage settings
```

## From Temporal 101 and 102, in one line each

- **Workflow**: your business process as code; each run is a Workflow Execution, named by a Workflow ID.
- **Activity**: a step that touches the outside world and may fail; retried by its Retry Policy.
- **Worker**: your process that polls a Task Queue and runs your Workflow and Activity code.
- **Task Queue**: the named queue that connects starters and Workers (`parcel-pigeon`).
- **Workflow Task**: "advance this Workflow": a Worker runs (or replays) its code until it waits.
- **Timer**: a durable wait (`sleep`), kept by the Temporal Service.
- **Replay**: re-running Workflow code against its Event History to rebuild state.
- **Non-determinism error**: replay found the code asking for different steps than the history
  recorded. The Workflow Task fails and the Workflow stays Running until compatible code runs it.
