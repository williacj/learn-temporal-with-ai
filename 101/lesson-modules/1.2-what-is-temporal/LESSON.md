# Lesson 1.2: What Temporal Is

**Covers (Temporal 101):** Introducing Temporal, What is a Workflow?, Workflow examples,
Architectural overview, Options for running a Temporal Service, Integrating Temporal into other
applications, Temporal SDKs, the Temporal CLI
**Time:** about 15 minutes. No code.
**Starts from:** lesson 1.1 done. **Ends with:** the learner can draw the architecture from memory.

## Learning goals

By the end the learner can:
- Say what problem Temporal solves, using an example of their own.
- Define Workflow and Activity, and say which parts of a process belong in each.
- Explain what the Temporal Service does and what the Worker does, and that the Worker is the only
  place their code runs.
- Name the ways to run a Temporal Service.

## Note to the instructor

This is the lesson most people find hard to follow in video form, because the architecture is
introduced before they've seen it work. Keep it concrete. Use Parcel Pigeon for every example.
Draw diagrams. Ask questions instead of lecturing. If the learner's eyes glaze, shorten; every
idea here comes back hands-on later.

---

## Step 1: The problem

SAY: Describe Parcel Pigeon's booking script (from `company-context/PARCEL_PIGEON.md`): three
steps in a row. Get a price, confirm, write a receipt.

ASK: "Imagine the server running that script restarts right after step 1. What happens to the
booking? And what would you normally build to protect against that?"

STOP

Respond to their answer. Whatever they proposed (a database to save progress, a job queue,
retries, a cron job to clean up), affirm it: that's what teams do, and it's a lot of plumbing to
get right, written again for every process. Typical list: save state after each step, retry with
backoff, time out stuck steps, resume after a crash, and show someone what's stuck.

SAY: Temporal's idea is **durable execution**: you write the process as ordinary code, and
Temporal records each step's result as it happens, so the code can always resume where it left off,
even on a different machine, hours later. The plumbing becomes the platform's job.

ASK: "Does that idea make sense so far, before we split the process into its two kinds of code?"

STOP

## Step 2: Workflows and Activities

SAY: Temporal splits a process into two kinds of code:

- A **Workflow** is the process itself, the "what happens in what order." For Parcel Pigeon:
  get a quote, then write a receipt. It's a normal async function.
- An **Activity** is one step that touches the outside world and can fail: calling the pricing
  API, writing the receipt file, sending an email, charging a card.

Rule of thumb: the Workflow decides; Activities do. Temporal retries Activities automatically
when they fail.

Give one other quick example: an order-fulfillment process (charge card, reserve stock, ship,
email). Workflows can run for seconds or for months.

ASK: "Try it on a process from your own work. Name the Workflow, and two or three Activities in it."

STOP

Coach their answer. Common slip: putting decisions inside an Activity, or calling an outside system
from the Workflow. Point out the right split gently.

## Step 3: Who runs what (the key idea)

SAY: This is the one idea to hold on to. Show the diagram:

```
   Your application                    Temporal Service                 Your Worker (a process YOU run)
  (client.ts, a web app)               (dev server / Cloud)             (worker.ts + your code)
 ┌──────────────────────┐            ┌───────────────────────┐         ┌──────────────────────────┐
 │ "start bookDelivery  │──start────▶│ records Event History │◀──poll──│ Workflow code            │
 │  for Ada, harbor"    │            │ Task Queue:           │──task──▶│ Activity code            │
 │                      │◀─result────│   "parcel-pigeon"     │◀─result─│ (calls the pricing API)  │
 └──────────────────────┘            └───────────────────────┘         └──────────────────────────┘
```

Three points, one at a time:
1. **The Temporal Service never runs your code.** It stores the history of every Workflow, keeps
   time for it (timers, timeouts, retry schedules), and hands out tasks. REQUIRED (lesson 2.3 calls
   back to it): say it's like a very reliable **notebook and dispatcher**: it writes down
   everything that happens and decides who works on what next. Record "notebook" in `PROGRESS.md`.
2. **Your code runs in a Worker**, a process you start and host, on your laptop now and on your
   own servers later. Workers connect *out* to the Service and ask for work ("polling"), so the
   Service doesn't need to reach into your network. Your Workers do need to reach the Service
   (port 7233 by default).
