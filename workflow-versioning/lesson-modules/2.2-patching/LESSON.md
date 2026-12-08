# Lesson 2.2: Patching a Running Workflow

**Covers (Versioning Workflows):** The patching API (`patched()`), what a patch records in the
Event History (a marker and a search attribute), testing a patch against saved histories, a
deploy with bookings in flight (the course's hands-on exercise)
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-2-1/`, with `app/histories/delivery-order-1201.json`; dev
server, courier service, and one Worker running.
**Ends at:** `checkpoints/after-2-2/`, with `app/histories/delivery-order-2203.json` saved too.

## Learning goals

By the end the learner can:
- Wrap an incompatible change in `patched()` and say what it returns, live and on replay.
- Show with the replay test that the patch keeps old histories working.
- Deploy the patch with bookings in flight, and find the marker it records.
- Predict which path a booking takes from where the patch sits.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-1/`. Check `app/histories/delivery-order-1201.json`
exists (if not, offer to copy it from `checkpoints/histories/`). One Worker running.

## Step 1: The plain change, tested first

SAY: Same request as lesson 2.1, now in `bookDelivery` itself. Start with the obvious edit and let
the tests judge it. The Worker keeps running the old code meanwhile: it ignores file edits.

DO: in `workflows.ts`:
- add `assignCourier` to the names taken from `proxyActivities`;
- replace the `const confirmation = ...` line in `bookDelivery` with:

```typescript
  const courier = await assignCourier({ workflowId: workflowInfo().workflowId, zone: quote.zone });
  const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}. Courier: ${courier}.`;
```

In the same edit, in `workflows.test.ts`, add a mock for the new Activity to the `mocks` object
and check the confirmation names the courier:

```typescript
      assignCourier: sinon.stub().resolves('Wren'),
```

```typescript
    assert.match(result.confirmation, /Courier: Wren\./);
```

(The second line goes with the other `assert`s.) Not optional: without the mock, the Workflow test
retries the missing Activity tens of thousands of times in its 60 seconds and floods the terminal.
If that ever happens, Ctrl+C and add the mock.

If `PROGRESS.md` says they didn't take 102 here: `sinon.stub().resolves('Wren')` is a fake async
function that returns `'Wren'`; `satisfies Partial<typeof activities>` makes TypeScript check the
mock names match real Activities.

End the turn with "Tell me when both files are edited." (The first message also carries the
one-line state check, so keep the prediction for the next turn.)

STOP

ASK: "Run `npm run typecheck`, then predict: which of the 8 tests will fail?"

STOP

DO (learner): `npm test`.

EXPECT: one failure with a long message, preceded by a colored core `WARN ... Failing workflow
task`.

ASK: "What does the failure say, and why didn't the Workflow test fail too?"

STOP

**7 passing, 1 failing**: `bookDelivery replay`, with `DeterminismViolationError: Replay failed
with a nondeterminism error` and, in the details, `Activity type of scheduled event 'writeReceipt'
does not match activity type of activity command 'assignCourier'`. The Workflow test passes: for a
new booking, the code is fine.

SAY: This is the stranded-bookings deploy from lesson 1.1's catch-up (102 takers: from 102's
lesson 3.3), caught before it shipped. 1201's history says `writeReceipt` came after the quote;
the new code asks for `assignCourier` there. End the turn with "Ready for the fix?"

STOP

## Step 2: `patched()` (REQUIRED)

SAY: `patched('some-id')` from `@temporalio/workflow` answers one question: "may this execution
take the new path here?" Live, the first time an execution reaches it, it returns `true` and
records that in the history. On replay, it returns `true` only if the history has that record. An
old booking's history has none, so it replays down the old path.

DO: in `workflows.ts`, import `patched` from `@temporalio/workflow` and make the change
conditional: in `bookDelivery`, replace the two lines you added in Step 1, from
`const courier = await assignCourier(...` through the `const confirmation = ...` line that ends
`` Courier: ${courier}.`; ``, with these lines (everything above and below them stays):

```typescript
  let confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
  // Lesson 2.2: bookings that started before this deploy replay without it.
  if (patched('assign-courier')) {
    const courier = await assignCourier({ workflowId: workflowInfo().workflowId, zone: quote.zone });
    confirmation += ` Courier: ${courier}.`;
  }
```

(`confirmation` becomes `let`, and the courier's name is appended.) The string `'assign-courier'`
is the **patch ID**: one per change. If one change touches several places in the code, the same
ID guards each of them.

ASK: "When the replay test replays 1201's history, what does `patched('assign-courier')` return?
And in the Workflow test, which starts a fresh booking?"

STOP

(1201: `false`, no record, old path. Workflow test: `true`, it's live, so the mock is called and
`Courier: Wren.` is on the confirmation.)

DO (learner): `npm run typecheck`, `npm test`. Check: **8 passing**.

## Step 3: Deploy with bookings in flight (REQUIRED)

SAY: The code is already changed, but the running Worker still has the old bundle, so bookings
started now run the old code. That's the "in flight" part.

ASK: "You'll start 2201 and 2202 on the old Worker, deploy, then start 2203. Which of the three will
name a courier, and will any of them get stuck?"

STOP

DO (learner): deploy routine steps 1 to 3:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2201 --input '{"customer":"Ada","zone":"harbor"}'
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2202 --input '{"customer":"Bo","zone":"midtown"}'
```

Wait for both `Receipt written` lines, then Ctrl+C the Worker. Check both are still in flight:
`temporal workflow list --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"'`
lists 2201 and 2202. (If they're missing, the minute ran out before the Ctrl+C. To redo it, the
old Worker needs the old code: save the edited `workflows.ts` aside, copy in
`checkpoints/after-2-1/workflows.ts`, start the Worker, repeat with 2204 and 2205, Ctrl+C, and put
the edited file back.)

Step 4 is done (typecheck and tests passed above). Step 5: `npm run worker`, then:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2203 --input '{"customer":"Cy","zone":"harbor"}'
```

The Worker logs `Courier assigned (courier=Pip)` for 2203. 2201 and 2202 log `Follow-up sent` and
`Booking complete`, with no error and no courier: about a minute after they started, or within a
second or two of the deploy if their minute ran out while the Worker was stopped.

DO (learner), once 2201 and 2202 have completed:

```bash
cat receipts/delivery-order-2201.txt receipts/delivery-order-2203.txt
temporal workflow list
```

2203's receipt ends `Courier: Pip.`; 2201's has no courier. 2201 and 2202 are Completed: the new
Worker replayed them with `patched` returning `false`.

## Step 4: What the patch left behind

SAY: The full detailed history is about 260 lines, so pick out the part that matters.

DO (learner):

```bash
temporal workflow show --workflow-id delivery-order-2203 --detailed | grep -B2 -A8 MarkerRecorded
```

If `PROGRESS.md` says they didn't take 102 here: each `--- [N] ... ---` heading is one Event; the
lines under it are its fields. (Without the `grep`, the command prints every event.)

ASK: "Find event 11. What type is it, and what does it say about `assign-courier`?"

STOP

Event 11 is `MarkerRecorded`, with `markerName: core_patch`, `details.patch-data[0].id:
assign-courier`, and `details.patch-data[0].deprecated: false`. The heading at the bottom of the
`grep` output, event 12, is `UpsertWorkflowSearchAttributes`: the patch also set a search
attribute called `TemporalChangeVersion` (in the full output its value appears base64-encoded).
Event 13, after that, is the `ActivityTaskScheduled` for `assignCourier`.

DO (learner): `temporal workflow describe --workflow-id delivery-order-2203`. EXPECT: the
`SearchAttributes` line is one very long `map[...]` line. `TemporalChangeVersion` is near its end,
after `BuildIds`, with `data:"[\"assign-courier\"]"`. To see just that part:
`temporal workflow describe --workflow-id delivery-order-2203 | grep -o 'TemporalChangeVersion.*'`.
Lesson 2.3 searches by it.

ASK: "Why does the marker have to be in the history, rather than `patched` deciding from the
Worker's code each time?"

STOP

(So that every later replay of 2203, on any Worker, takes the same path it took live.)

## Step 5: Save the patched-era history

DO (learner): once 2203 has completed (a minute after it started):

```bash
temporal workflow show --workflow-id delivery-order-2203 --output json > histories/delivery-order-2203.json
npm test
```

Check: **8 passing**: the replay test replays both 1201 (old path) and 2203 (new path) on this code.

SAY: Two histories, one per path through the patch. Each path the code still has to support gets
a saved history.

## Step 6: Where the patch sits

ASK (no code change): "Suppose the patch were placed *after* the `sleep` instead, and a booking
started on the old code is in its wait when the new Worker starts. When its Timer fires, which
path does it take?"

STOP

SAY: The new path. The code after the wait runs for the first time when the Timer fires, live,
not on replay, so `patched` returns `true`, records the marker, and the booking takes the new
branch. Only code the history already covers replays.

## Wrap-up

Silently compare `app/src/` with `checkpoints/after-2-2/` (mention it only if something differs). The Worker runs the patched code.
`app/histories/` holds `delivery-order-1201.json` and `delivery-order-2203.json`.

Update `PROGRESS.md` (check off 2.2 with today's date).

SAY (under 80 words): `patched()` lets one Workflow keep old executions on the old path and new
ones on the new path, recording the choice in a marker; saved histories for both paths prove it.
Next, lesson 2.3: retiring the patch once the old path has no one left on it. Say "start lesson
2.3".

STOP
