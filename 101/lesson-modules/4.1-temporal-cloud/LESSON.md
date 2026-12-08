# Lesson 4.1 (optional): Running on Temporal Cloud

**Covers:** Beyond Temporal 101: connecting the finished app to Temporal Cloud (Namespace, endpoint,
API key, TLS), keeping secrets out of code, and confirming where things ran.
**Time:** about 15 minutes, plus however long Cloud sign-up takes.
**Starts from:** `checkpoints/after-3-3/`; dev server, Worker, and courier service running.
**Ends at:** `checkpoints/after-4-1/`. The app runs against the local dev server *or* Temporal
Cloud, chosen by environment variables.

## Learning goals

By the end the learner can:
- Say which parts of the app change when moving to Temporal Cloud (only connection settings) and
  which don't (Workflows, Activities, the Worker's job).
- Connect a Worker and a client to a Cloud Namespace with an API key, without putting the key in
  code, in the chat, or in shell history.
- Show where each piece of a booking ran: the Workflow's history in Cloud, the courier call and the
  receipt on their own machine.

## Note to the instructor

This lesson is optional and goes beyond Temporal 101. It needs a Temporal Cloud account the
learner can create Namespaces and API keys in. The course can't create one for them.

Accuracy rules matter more than usual here, because Cloud details change:
- Don't state pricing, free-tier or trial terms, limits, regions, or security and compliance
  details. Point to https://docs.temporal.io/cloud.
- Don't describe exact Cloud UI menus or button names. Say "the Namespace's page in the Cloud UI"
  and let the learner report what they see.
- Never ask for, accept, or repeat the API key. If the learner pastes one into the chat anyway,
  tell them plainly to revoke it in the Cloud UI and create a new one, because the chat transcript
  now contains it. Then go on with the new key.
- Data handling (from `AGENTS.md`): the Worker runs their code on their machines, but
  Workflow inputs, Activity results, and Event Histories are stored by Temporal Cloud.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-3/`. If they already made the Cloud changes in some
other way, compare with `checkpoints/after-4-1/` and skip ahead as needed.

Learners often start this lesson in a later session, after stopping everything at the end of 3.4.
Check what's running (`temporal workflow list` succeeds only if the dev server is up;
`curl "http://localhost:4545/quote?zone=harbor"` checks the courier service). If anything is
stopped, ask them to start it in its own terminal, as in earlier lessons: `temporal server
start-dev`, then `npm run courier` and `npm run worker` in `app/`. The dev server's earlier runs
are gone after a restart; that's expected.

ASK: "Do you have a Temporal Cloud account you can sign in to?"

STOP

If not: point them to https://temporal.io/cloud and https://docs.temporal.io/cloud to sign up,
and say the lesson waits until they're in. Don't describe the sign-up terms.

## Step 1: What changes, and what doesn't

SAY: If `PROGRESS.md` or this conversation has the "notebook and dispatcher" image from lesson 1.2,
call back to it: Temporal Cloud is the same notebook and dispatcher, run by Temporal instead of
by `temporal server start-dev`. Their Worker is still a process they run.

ASK: "Before we touch anything: which files in `app/src/` do you think have to change to move
Parcel Pigeon onto Cloud, and which stay exactly the same?"

STOP

Answer: only the connection settings change: `config.ts`, plus the connection code in `worker.ts`
and `client.ts`. `workflows.ts`, `activities.ts`, and `shared.ts` don't change at all. The Task
Queue name stays `parcel-pigeon`. If they predicted that Workflow code changes, quote their words
and explain: Workflow code never knows which Temporal Service it's talking to.

## Step 2: Three things from Cloud

SAY: To connect, the Worker and client need three things. They get all three from the Cloud UI:

1. **A Namespace.** Have them create one (suggest `parcel-pigeon`). Its full **Namespace ID** adds
   their account ID, like `parcel-pigeon.a1b2c`. The code needs the full ID, not just the name.
2. **An endpoint** (address and port). The Namespace's page in the Cloud UI shows the endpoint(s)
   to use. The Namespace endpoint looks like `parcel-pigeon.a1b2c.tmprl.cloud:7233`. The Cloud
   UI may also show a regional endpoint for API-key connections. Use what the UI and
   https://docs.temporal.io/cloud say for API keys; if one fails to authenticate, try the other.
   (In this course's first Cloud run, in December 2026, the Namespace endpoint worked with an API
   key. Treat that as one data point, not a rule.)
3. **An API key**, created in the Cloud UI, with access to that Namespace. Make sure the Namespace
   accepts API-key authentication; the Cloud UI shows how it authenticates. (Cloud also supports
   mTLS certificates; this lesson uses API keys because they're simpler to set up.)

SAY, firmly: the API key is a password. Keep it somewhere safe (a password manager), and **don't
paste it into this chat**. The learner will type it straight into their own terminal.

ASK: "Tell me your Namespace ID and the endpoint you plan to use. Not the key!"

STOP

Check that the Namespace ID has the `.accountId` suffix and that the endpoint ends in `:7233`.
Record the Namespace ID and endpoint in `PROGRESS.md` (they're not secret). Never record the key.

## Step 3: Connection settings from the environment

SAY: `config.ts` already reads `TEMPORAL_ADDRESS` from the environment, with a local default. The
plan: read the Namespace and API key the same way, so one codebase runs locally with nothing set
and on Cloud with three variables set. The secret never enters the code.

DO (learner; in **I drive** mode, you make the edits after saying what it's changing):

In `app/src/config.ts`, add at the end of the file:

```typescript
export const TEMPORAL_NAMESPACE = process.env.TEMPORAL_NAMESPACE ?? 'default';
// Set only when connecting with an API key. Never commit it or paste it into a chat.
export const TEMPORAL_API_KEY = process.env.TEMPORAL_API_KEY;
```

In `app/src/worker.ts`, import both, then change the connection and the Namespace. Three
replacements; `// ...` stands for lines that stay as they are:
- `import { TEMPORAL_ADDRESS } from './config';` becomes the three-name import;
- `const connection = await NativeConnection.connect({ address: TEMPORAL_ADDRESS });` becomes the
  multi-line `connect` call;
