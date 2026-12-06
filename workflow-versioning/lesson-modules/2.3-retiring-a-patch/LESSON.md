# Lesson 2.3: Retiring a Patch

**Covers (Versioning Workflows):** The three-step patch lifecycle (patch, deprecate, remove),
finding Workflows by version with the `TemporalChangeVersion` search attribute, `deprecatePatch()`,
retiring saved histories, Queries on closed executions
**Time:** about 30 minutes
**Starts from:** `checkpoints/after-2-2/`, with `app/histories/delivery-order-1201.json` and
`delivery-order-2203.json`; dev server, courier service, and one Worker running.
**Ends at:** `checkpoints/after-2-3/` (no patch call; the courier is always assigned), with
`app/histories/delivery-order-2302.json`, and 1201 and 2203 moved to `app/histories/retired/`.

## Learning goals

By the end the learner can:
- Find running executions by which patches they recorded.
- Deprecate a patch, then remove it, each at the right time, and say what breaks if it's early.
- Keep the saved histories in step with the versions the code supports.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-2/`. Check `app/histories/` holds
`delivery-order-1201.json` and `delivery-order-2203.json` (offer to copy missing ones from
`checkpoints/histories/`). One Worker running.

## Step 1: The lifecycle

SAY: A patch is temporary. Three steps, each waiting for the executions the next step can't
handle to be gone:
1. **Patch**: `if (patched(id))` with both paths (lesson 2.2).
2. **Deprecate**: once no running execution needs the old path, drop it and leave
   `deprecatePatch(id)` in its place.
3. **Remove**: once no execution that recorded a non-deprecated marker can be replayed any more, delete
   `deprecatePatch` too.

The lead's rule: every patch gets cleaned up. This lesson does both steps for `assign-courier`.

ASK: "Which of the three steps is `assign-courier` at right now?"

STOP

(Step 1, patch: the code still has both paths.)

## Step 2: Who is on which version? (REQUIRED)

DO (learner): deploy routine steps 1 to 3, so one patched booking is in flight for later:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2301 --input '{"customer":"Ada","zone":"harbor"}'
```

Wait for `Receipt written`, then Ctrl+C the Worker. Leave it stopped: these queries don't need it.

DO (learner):

```bash
temporal workflow list --query 'TemporalChangeVersion = "assign-courier"'
```

It lists 2301 (Running) and, if the dev server kept lesson 2.2's bookings, 2203 (Completed):
every booking that took the new path.

ASK: "The deprecate step needs no running booking on the *old* path. How many do you expect?"

STOP

```bash
temporal workflow count --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running" AND (TemporalChangeVersion IS NULL OR TemporalChangeVersion != "assign-courier")'
```

`Total: 0`. SAY: The filter reads "has no patch IDs at all, or none of them is `assign-courier`".
With one patch in the app, `IS NULL` alone would do; but the attribute lists *every* patch an
execution took, so once there are several, a booking that took only an older patch isn't NULL,
and only the `!=` half catches it. It errs on the safe side: a booking that hasn't *reached* the
patch yet is counted too.

Web UI: the same filters work in the Workflows page's search box, and a Workflow's page shows its
search attributes. NO BROWSER: the commands above, and
`temporal workflow describe --workflow-id delivery-order-2301` shows `TemporalChangeVersion` in
its `SearchAttributes` line.

## Step 3: Deprecate

DO: in `workflows.ts`, import `deprecatePatch` instead of `patched`, and replace the `let
confirmation` line, the lesson 2.2 comment, and the `if (patched(...)) { ... }` block with:

```typescript
  // Lesson 2.3: every booking still running started after the patch, so the old path is gone.
  deprecatePatch('assign-courier');
  const courier = await assignCourier({ workflowId: workflowInfo().workflowId, zone: quote.zone });
  const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}. Courier: ${courier}.`;
```

SAY: `deprecatePatch` still records a marker for new bookings (marked deprecated) and accepts the
markers in patched-era histories, but there's no old path any more.

ASK: "Two saved histories: 1201 (before the patch) and 2203 (patched era). Which will replay on
this code?"

STOP

DO (learner): `npm run typecheck`, `npm test`.

EXPECT: one failure with a long message.

**7 passing, 1 failing**: `Activity type of scheduled event 'writeReceipt' does not match activity
type of activity command 'assignCourier'`. That's 1201: the old path is gone. The message doesn't
say which file failed, and this test stops at the first failure, so 2203 may not have been tried.
(Lesson 3.1 fixes both.)

SAY: 1201 records a version this code no longer supports, and Step 2's count said no booking on
it is running. So retire its history rather than delete it:

```bash
mkdir -p histories/retired
mv histories/delivery-order-1201.json histories/retired/
npm test
```

Check: **8 passing**: 2203 replays on the deprecated code. (The test reads only the top level of
`histories/`.)

## Step 4: Deploy the deprecation

ASK: "2301 started on the patched code and is waiting. What happens to it on this Worker?"

STOP

(It completes: `deprecatePatch` accepts the non-deprecated marker in its history, and the path
after the marker is the one 2301 took.)

DO (learner): note the time first, then deploy:

```bash
date -u +%Y-%m-%dT%H:%M:%SZ
npm run worker
```

EXPECT: if 2301's Timer already fired, it completes within a second or two of the Worker
starting. Either way it completes fine: its patched-era marker is accepted.

DO (learner): start one booking on the deprecated code and look at its marker:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2302 --input '{"customer":"Dee","zone":"harbor"}'
temporal workflow show --workflow-id delivery-order-2302 --detailed | grep -B2 -A8 MarkerRecorded
```

