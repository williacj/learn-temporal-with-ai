# Lesson 2.3: Finding Bookings on Cloud

**Covers (Introduction to Temporal Cloud):** The Workflows list and its filters, what a Search
Attribute is, adding a custom one
**Time:** about 25 minutes
**Starts from:** `checkpoints/after-2-2/`; the Cloud terminal (three variables plus
`WORKFLOW_ID_PREFIX`); no Cloud Worker running; dev server and local Worker running.
**Ends with:** none of their `course-test-` bookings left Running on Cloud; a `ParcelZone` Search
Attribute on the dev server. No code changes.

Needs Cloud access for Steps 1 to 3 and 5. Step 4 (Search Attributes) runs on the dev server and
works for everyone.

## Learning goals

By the end the learner can:
- Narrow a shared Namespace's Workflow list with List Filters and count by status.
- Explain built-in vs custom Search Attributes, create one locally, and say how it's done on Cloud.
- Clean up their own Workflows safely, one by ID and the rest by a query limited to their prefix.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-2/`. Read the prefix from `PROGRESS.md`. Check that
`PROGRESS.md` says the Cloud Worker is stopped; if they say it's still running, have them stop it
(Ctrl+C) now, because Step 1 relies on no Cloud Worker. If the Cloud terminal is new, they load the
three variables and the prefix again. Follow `AGENTS.md` rules 17 to 19, and 21 for every filter.

## Step 1: Three bookings with no Worker (REQUIRED)

ASK: "No Cloud Worker is running now. If you start three bookings on Cloud, what state will they be
in a minute later, and why?" (If 2.2's split happened in this conversation or `PROGRESS.md`, they
may call back to it; otherwise don't.)

STOP

DO (learner), in the Cloud terminal, replacing `<prefix>` with theirs (three commands, run
together):

```bash
temporal workflow start --type bookDelivery --task-queue <prefix>parcel-pigeon --workflow-id <prefix>delivery-order-2301 --input '{"customer":"Dee","zone":"harbor"}'
temporal workflow start --type bookDelivery --task-queue <prefix>parcel-pigeon --workflow-id <prefix>delivery-order-2302 --input '{"customer":"Dee","zone":"midtown"}'
temporal workflow start --type bookDelivery --task-queue <prefix>parcel-pigeon --workflow-id <prefix>delivery-order-2303 --input '{"customer":"Dee","zone":"uplands"}'
```

Each prints `Running execution:` with the Workflow ID, Run ID, type, Namespace, and Task Queue. The
CLI doesn't wait for a result, and with no Worker on their own Task Queue they stay Running. (On
plain `parcel-pigeon`, someone else's Worker in a shared Namespace could run them.)

## Step 2: Filters on a shared Namespace

SAY: A **List Filter** is a SQL-like query over a Namespace's Workflows. On a shared Namespace it's
the only way to see just your own. One at a time, predicting each count before running it.

ASK: "How many Workflows start with your prefix, and in what states?"

STOP

DO (learner): `temporal workflow list --query "WorkflowId STARTS_WITH '<prefix>'"`

(Five if they followed the course exactly: 2301 to 2303 Running, 2201 and 2202 Completed, newest
first. More if they booked extra numbers.)

EXPECT: Cloud's lists can lag a few seconds behind new starts. If one of the three is missing, wait
a moment and run it again.

Then, one per turn, each predicted first:

```bash
temporal workflow list --query "WorkflowId STARTS_WITH '<prefix>' AND ExecutionStatus = 'Running'"
temporal workflow list --query "WorkflowType = 'bookDelivery'"
```

The first gives the three from Step 1. The second may show other people's bookings: it isn't
narrowed by the prefix. Ask what that tells them about filtering on a shared Namespace.

STOP

Once they've answered, one more filter, as its own beat (no command in the ASK message):

ASK: "Filters can use time too. Predict: does `StartTime > '<yesterday's date>'` work, written as a
bare date like `'2026-12-05'`?" (Use yesterday's date.)

STOP

DO (learner): the bare date first, then a full UTC timestamp:

```bash
temporal workflow list --query "WorkflowId STARTS_WITH '<prefix>' AND StartTime > '<yesterday>'"
temporal workflow list --query "WorkflowId STARTS_WITH '<prefix>' AND StartTime > '<yesterday>T00:00:00Z'"
```

ASK: "What did each print?"

STOP

(The bare date fails with `unable to parse datetime`; the full timestamp works and lists their
bookings from today. Many expect the bare date to work; treat that warmly.)

## Step 3: Counting

ASK: "Predict the count by status for your prefix."

STOP

DO (learner):

