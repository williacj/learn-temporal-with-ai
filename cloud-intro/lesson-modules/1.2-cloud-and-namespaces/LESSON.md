# Lesson 1.2: What Cloud Runs, and Namespaces

**Covers (Introduction to Temporal Cloud):** The role of Temporal Cloud, logging in and a first
look at the Cloud UI, what a Namespace is
**Time:** about 15 minutes
**Starts from:** `app/src/` as shipped (no code changes in this lesson); dev server, courier
service, and local Worker running.
**Ends with:** a `parcel-pigeon-staging` Namespace on the dev server; their Cloud Namespace ID,
endpoint, and retention in `PROGRESS.md` (if they have Cloud access).

## Learning goals

By the end the learner can:
- Sort the work of a Temporal app into what Temporal Cloud does and what their Workers do.
- Say what Cloud stores about a booking, and what would keep its contents unreadable to Cloud.
- Explain what a Namespace isolates, and show that a Worker, a client, and the CLI must agree on it.
- Find their Cloud Namespace's ID and endpoint, and say what retention means.

---

## Step 0: State check (instructor)

Follow `AGENTS.md` rule 19 (run the setup check, confirm your `temporal` commands go to the dev
server). Check the dev server answers (`temporal workflow list --limit 1`). If it was restarted
since 1.1, the earlier bookings are gone; that's fine, Step 2 says what to do.

## Step 1: Who does what (REQUIRED)

SAY (one sentence, with the state check folded into it as a few words, not its own line or
list): on Cloud, Temporal runs the Temporal Service for them, so the first question is what that
covers. Then go straight to the ASK.

ASK: "Six moments in a Parcel Pigeon booking. For each, does Temporal Cloud do it, or your Worker?
(a) after a Worker crash, remembering that Ada's booking already has its quote; (b) noticing the
30-second wait is over and that the booking needs attention; (c) deciding which of two waiting
Workers gets the next piece of work; (d) checking the website's 'book this' request carries a key
that may use the Namespace; (e) working out the price inside `getQuote`; (f) putting the receipt
file on disk."

STOP

SAY: (a) to (d) are Cloud's: the Event History, the Timer, the Task Queue, and the front door.
(e) and (f) stay with their Worker, on machines they run. Cloud never runs their code and never
calls the courier service. The Worker connects *out* to Cloud and asks
for work; nothing connects in to it, so it needs no open port. Quote any of their answers that
put (e) or (f) on Cloud, and explain the gap.

ASK: "So what would they still have to deploy and keep running themselves?"

STOP

(The Worker processes, with their code, and the services those call, such as the courier service.)

## Step 2: What Cloud stores

SAY: Cloud keeps the same record the dev server keeps. Look at it with fresh eyes.

DO (learner):

```bash
temporal workflow show --workflow-id delivery-order-1101 --detailed
```

(Use the number they booked in 1.1. If the dev server restarted and it's gone, have them book one
first: `npm run client -- Ada harbor 1102`, after checking that 1102 is free.)

ASK: "Find event 1 and the last event. What details about the customer and the order are in this
history?"

STOP

(Event 1 has `input[0].customer: Ada` and `input[0].zone: harbor`; the Activity results and the
final result hold the price and the confirmation sentence with her name.)

SAY: On Cloud, this whole record (inputs, Activity results, the final result) is stored by
Temporal Cloud for as long as the Namespace keeps it. It does not stay on their machines. The
connection is encrypted (TLS), but that protects it only on the way. To keep the *contents*
unreadable to Cloud, teams add a payload codec that encrypts data in the client and Worker before
it's sent (https://docs.temporal.io/production-deployment/data-encryption). This course doesn't
build one.

ASK: "Security asked what Cloud sees. In one sentence, what would you tell them?"

STOP

## Step 3: Namespaces

SAY: A **Namespace** is a walled-off area inside a Temporal Service: its own Workflows, Task
Queues, retention period, and permissions. A Workflow in one Namespace can't see a Task Queue in
another. Teams use them to separate environments (dev, staging, production), teams, or apps. The
dev server comes with one called `default`, which is where everything has run so far.

ASK: "Name two things Parcel Pigeon might keep in separate Namespaces."

STOP

(Any two of: environments such as staging and production, teams, or apps. Confirm in one line,
then go on.)

SAY: **Retention period** is how long the Service keeps a *closed* Workflow's history before
deleting it. Running Workflows are kept however long they run.

DO (learner):

```bash
temporal operator namespace create --namespace parcel-pigeon-staging --retention 72h
temporal operator namespace list
```