- `namespace: 'default',` becomes `namespace: TEMPORAL_NAMESPACE,`.

```typescript
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
// ...
  const connection = await NativeConnection.connect({
    address: TEMPORAL_ADDRESS,
    // Temporal Cloud requires TLS; the local dev server doesn't use it.
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
// ...
      namespace: TEMPORAL_NAMESPACE,
```

Also have them add the Namespace to the Worker's startup line, so they can see where it connected:
replace the ``console.log(`Worker polling task queue ...`);`` line with:

```typescript
    console.log(
      `Worker polling task queue "${worker.options.taskQueue}" on ${TEMPORAL_ADDRESS} (Namespace "${TEMPORAL_NAMESPACE}"). Ctrl+C to stop.`,
    );
```

In `app/src/client.ts`, make the same changes. Three replacements; `// ...` stands for lines that
stay as they are:
- `import { TEMPORAL_ADDRESS } from './config';` becomes the three-name import;
- `const connection = await Connection.connect({ address: TEMPORAL_ADDRESS });` becomes the
  multi-line `connect` call;
- `const client = new Client({ connection });` becomes the line with `namespace`.

```typescript
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
// ...
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE });
```

Explain only these, now:
- `tls: Boolean(TEMPORAL_API_KEY)`: TLS (encryption on the connection) on when a key is set, off
  for the local dev server, which doesn't use TLS.
- `namespace`: the Worker and the client must both use the full Namespace ID, just as both must use
  the same Task Queue name. A Worker polling in one Namespace never sees Workflows started in
  another.

ASK: "Tell me when all three files are saved and I'll check them."

STOP

Read the files, compare with `checkpoints/after-4-1/`, and run `npm run typecheck`.

## Step 4: Prove nothing broke locally

ASK: "None of the new variables are set yet. Predict: if you restart the Worker now and book a
delivery, where does it run?"

STOP

DO (learner): restart the Worker (Ctrl+C, `npm run worker`), then `npm run client -- Ada harbor`.

The startup line shows `on localhost:7233 (Namespace "default")`, and the booking completes as
before. SAY: The defaults kept the local setup working, so the same code can go to production
without breaking anyone's local development.

## Step 5: Point the Worker at Cloud

