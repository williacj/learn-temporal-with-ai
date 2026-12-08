# Lesson 3.2: Metrics, Audit Logs, and Usage

**Covers (Introduction to Temporal Cloud):** Observability for Cloud, the metrics endpoint, an
overview of usage and how to see it, course conclusion; beyond the class course: audit logs
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-2-2/`. No processes needed. The Cloud terminal helps for Step 3
but isn't required.
**Ends with:** the course complete in `PROGRESS.md`; their terminals back to local; nothing of
theirs left running on Cloud.

## Note to the instructor

Steps 1 and 2 are docs-only, like lesson 3.1: never ask the learner to set up a metrics scraper,
an audit log sink, or a service account. Step 3 is hands-on (counting events in a history they
already have). Never quote prices (`AGENTS.md` rule 20).

## Learning goals

By the end the learner can:
- Tell the Worker's own metrics from Cloud's metrics, and say what each is good for.
- Say what audit logs record and what they don't.
- Count the billable Actions in one booking, and name what else drives usage.

---

## Step 1: Two kinds of metrics

Two beats: SDK metrics with the first half of the question, then Cloud metrics with the second.
Keep the state check to a few words in the first sentence.

SAY: When bookings get slow, two sides can tell them why. First, **SDK metrics** come from their
own Workers and clients (the TypeScript SDK can export them,
https://docs.temporal.io/develop/typescript/observability): how long Activities take in the
Worker, how long tasks waited before a Worker picked them up, Worker slots in use.

ASK: "Bookings are slow. Could these show that `getQuote` takes eight seconds? Why?"

STOP

(Yes: `getQuote` runs in their Worker, so the Worker's own metrics time it.) Confirm in a line,
then:

SAY: The other side is **Cloud metrics**, from the Service: requests, Workflows, Task Queues, and
how close a Namespace is to its limits. Cloud publishes them at a single **OpenMetrics endpoint**,
in the format Prometheus and similar tools read; a scraper authenticates with an API key from a
service account given the Metrics Read-Only role, and that key decides which account's metrics
come back (https://docs.temporal.io/cloud/metrics/openmetrics).

ASK: "Which of the two would show the Namespace getting near its request limit, and why not the
other?"

STOP

(Cloud metrics: the limit is the Service's, and a Worker can't see it.) Not tested in this
course: say so if they ask to try it.

## Step 2: Audit logs

SAY: **Audit logs** record who changed what in the account, and when: API keys, Namespaces, users,
service accounts, and similar settings (https://docs.temporal.io/cloud/audit-logs). They don't
record Workflow activity such as starting or terminating a Workflow; the Event History does that.
Account Owners and Global Admins can see them in the account's settings (and download recent
ones), or have them streamed to their own cloud storage; they reach back 30 days.

ASK: "Two questions came in. Which goes to the audit log and which to an Event History: 'who
deleted the staging API key last night?' and 'who terminated booking 2301?'"

STOP

(The key: audit log. The booking: its Event History, whose `WorkflowExecutionTerminated` event
carries the identity that sent the terminate, `temporal-cli:...` for a CLI terminate, and the
reason. 2301 is the one they terminated by ID in lesson 2.3; if they took no Cloud lessons, it's
just an example.)

## Step 3: What does one booking cost? (REQUIRED)

SAY: Cloud bills mainly by **Actions** (billable operations) and by **storage** (histories of
open Workflows, and of closed ones for the retention period), under a plan
(https://docs.temporal.io/cloud/pricing). Per the docs (https://docs.temporal.io/cloud/actions),
Actions include starting a Workflow, each Activity attempt (retries count), each Timer, Signals,
Queries, Updates, Heartbeats that reach the Service, and a few more. Workflow Tasks and replays
don't count.

ASK: "Predict: how many Actions does one ordinary Parcel Pigeon booking cost, with no retries?"

STOP

DO (learner): show one booking's history. On Cloud, in the Cloud terminal:
`temporal workflow show --workflow-id <prefix>delivery-order-2201`. Without Cloud access (or if
the Namespace no longer keeps it), a local booking has the same shape: `temporal workflow show
--workflow-id delivery-order-1101` against the dev server (use any completed booking if that one is
gone).

ASK: "Count the `WorkflowExecutionStarted`, `ActivityTaskScheduled`, and `TimerStarted` events. What
total do you get?"

STOP

(1 start, 3 Activities (`getQuote`, `writeReceipt`, `sendFollowUp`), 1 Timer: **5 Actions**, out of
28 events. Every retry of an Activity would add one.)

Confirm their count, then, in the same message, one line: their Cloud UI shows Actions and
storage per Namespace (on the Namespace's overview) and billing for the account, to roles allowed
to see it (Account Owner, Finance Admin). NO BROWSER: this count and the docs pages.
Then, in that same message, go straight into Step 4: its one-line intro and its first question
(keep the confirmation short so the whole message fits rule 1).

## Step 4: Self-check

SAY: Four questions, one at a time. It's not graded. Follow rule 8 strictly: before correcting
anything, quote their words that are wrong; if an answer is right but incomplete, add the missing
part without calling it a mistake.

Ask each, then STOP and wait for the answer before the next:

1. "On Cloud, which parts of a booking run on your machines, and which does Cloud do?" (Workers run
   the Workflow and Activity code and call the courier; Cloud keeps histories, Task Queues, and
   Timers. Lesson 1.2.)
2. "What does Cloud store about a booking, and what would keep its contents unreadable to Cloud?"
   (Inputs, results, and the Event History, for the retention period; a payload codec that
   encrypts in the client and Worker. Not TLS alone. Lesson 1.2.)
3. "A booking on Cloud sits Running with nothing happening. What do you check first?" (Whether a
   Worker polls that Task Queue in that Namespace: `temporal task-queue describe` from a terminal
   pointed at Cloud. Call back only to what this conversation or `PROGRESS.md` shows they did:
   in 2.2 they ran `task-queue describe` for booking 2201, which no Worker picked up, not during
   the mid-booking Worker stop. If neither shows it, make no callback.)
4. "Support needs all of Dee's open bookings on Cloud. How would you find them?" (A custom Search
   Attribute holding an opaque customer ID, never the name, since Search Attribute values are
   stored unencrypted (lesson 2.3), combined in a List Filter with `ExecutionStatus = 'Running'`
   and, on a shared Namespace, the prefix. Without such an attribute there's no way to filter by
   customer: a Workflow ID prefix finds *their* test bookings, not Dee's. "Add a Search Attribute
   for the customer" is half right: add the personal-data caveat without calling it a mistake.
   Describe a booking's history only by the fields the learner saw: customer and zone in the
   input, price and confirmation in the results; there are no addresses.)

STOP after each question. After the last, record any topic they still found unclear after your answer in `PROGRESS.md`
under "Things I found confusing," and offer to revisit that lesson.

## Step 5: Back to local, and tidy up

SAY: Before they go:
- **Nothing left running on Cloud.** In the Cloud terminal:
  `temporal workflow count --query "WorkflowId STARTS_WITH '<prefix>' AND ExecutionStatus = 'Running'"`
  should print `Total: 0`. If not, terminate those by ID, as in lesson 2.3.
- **Terminals.** Close the Cloud terminals, or run `unset TEMPORAL_ADDRESS TEMPORAL_NAMESPACE
  TEMPORAL_API_KEY WORKFLOW_ID_PREFIX` in them, so nothing later goes to Cloud by surprise.
- **The key.** If they made it only for this course, they can delete it in the Cloud UI. Their
  choice.
- **The profile.** If they don't want it: `temporal config delete-profile --profile cloud` (it
  prints nothing).

ASK: "What did the count print?" (Skip the Cloud items if they have no Cloud access.)

STOP

## Step 6: Where next

SAY: Two or three, picked from what they told you in lesson 1.1 and this lesson:
- **Encrypting payloads**, and a Codec Server so the UI can still show them:
  https://docs.temporal.io/production-deployment/data-encryption.
- **Running Workers in production**: a service account key, and Workers deployed like any other
  service (102's lesson 5.1 builds one).
- **High Availability** for Namespaces that must survive a region outage (docs).
- Temporal's own free courses at https://learn.temporal.io, which this course follows in outline.

ASK: "Which of those would help most with what you're building?"

STOP

## Wrap-up

Update `PROGRESS.md`: check off 3.2 with today's date, set `Cloud Worker: stopped`, and add a line
`Course complete`.

SAY (under 80 words): congratulate them: they can move a Temporal app to Cloud, connect it safely
with a key, find and clean up Workflows there, and know what an account's administrators look
after. The dev server and local processes can be stopped (Ctrl+C in each). `CHEATSHEET.md` stays
as a reference, and an issue on the course repository helps the next learner if anything was
wrong or confusing.

STOP
