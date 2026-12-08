# Lesson 3.1: Activities

**Covers (Temporal 101):** What are Activities?, Registering Activities, Executing Activities,
Using appropriate timeouts
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-2-4/`, dev server and Worker running.
**Ends at:** `checkpoints/after-3-1/`.

## Learning goals

By the end the learner can:
- Say why calls to outside systems belong in Activities, and show what happens if they don't.
- Write an Activity, register it with the Worker, and call it from a Workflow.
- Set a Start-To-Close Timeout and explain what it limits.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-4/`.

## Step 1: Meet the courier service

SAY: Parcel Pigeon's pricing comes from the courier team's service. Show its one endpoint (from
`company-context/PARCEL_PIGEON.md`).

DO (learner): open a **third terminal**, `cd app`, and run:

```bash
npm run courier
```

Then (you may run this yourself):

```bash
curl "http://localhost:4545/quote?zone=harbor"
```

Expect `{"zone":"harbor","price":"$8.00","eta":"30 minutes"}`.

SAY: Their terminals now: (1) dev server, (2) Worker, (3) courier service.

## Step 2: Why not just call it from the Workflow?

ASK: "The obvious move is to `fetch` the quote right inside the Workflow function. Based on lesson
1.2, what do you think will happen if we try?"

STOP

SAY: Let's find out; it takes two minutes and it's worth seeing. Add a throwaway Workflow to the
bottom of `workflows.ts` (you may add it yourself in either mode; say you're doing it):

```typescript
export async function quoteInWorkflow(): Promise<string> {
  const response = await fetch('http://localhost:4545/quote?zone=harbor');
  return await response.text();
}
```

EXPECT: tell them before they run it: the Worker terminal will print a `[WARN] Workflow failed`
block with a long error dump. Despite that wording, it means the Worker's *turn* running the code
failed (the Workflow Task), not the Workflow; they'll check the real status themselves. To see
status, use `temporal workflow list` or the Web UI; `describe` doesn't show status for a running
Workflow.

DO (learner): restart the Worker, then run:

```bash
temporal workflow start --type quoteInWorkflow --task-queue parcel-pigeon --workflow-id quote-test
```

Then look at it in the Web UI, or run `temporal workflow list` (for the status) and
`temporal workflow show --workflow-id quote-test` (for the history).

ASK: "What's the status, and what do you see in the history and the Worker terminal?"

STOP

What happens: the Worker terminal shows `ReferenceError: fetch is not defined`, and the history
shows `WorkflowTaskFailed`. But the Workflow's status is still **Running**, not Failed.

SAY: Two lessons in one:
1. The Workflow sandbox doesn't even offer `fetch`. Workflow code can't do I/O, by design, because
   replay would re-send the request every time the Workflow is rebuilt.
2. An error like this one fails the Workflow *Task*, not the Workflow. Temporal keeps retrying the
   task, waiting for you to deploy a fix, so in-flight bookings aren't lost to a bad deploy.
   (Certain kinds of error do fail the whole Workflow; lesson 3.2 shows which. Don't explain
   them here.)

Clean up, now, before moving on:
1. Terminate the test Workflow: `temporal workflow terminate --workflow-id quote-test`
2. Delete `quoteInWorkflow` from `workflows.ts`. In **You drive** mode the learner deletes it; in
   **I drive** mode you delete it in this same turn.
3. Read `workflows.ts` back and confirm the function is gone before continuing.

## Step 3: Write the Activity

SAY: An **Activity** is a normal function that runs on the Worker *outside* the sandbox, so it can
do anything: network, files, databases. Temporal records its result in the Event History and
retries it if it fails.

DO (learner): first add the types to the bottom of `app/src/shared.ts`:

```typescript
export interface DeliveryRequest {
  customer: string;
  zone: string;
}

export interface Quote {
  zone: string;
  price: string;
  eta: string;
}
```

Then create `app/src/activities.ts`:

```typescript
import { COURIER_URL } from './config';
import type { Quote } from './shared';

export async function getQuote(zone: string): Promise<Quote> {
  const response = await fetch(`${COURIER_URL}/quote?zone=${encodeURIComponent(zone)}`);
  if (!response.ok) {
    throw new Error(`Courier service returned HTTP ${response.status}`);
  }
  return (await response.json()) as Quote;
}
```

Point out: nothing Temporal-specific here either. It throws on a bad response; Temporal will treat
the throw as a failed attempt (that's lesson 3.2). It imports `config.ts`, which is fine, because
Activities aren't sandboxed.

ASK: "Tell me when both files are saved."

STOP

Check both files.

## Step 4a: The proxy idea (no code yet)

SAY: The Workflow can't import the Activity and call it directly; that would run it inside the
sandbox. Instead it asks Temporal for a **proxy**: a stand-in function with the same name and
types. Calling it doesn't run the Activity; it asks the Service to schedule it, and waits for the
result. Keep this turn to that one idea. (The precise mechanics, called Commands, come in 3.3.)

ASK: "In your own words: when the Workflow calls the proxy `getQuote`, where does the real
`getQuote` end up running?"

STOP

Answer: on a Worker, as an Activity Task, outside the sandbox.

## Step 4b: The code

DO (learner): replace `app/src/workflows.ts` with this (keeping their new greeting):

```typescript
import { proxyActivities } from '@temporalio/workflow';
import type * as activities from './activities';
import type { DeliveryRequest } from './shared';

const { getQuote } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 seconds',
});

export async function greetCustomer(name: string): Promise<string> {
  return `Hello, ${name}! Thanks for flying with Parcel Pigeon.`;
}

export async function bookDelivery(request: DeliveryRequest): Promise<string> {
  const quote = await getQuote(request.zone);
  return `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
}
```

In this turn, explain only the two TypeScript pieces:
- `import type * as activities`: the Workflow imports only the Activity's *types*, so the real code
  never gets bundled into the sandbox.
- `proxyActivities<typeof activities>(...)`: the part in angle brackets is a *type argument*. It
  tells `proxyActivities` "make stand-ins shaped like the functions in `activities`," which is how
  `getQuote` gets type checking. Read it inside-out: `typeof activities` is "the types of
  everything in activities.ts." (Explain this even if they don't ask when `PROGRESS.md` says
  TypeScript is new to them.)

ASK: "Saved? Tell me and I'll check it, then we'll look at the timeout line."

STOP

Read the file and run `npm run typecheck`.

## Step 4c: The timeout and the parameter

SAY:
- `startToCloseTimeout`: the longest **one attempt** may take. If `getQuote` hangs for more than 5
  seconds, Temporal counts that attempt as failed and tries again. Temporal requires an Activity to
  have this or a Schedule-To-Close Timeout (a limit on all attempts together); without one, a hung
  call could wait forever. Pick a value a bit above the *slowest* successful call you expect, not
  the typical one; otherwise slow-but-fine calls get cut off and retried. It's also how Temporal
  notices a Worker that crashed mid-Activity (lesson 3.2).
- `bookDelivery` takes one object, not two strings. Using a single object parameter makes it easy
  to add fields later without changing the Workflow's signature.

ASK: "If `getQuote` normally answers in 200 ms but sometimes takes 3 seconds on a busy day, is 5
seconds a sensible timeout?"

STOP

## Step 5: Register and run

SAY: The Worker must also know about the Activity, so it can run it when the Service asks.

DO (learner): in `app/src/worker.ts`, add the import below the other imports, and the
`activities` option on a new line after `workflowsPath: require.resolve('./workflows'),` (here
`// ...` stands for lines that stay as they are):

```typescript
import * as activities from './activities';
// ...
      workflowsPath: require.resolve('./workflows'),
      activities,
```

And in `app/src/client.ts`, switch to the new Workflow. Show the changed lines, or offer to copy
`client.ts` from `checkpoints/after-3-1/`. Three replacements; `// ...` stands for lines that stay
as they are (the connection and `const client` lines, and the two `console.log` lines):
- `import { greetCustomer } from './workflows';` becomes the `bookDelivery` import;
- `const [name = 'Ada'] = process.argv.slice(2);` becomes the `customer`/`zone` line;
- the whole `client.workflow.start(greetCustomer, { ... });` call becomes the new one.

```typescript
import { bookDelivery } from './workflows';
// ...
  const [customer = 'Ada', zone = 'harbor'] = process.argv.slice(2);
// ...
  const handle = await client.workflow.start(bookDelivery, {
    taskQueue: TASK_QUEUE,
    workflowId: `delivery-${customer.toLowerCase()}-${Date.now()}`,
    args: [{ customer, zone }],
  });
```

Run `npm run typecheck` (you may run it) and fix errors together.

DO (learner): restart the Worker, then:

```bash
npm run client -- Ada harbor
```

Expect: `Result: Ada, your parcel to harbor costs $8.00 and arrives in about 30 minutes.` The
courier terminal logs the request.

## Step 6: Read the new history

DO (learner): open this run in the Web UI.

ASK: "Compared with the five events of `greetCustomer`, what's new?"

STOP

They should find `ActivityTaskScheduled`, `ActivityTaskStarted`, `ActivityTaskCompleted` (with the
quote as its result), and a *second* Workflow Task. Walk the story: the first Workflow Task ran
the code up to `await getQuote(...)` and stopped there, scheduling the Activity; the Worker ran
the Activity; the second Workflow Task resumed the code with the quote and finished.

SAY: That pause point is everything. The quote is now in the history. If the Worker crashed right
after the Activity, a new Worker would never call the courier service again for this booking; it
would read the quote from the history. They'll see that in 3.2.

## Common confusions

- "Can I call `getQuote` directly in the Workflow if I import it?" It would run inside the sandbox
  and fail just like `fetch` did. Always go through `proxyActivities`.
- "Is the timeout for the whole booking?" No, for one attempt of one Activity.

## Wrap-up

Update `PROGRESS.md`. Next: break things on purpose. Say "start lesson 3.2". Keep all three
terminals running.

STOP