```bash
temporal workflow count --query "WorkflowId STARTS_WITH '<prefix>' GROUP BY ExecutionStatus"
```

It prints `Total: 5`, then `Group total: 3, values: Running` and `Group total: 2, values:
Completed` (their numbers may differ).

Web UI: the Cloud UI's Workflows page takes the same queries in its search box and shows a count
above the list. NO BROWSER: these commands.

ASK: "Did the count match your prediction?" (Close it in one line, then go on to Step 4.)

STOP

## Step 4: Search Attributes

SAY: `WorkflowId`, `WorkflowType`, `ExecutionStatus`, and `StartTime` are **Search Attributes**:
indexed fields a List Filter can use. Those are built in. A team can add **custom** ones, such as
the delivery zone, so support can find "all midtown bookings". A custom one has a name and a type
(Keyword for exact strings, Int, Bool, Datetime, and others), and it must exist on the Namespace
before a Workflow uses it.

This part runs on the dev server, in a local terminal.

ASK: "Predict: what happens if you start a booking with a `ParcelZone` attribute before anyone has
created it?"

STOP

DO (learner), in a local terminal:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2304 --input '{"customer":"Eve","zone":"midtown"}' --search-attribute 'ParcelZone="midtown"'
```

It's refused: `Namespace default has no mapping defined for search attribute ParcelZone`. Then:

```bash
temporal operator search-attribute create --name ParcelZone --type Keyword
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2304 --input '{"customer":"Eve","zone":"midtown"}' --search-attribute 'ParcelZone="midtown"'
temporal workflow list --query "ParcelZone = 'midtown'"
```

The create prints `Search attributes have been added`; the start works this time (2304 was never
created by the refused attempt); the list finds 2304 within a few seconds.

ASK: "Support also wants to find every rush booking. What type would a `RushDelivery` attribute
be?"

STOP

(Bool, so `RushDelivery = true` matches exactly; a Keyword holding "yes" would work but invites
"Yes" and "true" too.)

Answer the RushDelivery question and stop there: no extra quiz question of your own. In the
next turn:

SAY (two sentences only): on Cloud, a Namespace admin adds custom attributes in the Cloud UI or
with Cloud's own tools, and they can't be removed, only renamed. Their values are stored
unencrypted for indexing, so never personal data in them. Not tested in this course: don't ask
them to add one on Cloud.

ASK: "Would a customer's name be a good Search Attribute for Parcel Pigeon? Why or why not?"

STOP

(No: it's personal data, stored unencrypted. An opaque customer ID that means nothing on its own
would be fine.) Answer note, only if they ask: `temporal operator search-attribute create` is the
dev server's way; on Cloud `temporal operator search-attribute list` may be refused with
`Request unauthorized`; each type has a per-Namespace limit
(https://docs.temporal.io/search-attribute).

## Step 5: Clean up (REQUIRED)

ASK: "How many of your bookings are still Running on Cloud? And how would you stop them without
touching anyone else's?"

STOP

DO (learner), in the Cloud terminal: one by ID first.

```bash
temporal workflow terminate --workflow-id <prefix>delivery-order-2301 --reason "course cleanup"
```

It prints `Workflow terminated`.

SAY: The rest by query. Caution: a query terminates *everything* it matches, so it must include
their prefix. Without the prefix it could stop other people's work.

```bash
temporal workflow terminate --query "WorkflowId STARTS_WITH '<prefix>' AND ExecutionStatus = 'Running'" --reason "course cleanup"
```

EXPECT: it asks `Start batch against approximately N workflow(s)? y/N`, and N can be out of date
by a little (it may say 3 when only 2 are still running): the count is approximate. They type `y`.
It prints `Started batch for job ID: ...`; it runs as a batch job on the Service. `--yes` skips the
question, which is how scripts use it.

DO (learner): repeat the count from Step 3.

ASK: "What does the count show now, and why did the prefix make the bulk terminate safe?"

STOP

(No Running group; with the course's numbers, `Group total: 3, values: Terminated` and
`Group total: 2, values: Completed`. The prefix limited the query to their own bookings.) Give the
takeaway, ending with the rule 15 line: on a shared Namespace, a naming rule is what makes finding
and cleaning up safe.

STOP

## Wrap-up

Update `PROGRESS.md` (check off 2.3 with today's date). Don't mention this in the wrap-up message.

SAY (under 80 words, one sentence on what they learned, not a list): they can find their own
bookings on a busy Namespace with filters and Search Attributes, and clean up safely by prefix.
Then: next is lesson 3.1, on who gets access to the account (no terminals needed); tell them to
say "start lesson 3.1".

STOP
