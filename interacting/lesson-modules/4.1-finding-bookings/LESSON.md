# Lesson 4.1: Finding Bookings

**Covers (Interacting with Workflows):** Visibility, List Filters, default and custom Search
Attributes, creating a custom Search Attribute with the CLI, setting one when a Workflow starts,
listing Workflows from the CLI and the SDK
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-3-1/`; dev server, courier service, and Worker running.
**Ends at:** `checkpoints/after-4-1/`.

## Learning goals

By the end the learner can:
- Find Workflow Executions with List Filters on default Search Attributes.
- Create a custom Search Attribute and set it when a Workflow starts.
- List Workflows from code, and say what Search Attributes are not for.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-1/`. `bookDelivery` doesn't change in this lesson.
Run `temporal operator search-attribute list` and check that `DeliveryZone` is **not** there yet
(Step 3 depends on it missing). If it is (a repeat run), skip Step 3's break and say why.

## Step 1: The request

SAY: Operations: "Show me every harbor booking that's still waiting." Nobody knows the IDs. The
Temporal Service keeps an index of Workflow Executions for exactly this: **Visibility**. You
search it with a **List Filter**, a SQL-like condition on **Search Attributes**, the indexed
fields of each execution. Some are built in: `WorkflowType`, `WorkflowId`, `ExecutionStatus`,
`StartTime`, and others.

DO (learner): try a few:

```bash
temporal workflow list --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Failed"'
temporal workflow list --query 'WorkflowId STARTS_WITH "delivery-order-622"'
temporal workflow count --query 'WorkflowType = "accountTab" AND ExecutionStatus = "Running"'
```

ASK: "What did each one find?"

STOP

(The first finds 62402 from lesson 2.4, if this dev server has run since then; the second, 62201,
the booking from lesson 2.2 (lesson 2.1 used 621xx);
the third prints `Total:` and the number of running tabs.)

SAY: Operators include `=`, `!=`, `AND`, `OR`, `IN (...)`, `BETWEEN ... AND ...`, and
`STARTS_WITH`. Values go in double quotes, so the whole filter goes in single quotes for the shell.

ASK: "Write a filter for bookings that are Running or Failed, but not account tabs. Try it."

STOP

(One answer: `'ExecutionStatus IN ("Running","Failed") AND WorkflowType != "accountTab"'`.)

## Step 2: From code

SAY: Operations' tool will be a script. `client.workflow.list({ query })` returns the same
results, page by page, to loop over with `for await`.

DO: create `src/find.ts` from `checkpoints/after-4-1/find.ts`, **without the zone** for now: its
loop prints the Workflow ID and status only:

```typescript
  let count = 0;
  for await (const execution of client.workflow.list({ query })) {
    console.log(`${execution.workflowId.padEnd(26)} ${execution.status.name.padEnd(10)}`);
    count += 1;
  }
  console.log(`${count} found`);
```

DO (learner): `npm run find -- 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Completed"'`:
one line per booking and a count. (If TypeScript is new: `for await` loops over results that
arrive asynchronously.)

STOP

## Step 3: A zone label, before it exists (break on purpose)

SAY: There's no built-in "zone." A **custom Search Attribute** adds one: `DeliveryZone`, of type
Keyword (an exact-match string). In SDK 1.27 you declare it once as a typed key, and the client
sets it when it starts the booking.

DO: two edits.

1. A new file `src/searchAttributes.ts`:

```typescript
// Custom Search Attributes: fields you can filter bookings by in List Filters (lesson 4.1).
// Free of Node APIs, so the Workflow, the client scripts, and the tests can all import it.
// Each one must also exist on the Temporal Service: temporal operator search-attribute create.
import { defineSearchAttributeKey, SearchAttributeType } from '@temporalio/common';

// Which zone a booking goes to, set when the booking starts (lesson 4.1).
export const ZONE_KEY = defineSearchAttributeKey('DeliveryZone', SearchAttributeType.KEYWORD);
```

`@temporalio/common` is already in `package.json`; it was added for this lesson.

2. `client.ts`: import `ZONE_KEY`, and add to the `start` options:

```typescript
    // Lesson 4.1: label the booking with its zone, so operations can filter by it.
    typedSearchAttributes: [{ key: ZONE_KEY, value: zone }],
```

SAY: (The older untyped `searchAttributes` option still exists but is deprecated in 1.27.)

ASK: "Nobody has told the Temporal Service about `DeliveryZone` yet. Predict what happens when
you book."

STOP

EXPECT: an error with a stack trace.

DO (learner): `npm run typecheck`, then `npm run client -- Ada harbor 64101`.

Within a couple of seconds: `ServiceError: Failed to start Workflow`, with
`cause: Error: 3 INVALID_ARGUMENT: Namespace default has no mapping defined for search attribute DeliveryZone`.