The first prints `Namespace parcel-pigeon-staging successfully registered.` The list shows three:
`default` (`Config.WorkflowExecutionRetentionTtl 24h0m0s`), `temporal-system` (168h; the dev
server's own, ignore it), and `parcel-pigeon-staging` (72h).

(If it says `Namespace "parcel-pigeon-staging" already exists`, they made it before on this dev
server; carry on.)

ASK: "How long would a finished booking in staging be kept, compared with `default`?"

STOP

## Step 4: A booking in the wrong Namespace

SAY: The app reads its Namespace from `TEMPORAL_NAMESPACE` (see `config.ts`); with nothing set,
it's `default`. Check order 1201 is free first (rule 16).

ASK: "You'll book order 1201 with `TEMPORAL_NAMESPACE=parcel-pigeon-staging` set for the client
only, while your Worker still polls `default`. Predict what the client does."

STOP

DO (learner), in a spare terminal in `app/`:

```bash
TEMPORAL_NAMESPACE=parcel-pigeon-staging npm run client -- Bo midtown 1201
```

It prints `Started Workflow delivery-order-1201` and then waits. Leave it waiting. In another
terminal:

```bash
temporal workflow list --namespace parcel-pigeon-staging
temporal workflow list --query "WorkflowId = 'delivery-order-1201'"
```

The first shows `delivery-order-1201` Running; the second (the `default` Namespace) shows no rows.

ASK (skip it if their prediction already said the Worker polls a different Namespace; then ask
what each list showed instead): "Why isn't your Worker picking it up, even though the Task Queue
name is the same?"

STOP

SAY: A Task Queue belongs to a Namespace. `parcel-pigeon` in staging and `parcel-pigeon` in
`default` are two different queues, and the Worker only polls the one in `default`.

ASK: "You'll start a second Worker with `TEMPORAL_NAMESPACE=parcel-pigeon-staging`. Predict what
happens to 1201 and to the waiting client."

STOP

DO (learner): fix it with a second Worker in staging. New terminal, in `app/`:

```bash
TEMPORAL_NAMESPACE=parcel-pigeon-staging npm run worker
```

Its line says `(Namespace "parcel-pigeon-staging")`. It picks the booking up at once, and the
waiting client prints the result about 30 seconds later (the follow-up Timer).

ASK: "What did the waiting client print in the end?"

STOP

Then have them stop the staging Worker (Ctrl+C in its terminal). Takeaway: the Worker, the client,
and the CLI must agree on the Namespace as well as the Task Queue. On Cloud that's the first thing
to check when a booking "isn't being picked up".

## Step 5a: Your Cloud Namespace's address (REQUIRED if Cloud access)

Skip 5a and 5b if `PROGRESS.md` says `Cloud access: not yet`; give them as reading in two lines
and go to Step 6.

SAY: A Cloud Namespace has two names to know:
- The **Namespace ID**, `<namespace>.<account-id>`: their Namespace's name plus their account's
  ID. The code and CLI need the full ID; the short name alone doesn't work.
- The **endpoint**, the gRPC address programs connect to: for API keys, the docs recommend the
  Namespace endpoint, `<namespace>.<account-id>.tmprl.cloud:7233` (the ID, then `.tmprl.cloud:7233`).

DO (learner, read only): sign in at https://cloud.temporal.io and open their Namespace. Its ID is
at the top of the Namespace's page. The endpoint may be shown on the page or behind a button for
connecting; if they can't find it, it's the ID plus `.tmprl.cloud:7233`. The UI may show a
regional endpoint too; this course uses the Namespace endpoint. The UI may also mention
"Projects", a grouping above Namespaces that this course doesn't use.

NO BROWSER: ask whoever administers their account for the Namespace ID; the endpoint follows from it.

ASK: "Paste the Namespace ID and the endpoint (neither is secret). Don't paste anything else from
that page."

STOP

Check the ID has a `.` followed by an account ID, and the endpoint ends in `.tmprl.cloud:7233`.
Record both in `PROGRESS.md`.

## Step 5b: Its settings

SAY (one line): two settings on that Namespace page matter for this course, retention and
authentication.

ASK first, as a prediction, before saying how changes work: "Retention is a Namespace setting. If
someone lowers it from 30 days to 7 today, which period applies to a booking that finished
yesterday?"

STOP

SAY: confirm or correct, quoting their words. A retention change applies to Workflows that close
after it; one already closed keeps the period it closed under. On Cloud it can be set from 1 to 90
days and changed later, and kept histories count toward the account's storage. Authentication is
API keys or certificates, normally one method per Namespace, chosen when it's created (1.1's
checklist).

ASK: "What retention and authentication does your Namespace show?"

NO BROWSER: skip this ASK; the retention question above is the check, and lesson 2.1 reads the
retention from the CLI. Go straight to Step 6.

STOP

Record the retention in `PROGRESS.md`.

## Step 6: One Namespace or three?

ASK: "Parcel Pigeon will have development, staging, and production. One Cloud Namespace for all of
them, or one each? Why?"

STOP

(One each is the usual choice: a bug in staging can't touch production's Workflows, each can have
its own retention and permissions, and a test Worker can't take production's tasks. Accept any
reasoned answer; correct only a real mistake, quoting it.) Give the takeaway: a Namespace is the
unit of isolation, and the place where retention, access, and authentication are set. End with
the rule 15 line.

STOP

## Wrap-up

Update `PROGRESS.md` (check off 1.2 with today's date). Don't mention this in the wrap-up message.

SAY (under 80 words): Cloud keeps histories, Task Queues, and Timers; their Workers still run all
the code, and Cloud stores what passes through. Namespaces separate it all. Next, lesson 2.1: an
API key, and the `temporal` CLI talking to their Cloud Namespace. Tell them to say "start lesson
2.1".

STOP
