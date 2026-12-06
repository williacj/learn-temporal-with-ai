# Cheat Sheet

The vocabulary and commands from Introduction to Temporal Cloud on one page. Read it any time, or
ask your AI tutor to explain any line. The basics from Temporal 101 and 102 are summarized at the end.

## Words

| Term | Meaning |
|---|---|
| **Temporal Cloud** | The Temporal Service, run by Temporal for you. It keeps Event Histories, Task Queues, and Timers, and hands out tasks. It never runs your code: your Workers still do, on machines you run. |
| **Namespace** | A walled-off area inside a Temporal Service, with its own Workflows, Task Queues, retention period, permissions, and (on Cloud) authentication method. Workers, clients, and the CLI must use the same one. |
| **Namespace ID** | A Cloud Namespace's full name, `<namespace>.<account-id>`. Code and the CLI need the full ID; the short name alone is refused. |
| **Endpoint** | The host and port programs connect to. The Namespace endpoint is `<namespace>.<account-id>.tmprl.cloud:7233`. |
| **Retention period** | How long the Service keeps a *closed* Workflow's history: 24 hours on the dev server; 1 to 90 days on Cloud, set per Namespace. A used Workflow ID with `REJECT_DUPLICATE` stays used for that long. |
| **What Cloud stores** | Workflow inputs, Activity results, final results, and Event Histories, for the retention period. TLS protects them on the wire; a **payload codec** that encrypts in your client and Worker keeps their contents unreadable to Cloud. |
| **API key** | A secret that identifies a user or service account to Cloud, sent over TLS. Expires (2 years at most). Treat it as a password: never in code, files, chats, or shell history. |
| **mTLS** | The other way to authenticate: a client certificate signed by a CA whose certificate you uploaded to the Namespace. Normally one method per Namespace, chosen at creation; changing it goes through support, and an API-key Namespace can't use both at once. |
| **Account role** | What an identity can do across the account: Account Owner, Global Admin, Developer, Read-Only, Finance Admin. |
| **Namespace permission** | What an identity can do in one Namespace: Namespace Admin, Write, Read. |
| **Service account** | An identity for a program, not a person. Authenticates with API keys. A Namespace-scoped one is limited to a single Namespace. |
| **Cloud terminal** | This course's name for a terminal with `TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, and `TEMPORAL_API_KEY` set. Everything in it goes to Cloud; other terminals stay local. |
| **CLI profile** | Named connection settings saved in the CLI's config file (`temporal config set`). Used only by the `temporal` CLI, not by the app. |
| **Identity** | The name a client or Worker reports to the Service, recorded on events. By default `<process ID>@<hostname>`; the app's client says `parcel-pigeon-website`. |
| **List Filter** | A SQL-like query over a Namespace's Workflows, e.g. `WorkflowId STARTS_WITH 'course-test-ada-'`. |
| **Search Attribute** | An indexed field a List Filter can use. Built in: `WorkflowId`, `WorkflowType`, `ExecutionStatus`, `StartTime`, ... Custom ones (such as `ParcelZone`) must be created on the Namespace first; on Cloud, through Cloud's own tools, and they can't be removed there. |
| **Action** | A billable operation on Cloud: a Workflow start, each Activity attempt, each Timer, Signals, Queries, and more. One Parcel Pigeon booking with no retries is 5. |
| **Cloud metrics** | Metrics about your Namespaces from the Service, published at Cloud's single OpenMetrics endpoint; the API key decides which account's metrics you get. **SDK metrics** come from your own Workers. |
| **Audit log** | A record of who changed account settings (keys, users, Namespaces), and when. Not Workflow activity. |

## Commands