Event 11 is `MarkerRecorded` with `details.patch-data[0].deprecated: true`. And
`temporal workflow describe --workflow-id delivery-order-2302 | grep -o 'TemporalChangeVersion.*'`
shows `["assign-courier"]` on it too.

ASK: "Removing the patch will break histories with a non-deprecated marker. Can the search
attribute tell you when those bookings are gone?"

STOP

SAY: No: deprecated-era bookings carry the same attribute. What separates them is when they
started. The bookings to wait for are those started before the time they just noted:

```bash
temporal workflow count --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running" AND StartTime < "<the time you noted>"'
```

`Total: 0` once 2301 has completed (1 while it's still waiting). The time must be in the format
`date -u` printed; a time with a space instead of `T` is rejected with `unable to parse datetime`.

DO (learner): once 2302 has completed (a minute after it started; don't guess how long ago that
was: the Worker's `Booking complete` line for it is the signal), save its history:

```bash
temporal workflow show --workflow-id delivery-order-2302 --output json > histories/delivery-order-2302.json
```

## Step 5: Remove

DO: in `workflows.ts`, delete the `deprecatePatch('assign-courier');` line, its comment, and the
`deprecatePatch` import. What's left is the plain change from lesson 2.2's Step 1.

ASK: "`histories/` holds 2203 (patched era) and 2302 (deprecated era). Which pass now?"

STOP

EXPECT: one failure with a long message, preceded by a colored core `WARN ... Failing workflow
task`.

DO (learner): `npm run typecheck`, `npm test`.

**7 passing, 1 failing**: `Non-deprecated patch marker encountered for change assign-courier, but
there is no corresponding change command!` That's 2203: code with no patch call can't accept a
non-deprecated marker. 2302's deprecated marker is fine.

SAY: 2301 started on the patched code and was finished by the deprecated code. Its history holds
a *non-deprecated* marker, just like 2203's, so this code couldn't continue it. That's why Step
4's count looks for running bookings *started before the deprecate deploy*: the search attribute
can't tell them apart from later ones, but start time can. (A booking that has already finished
is never continued; Step 6 shows the one way it still matters.)

ASK: "If 2301 were still waiting, what would happen to it when this code is deployed?"

STOP

(When its Timer fired, replay would hit the marker, the Worker would fail the Workflow Task with
this same `Non-deprecated patch marker` error, and 2301 would stay Running, stuck but not lost,
until code with `deprecatePatch` was deployed again; then it would complete within seconds.)

DO (learner): retire 2203 and deploy:

```bash
mv histories/delivery-order-2203.json histories/retired/
npm test
```

Check: **8 passing**. Then Ctrl+C the Worker and `npm run worker`: the StartTime count from Step
4 said nothing it can't replay is running.

## Step 6: Closed bookings replay too

SAY: `temporal workflow stack` asks a Workflow for its current stack trace. It's a built-in Query,
and a Worker answers a Query by replaying the history, even for a closed Workflow.

ASK: "2301 is closed. Will `temporal workflow stack` on it work with the
code you just deployed?"

STOP

DO (learner):

```bash
temporal workflow stack --workflow-id delivery-order-2301
temporal workflow stack --workflow-id delivery-order-2302
```

EXPECT: the first fails: `Error: querying workflow failed: [TMPRL1100] Nondeterminism error:
Non-deprecated patch marker encountered for change assign-courier, but there is no corresponding
change command!`, and the Worker prints a colored core `WARN ... Failing legacy query request`.
The second works: it prints `Query result:` and an empty `QueryResult ""`.

SAY: Closed executions stay queryable until the Namespace's retention period deletes them.

DO (learner):

```bash
temporal operator namespace describe -n default
```

ASK: "What's the retention on your dev server?"

STOP

`Config.WorkflowExecutionRetentionTtl  24h0m0s` on the dev server. Removing a patch early doesn't
hurt finished bookings, but it breaks Queries on them until retention removes them. If anyone
queries closed bookings, include them in the wait.

## Wrap-up

Silently compare `app/src/` with `checkpoints/after-2-3/` (mention it only if something differs). The Worker runs this code. `app/histories/`
holds `delivery-order-2302.json`; `retired/` holds 1201 and 2203.

Update `PROGRESS.md` (check off 2.3 with today's date).

SAY (under 80 words): a patch is retired in two deploys: deprecate once nothing running needs the
old path, remove once nothing that recorded the old marker can replay, counting by start time; the
saved histories follow the same steps. Next, lesson 3.1: replaying what's actually running before
a deploy. Say "start lesson 3.1".

STOP