SAY: Now set the three variables, **in the Worker's terminal only**. Environment variables belong
to one terminal session, which is what makes this switch safe: other terminals stay local.

DO (learner): stop the local Worker (Ctrl+C). Keep the courier service running; the Worker still
calls it on their machine. In the Worker terminal, from `app/`:

On macOS's default shell (zsh):

```bash
export TEMPORAL_ADDRESS=<your endpoint>:7233
export TEMPORAL_NAMESPACE=<your Namespace ID>
read -s "TEMPORAL_API_KEY?API key: " && export TEMPORAL_API_KEY
npm run worker
```

In bash, the `read` line is: `read -s -p "API key: " TEMPORAL_API_KEY && export TEMPORAL_API_KEY`.

Tell them to run the `read` line on its own and enter the key before running the next line. If
several lines are pasted at once, some shells (such as the older bash that ships with macOS) feed
the next pasted line to `read` as the key.

SAY: `read -s` asks for the key without showing it, so it doesn't appear on screen or in shell
history. Typing `export TEMPORAL_API_KEY=...` directly would leave the key in shell history.

EXPECT: tell them before they run it:
- In zsh, a `%` may appear right after `API key:`. That's zsh marking a line with no newline,
  because `read -s` hid what they typed. It's not an error.
- `RUNNING` on its own doesn't prove the key works. Authentication errors can show up a moment
  later, while the Worker polls, as errors in the Worker terminal. Watch it for a few seconds.

ASK: "What does the Worker's startup line say, and do any errors follow?"

STOP

Check: `on <their endpoint> (Namespace "<their Namespace ID>")` and `state: 'RUNNING'`.

If errors appear: an auth or permission error usually means the wrong endpoint for API keys, a key
that can't access the Namespace, a Namespace that doesn't accept API keys, or a mistyped key (ask
them to run the `read` line again). Also check that `TEMPORAL_API_KEY` isn't empty
(`[ -n "$TEMPORAL_API_KEY" ] && echo set`, which doesn't print the key): if it's empty, the code
turns TLS off and sends no key. Don't guess further; point them to https://docs.temporal.io/cloud.

## Step 6: Book a delivery through Cloud

ASK: "Your Worker is connected to Cloud, and the courier service runs on your laptop. Predict:
when you book a delivery, which machine calls the courier service, and where does the receipt
file appear?"

STOP

Answer: their Worker calls the courier service, and the receipt is written on their machine. Cloud
never calls `localhost:4545` and never touches their files. It holds the history and hands out
tasks; the Worker does the work (lesson 1.2).

DO (learner): in a spare terminal, from `app/`, set the same three variables (both `export` lines
and the `read` line), then:

```bash
npm run client -- Ada harbor
```

They should see the usual `Result: Ada, your parcel to harbor costs $8.00 ...`, and a new receipt
in `app/receipts/`.

## Step 7: Where did it run?

SAY: Check that it really ran on Cloud, and not on the local dev server that's still running.

DO (learner): find the Workflow in the Cloud UI, in their Namespace's Workflows list. Open it and
look at its Event History: the same 17 events as the last booking in lesson 3.3.

NO BROWSER: in the terminal where the three variables are set, run
`temporal workflow show --workflow-id <ID>`. The `temporal` CLI reads `TEMPORAL_ADDRESS`,
`TEMPORAL_NAMESPACE`, and `TEMPORAL_API_KEY` from the environment too, and turns on TLS when an
API key is set, so in that terminal the CLI talks to Cloud.

Then check that the run is *not* on the local dev server. You may run this yourself from this
session, but first confirm this session isn't pointed at Cloud (it would be if this AI tool was
started from a terminal with the variables set):
`[ -n "$TEMPORAL_API_KEY" ] && echo set || echo unset; echo "$TEMPORAL_ADDRESS"`, which never
prints the key. Go on only if it prints `unset` and the address is empty or local; otherwise ask
the learner to run the command below in a fresh terminal instead:

```bash
temporal workflow list --query "WorkflowId = '<ID>'"
```

It prints nothing: that Workflow isn't on the local server.

SAY: The `temporal` CLI reads the same three variables, and turns on TLS when an API key is set.
So which Temporal Service a command talks to depends on the terminal you type it in.