```bash
# Local processes (each in its own terminal, no Cloud variables; app/ for the npm ones)
temporal server start-dev                      # local Temporal Service; Web UI at http://localhost:8233
npm run courier                                # courier pricing service on port 4545
npm run worker                                 # a Worker; where it polls depends on the terminal

# A Cloud terminal (your own values; the key typed at a hidden prompt)
export TEMPORAL_ADDRESS=<namespace>.<account-id>.tmprl.cloud:7233
export TEMPORAL_NAMESPACE=<namespace>.<account-id>
read -s "TEMPORAL_API_KEY?API key: " && export TEMPORAL_API_KEY       # zsh
read -rsp "API key: " TEMPORAL_API_KEY && export TEMPORAL_API_KEY     # bash
export WORKFLOW_ID_PREFIX=course-test-<initials>-                     # lesson 2.2: Workflow IDs and Task Queue
unset TEMPORAL_ADDRESS TEMPORAL_NAMESPACE TEMPORAL_API_KEY WORKFLOW_ID_PREFIX   # back to local

# Checking where a terminal points (in app/)
npm run check                                  # setup check: names and shapes only, never the key
npm run ping                                   # connects and prints address, Namespace, auth, server, retention

# Namespaces
temporal operator namespace create --namespace parcel-pigeon-staging --retention 72h   # dev server only
temporal operator namespace list
temporal operator namespace describe --namespace "$TEMPORAL_NAMESPACE"                 # state, retention

# Bookings and finding them
npm run client -- Ada harbor 2201              # Workflow ID: $WORKFLOW_ID_PREFIX + delivery-order-2201, on Task Queue $WORKFLOW_ID_PREFIX + parcel-pigeon
temporal workflow list --limit 5
temporal workflow list --query "WorkflowId STARTS_WITH 'course-test-ada-' AND ExecutionStatus = 'Running'"
temporal workflow list --query "StartTime > '2026-12-05T00:00:00Z'"   # full timestamp, not a bare date
temporal workflow count --query "WorkflowId STARTS_WITH 'course-test-ada-' GROUP BY ExecutionStatus"
temporal workflow show --workflow-id ID --detailed
temporal task-queue describe --task-queue "${WORKFLOW_ID_PREFIX}parcel-pigeon"   # backlog, and who is polling
temporal workflow terminate --workflow-id ID --reason "why"
temporal workflow terminate --query "WorkflowId STARTS_WITH 'course-test-ada-' AND ExecutionStatus = 'Running'" --reason "why"   # asks y/N

# Search Attributes (dev server)
temporal operator search-attribute create --name ParcelZone --type Keyword
temporal workflow start ... --search-attribute 'ParcelZone="midtown"'

# Flags and profiles (flag beats environment variable beats profile, setting by setting)
temporal workflow list --address <endpoint> --namespace <namespace-id> --api-key "$TEMPORAL_API_KEY"
temporal config set --profile cloud --prop address --value <endpoint>
temporal config set --profile cloud --prop namespace --value <namespace-id>
temporal config get --profile cloud            # prints stored values, so keep keys out of profiles
TEMPORAL_PROFILE=cloud temporal workflow list  # the key still comes from TEMPORAL_API_KEY
temporal config delete-profile --profile cloud
```

## Two errors worth knowing

| You see | It means |
|---|---|
| `Request unauthorized.` | You reached Cloud, but this key may not use that Namespace: usually the short name instead of the full Namespace ID, or a missing permission. (A brand-new key may be refused for about a minute.) |
| `the server requires TLS but the CLI is connecting without it` | No API key in this terminal (an empty one counts as none). The `--tls` hint is misleading on Cloud: load the key. |

## The account, from the docs (lessons 3.1 and 3.2; not tried in this course)

- **Help:** support tickets at https://support.temporal.io (what's included depends on the plan),
  the forum at https://community.temporal.io, Temporal's community Slack, the status page at
  https://status.temporal.io. Overview: https://docs.temporal.io/cloud/support.
- **Account roles** (https://docs.temporal.io/cloud/users): Account Owner (everything, including
  billing); Global Admin (users, usage, every Namespace, not billing); Developer (can create
  Namespaces, administers the ones they create); Read-Only (reads; can be given Namespace
  permissions); Finance Admin (Read-Only plus billing).
- **Namespace permissions:** Namespace Admin (also manages access), Write (start, change,
  terminate Workflows), Read.
- **Creating a Namespace** (https://docs.temporal.io/cloud/namespaces): the name is fixed; the cloud
  provider, region, and auth method are chosen at creation (changing the auth method is a support
  request, and an API-key Namespace can't use both methods at once);
  retention (1 to 90 days), a Codec Server endpoint, and an mTLS Namespace's CA certificates can be
  edited later. Accounts start with a limit of 10 Namespaces, which rises with use or by asking
  support. Deleting one is permanent; deletion protection guards against accidents.
- **API keys** (https://docs.temporal.io/cloud/api-keys): up to 2 years; 10 active per user, 20 per
  service account, so old and new overlap during a rotation; changes usually apply within a
  minute. In the SDK: `await connection.setApiKey(newKey)` on a `NativeConnection`, or
  `connection.setApiKey(newKey)` on a client `Connection`.
- **Certificates** (https://docs.temporal.io/cloud/certificates): rotate the CA by adding the new
  one alongside the old, moving Workers over, then removing the old.

## The shape of the app

```
app/src/
  config.ts            TEMPORAL_ADDRESS / NAMESPACE / API_KEY, COURIER_URL, WORKFLOW_ID_PREFIX, BOOKING_TASK_QUEUE
  client.ts            starts a booking; TLS on when an API key is set
  worker.ts            runs Workflows and Activities; prints where it polls and its identity
  ping.ts              where does this terminal point?        (lesson 2.2)
  workflows.ts         bookDelivery                           (unchanged by this course)
  activities.ts        getQuote, applyPromo, writeReceipt, sendFollowUp   (unchanged)
  shared.ts, status.ts, bundle.ts, *.test.ts, test-setup.ts   from Temporal 102
```

## From Temporal 101 and 102, in one line each

- **Workflow**: your business process as code; each run is a Workflow Execution, named by a Workflow ID.
- **Activity**: a step that touches the outside world; retried by its Retry Policy, and runs at least once.
- **Worker**: your process that polls a Task Queue and runs your Workflow and Activity code.
- **Task Queue**: the named queue that connects starters and Workers (`parcel-pigeon`, or `course-test-<initials>-parcel-pigeon` with a prefix); it lives in one Namespace.
- **Event History**: the append-only record of one Workflow Execution; replay rebuilds state from it.
- **Timer**: a durable wait (`sleep`), kept by the Service, so it survives every Worker being down.
- **`REJECT_DUPLICATE`**: a closed Workflow's ID can't be reused while the Service keeps it.