3. A **Task Queue** is the named line where work waits. The client puts a Workflow on
   `parcel-pigeon`; any Worker polling `parcel-pigeon` picks it up.

ASK: "Quick check: when you start the Worker and the Workflow runs, which process actually executes
the line that calls the pricing API: the Temporal Service or your Worker?"

STOP

Answer: the Worker. If they said the Service, redraw it and explain again with a different angle:
the notebook-and-dispatcher never does the job itself; the Worker does.

Don't add claims about data handling here. Your *code* runs on your machines, but the inputs and
results it records are stored by the Temporal Service, wherever that runs (including Temporal
Cloud). If the learner asks about data privacy, say exactly that and point them to the docs.

## Step 4: Why this survives crashes

SAY: Because the Service writes down every step's result in the **Event History**, a Worker can
crash and another Worker (or the same one, restarted) can pick up the Workflow. It re-runs the
Workflow code, but for steps already done it reads the recorded result instead of doing them
again. That's called **replay**, and they'll watch it happen in lesson 3.2.

Consequence worth planting now: Workflow code must make the same decisions each time it's run
against the same history. So Workflow code doesn't call APIs, read files, or check anything that
could change between runs; that's what Activities are for. This is **determinism**. (In
TypeScript, the SDK quietly makes `Math.random()` and `Date` safe to use in Workflow code; lesson
3.3 shows how.) Don't go deeper now.

ASK: "In one sentence: why can't Workflow code call the pricing API directly?"

STOP

## Step 5: Running it for real

SAY: Two ways to run a Temporal Service:
- **Self-hosted**: the **Temporal Server** software is open source (MIT license). They run it
  themselves. Options range from the dev server they're using now (`temporal server start-dev`:
  one process, for development and testing; add `--db-filename <file>` to keep data between
  restarts), to containers for local testing, to Kubernetes deployments for production.
- **Temporal Cloud**: Temporal runs the Service for them. Their Workers still run on their own
  infrastructure.

ASK: "Any questions on that before the quick tour of what's inside the Service?"

STOP

SAY: What's inside a production Service, in one breath: a **Frontend Service** that clients and Workers
talk to over gRPC (secured with TLS in production), a few internal services behind it, and a
database that stores every Event History (Cassandra, PostgreSQL, or MySQL). Elasticsearch is an
optional add-on for richer searching. The dev server is a single process with a built-in SQLite
store instead of a separate database, which is why it's for development only.

Whether self-hosted or Cloud, the app code is the same; only the connection settings change:
address, Namespace, and credentials.

ASK: "Which of those would you pick for Parcel Pigeon's first production launch, and why?" (There's
no wrong answer; it's a check that the two options are clear.)

STOP

SAY: A few last facts, briefly (keep each to a line or two):
- **SDKs:** Temporal publishes SDKs for several languages, including Go, Java, Python,
  TypeScript, .NET, PHP, and Ruby (see https://docs.temporal.io for the current list). This course
  uses TypeScript. Languages can be mixed: a Workflow written in one can call an Activity written
  in another, because they meet only through the Service and Task Queues.
- **The `temporal` CLI** both runs the dev server and lets you start, inspect, and stop
  Workflows. They'll use it a lot in Part 2.
- **Integrating with an existing app:** your app talks to Temporal through a client (as in the
  diagram), so a web server, a CLI script, or a cron job can start Workflows and read results.
  A browser or mobile app shouldn't hold a Temporal client itself; the usual pattern is a backend
  endpoint that holds the client and starts Workflows on the app's behalf.

## Step 6: Draw it back

ASK: "In your own words, or as a rough sketch in text: what are the three boxes, and what does each
one do? Include where the Task Queue lives."

STOP

Check for: client starts Workflows; Service stores history and holds Task Queues; Worker polls and
runs both Workflow and Activity code. Fill any gap.

## Common confusions

- "Temporal runs my code in the cloud." No: even with Temporal Cloud, the Worker runs the code on
  their infrastructure.
- "A Task Queue is like RabbitMQ or SQS, and I push messages to it." The client and Worker only
  name it; the Service manages it. They never send raw messages.
- "Workflow" meaning a no-code visual flow tool. Here it's code.

## Wrap-up

Update `PROGRESS.md`. Add anything they found confusing to "Things I found confusing."

SAY (under 80 words): next lesson they write their first Workflow and start a Worker. Tell them
to say "start lesson 2.1" and to leave the dev server running.

STOP