ASK: "Predict: if you run `temporal workflow list --limit 3` in the client terminal (variables set)
and again in a fresh terminal (none set), will the two lists match?"

STOP

DO (learner): run `temporal workflow list --limit 3` in both. Use the client terminal, not the
Worker's, which is busy running the Worker; any terminal with all three variables set works.

They don't match. The client terminal lists the Cloud booking; the fresh terminal lists only the
local one from Step 4 (and anything older on the dev server). If the client terminal shows only
local runs, its variables aren't set: have them run the two `export` lines and the `read` line again.

SAY: That's the trap. The `temporal` command doesn't remember where you used it last; every time it
runs, it looks at the terminal it's in. No variables set: it talks to the local dev server. All
three set: it talks to Cloud. So `temporal workflow terminate --workflow-id X` stops the Workflow
on whichever Temporal Service that terminal points to. The risk is thinking you're cleaning up a
local test run when you're actually stopping something on Cloud. Before running a command that
changes something, check which terminal you're in.

## Step 8: Same durability, different Service (optional, short)

Offer this only if the learner wants it; it repeats lesson 3.2's Exercise 3 on Cloud.

DO (learner): stop the courier service, book `npm run client -- Eve midtown` (with the Cloud
variables set), stop the Cloud-connected Worker, then start the courier service and the Worker
again (with the variables set in the Worker's terminal).

ASK beforehand: "Will this behave any differently from lesson 3.2?"

STOP

Answer: no. The booking finishes within about 10 seconds of the Worker coming back. Before
describing what happened, check the history in the Cloud UI or with `temporal workflow show` in a
Cloud-configured terminal (`AGENTS.md` rule 9).

## Step 9: What production adds

SAY, briefly (one line each, no product claims beyond these):
- **Secrets:** in production the API key comes from a secrets manager or the platform's secret
  store, not a shell `read`. The code doesn't change, because it already reads the environment.
- **Namespaces per environment:** separate Namespaces for dev, staging, and production (lesson
  2.3), each with its own key.
- **Workers are still yours:** they run wherever the courier service and receipt storage are
  reachable: containers, VMs, Kubernetes.
- **Data:** Workflow inputs, Activity results, and Event Histories are stored by Temporal Cloud.
  For sensitive data, look at the Payload Codec mentioned in lesson 2.1 and the docs.
- Everything else (regions, pricing, limits, key rotation): https://docs.temporal.io/cloud.

ASK: "Anything you'd want to check in the docs before running Parcel Pigeon this way for real?"

STOP

## Common confusions

- "Do I deploy my code to Temporal Cloud?" No. Cloud runs the Temporal Service only. The Worker,
  with all the Workflow and Activity code, runs on their infrastructure.
- "The Worker says RUNNING, so the key works." Not necessarily. Auth errors can appear once it
  polls. Run a Workflow end to end to be sure.
- "My local CLI commands stopped showing my Workflows." They're probably in a terminal with the
  Cloud variables set, so the CLI is talking to Cloud. Open a fresh terminal, or run
  `unset TEMPORAL_ADDRESS TEMPORAL_NAMESPACE TEMPORAL_API_KEY`.
- "I used the short Namespace name (`parcel-pigeon`)." Cloud needs the full Namespace ID with the
  account suffix.

## Wrap-up

Update `PROGRESS.md` (lesson 4.1 done, Namespace ID and endpoint; never the key).

If `PROGRESS.md` says they skipped lesson 3.4's list of next steps to come here, give that list
first: the courses, docs, samples, and community links and the Signals project idea from lesson
3.4's Step 3b. Introduce it simply as next steps; don't mention that they skipped it.

ASK: "Anything on that list you'd like to know more about?"

STOP

If `PROGRESS.md` says they also skipped lesson 3.4's feedback question, ask it now:

ASK: "What was the most useful moment in this course, and what was still hard to follow? If you'd
like, I can write that up as feedback you can post on the course's repository."

STOP

SAY (under 80 words): their app now runs on Temporal Cloud or locally, chosen by three environment
variables, with no change to Workflow or Activity code. To go back to local, close the Cloud
terminals or `unset` the three variables. Remind them to stop the processes (Ctrl+C in the Worker,
courier service, and dev server terminals) and that `CHEATSHEET.md` stays as their reference.

STOP