SAY: The start was refused, so nothing was created; 64101 is still free
(`temporal workflow list --query 'WorkflowId = "delivery-order-64101"'` prints nothing). A custom
Search Attribute must exist on the Temporal Service, with its type, before anything uses it.

STOP

## Step 4: Create it

DO (learner):

```bash
temporal operator search-attribute create --name DeliveryZone --type Keyword
temporal operator search-attribute list
```

`Search attributes have been added`; the list includes `DeliveryZone  Keyword` among the built-in
ones.

ASK: "Could you create a custom attribute named `WorkflowType` to mean something else?"

STOP

DO (learner, to check): `temporal operator search-attribute create --name WorkflowType --type Keyword`
fails: `Search attribute WorkflowType is reserved by system.` Built-in names are taken.

DO (learner): book again, one from the client and one from the CLI:

```bash
npm run client -- Ada harbor 64101
```

(It waits for a delivery Signal; leave it, or Ctrl+C the client: the booking keeps running.)

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-64102 --input '{"customer":"Ben","zone":"uplands"}' --search-attribute 'DeliveryZone="uplands"'
```

STOP

## Step 5: Find them

DO: in `find.ts`, import `ZONE_KEY` and print the zone too, as in `checkpoints/after-4-1/find.ts`:

```typescript
    const zone = execution.typedSearchAttributes.get(ZONE_KEY) ?? '-';
    console.log(`${execution.workflowId.padEnd(26)} ${execution.status.name.padEnd(10)} zone=${zone}`);
```

ASK: "Three searches: harbor bookings; harbor or uplands bookings that are still running; and
uplands bookings from the CLI. How many results from each?"

STOP

DO (learner):

```bash
npm run find -- 'DeliveryZone = "harbor"'
npm run find -- 'DeliveryZone IN ("harbor","uplands") AND ExecutionStatus = "Running"'
temporal workflow list --query 'DeliveryZone = "uplands"'
```

The first: `delivery-order-64101  RUNNING  zone=harbor` and `1 found`. The second: 2 found. The
third: 64102. Older bookings have no zone; they print `zone=-` in other searches.

SAY: On the dev server a new booking showed up in these searches within about a second. On a
production cluster Visibility can lag a little behind; it's an index, updated after the fact.

STOP

## Step 6: What Search Attributes are for

SAY: Two rules. First, Search Attribute values are stored and indexed unencrypted, even if you
encrypt payloads, so never put customer names or other personal data in them: a zone is fine.
Second, they're for finding executions from outside, not for logic inside the Workflow; the
Workflow keeps its own state in variables (and shares it with a Query, as in lesson 3.1).

ASK: "Support asked to search bookings by customer name. Would you add `CustomerName` as a Search
Attribute? Why or why not?"

STOP

## Step 7: In the Web UI

DO (learner): open http://localhost:8233, the Workflows list, and type
`DeliveryZone = "harbor"` into the filter box. They can also add `DeliveryZone` as a column.

NO BROWSER: the same filter with `npm run find -- 'DeliveryZone = "harbor"'` (already run in
this lesson) is the CLI path.

STOP

## Step 8: The test

ASK: "Only the client sets `DeliveryZone`; the Workflow doesn't. Will the Workflow tests still
pass, even though the test server has never heard of `DeliveryZone`?"

STOP

DO (learner): `npm test`: `8 passing`, `1 pending`. The tests start Workflows without
Search Attributes, so nothing asks for one.

SAY: Next lesson the Workflow itself will set one, and then a test server that doesn't know the
attribute would leave the test hanging. So register both of the course's attributes on the test
server now.

DO: update `workflows.test.ts` as in `checkpoints/after-4-1/workflows.test.ts` (in **You drive**
mode, copy it; two turns, as `AGENTS.md` says). What's new: a `createTestEnv()` helper creates the
time-skipping environment, then calls
`env.connection.operatorService.addSearchAttributes(...)` with `DeliveryZone` and
`DeliveryStage` as Keyword; both test groups use it.

DO (learner): `npm test`: `8 passing`, `1 pending`.

STOP

(Instructor only, don't say it: bookings 64101 and 64102 can keep waiting; lesson 4.2 clears
them.)

## Wrap-up

Compare `app/src/` with `checkpoints/after-4-1/`.
Do this silently: mention it only if something differs, and fix that before the wrap-up
message.

Update `PROGRESS.md` (check off 4.1 with today's date).
Don't mention either in the wrap-up message.

SAY (under 80 words): List Filters search the Visibility index by Search Attributes; a custom one
must be created on the Service first, then set at start with `typedSearchAttributes`. Next, lesson
4.2: the booking keeps a stage attribute up to date itself, and a dev server restart shows what
"in memory" means. Say "start lesson 4.2".

STOP
