# Lesson 2.1: A New Workflow Type

**Covers (Versioning Workflows):** Versioning by giving the new version a different Workflow Type,
checking for open executions of the old type before deleting it, what happens if you delete it
too early, the costs of this approach
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-1-2/`, with `app/histories/delivery-order-1201.json`; dev
server, courier service, and one Worker running.
**Ends at:** `checkpoints/after-2-1/` (the new `assignCourier` Activity and its test; the
Workflow code is back to `after-1-2`'s).

## Learning goals

By the end the learner can:
- Ship an incompatible change as a new Workflow Type, alongside the old one.
- Say what happens to running executions when their Workflow Type disappears from the Worker, and
  how to check before deleting one.
- Name the costs of this approach and when it is still the right call.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-1-2/`. Check `app/histories/delivery-order-1201.json`
exists (if not, offer to copy it from `checkpoints/histories/`). One Worker running.

## Step 1: The request

SAY: Customers keep asking support who is bringing their parcel. Operations wants a courier
assigned to every booking and named on the receipt: a new Activity, `assignCourier`, called after
the quote and before the receipt is written.

ASK: "That's change (d) from lesson 1.2's quiz. Does it need versioning, and why?"

STOP

(Yes: bookings in their wait have `writeReceipt` right after the quote in their histories; the new
code would ask for `assignCourier` there.)

## Step 2: The Activity first

SAY: Activity code can ship any time: nothing calls it yet, and replay never re-runs Activities.

DO: three small edits.

In `app/src/shared.ts`, after `PromoRequest`:

```typescript
// Added in Versioning Workflows lesson 2.1.
export interface CourierRequest {
  workflowId: string;
  zone: string;
}
```

In `app/src/activities.ts`, add `CourierRequest` to the `import type` list from `./shared`, then after
`writeReceipt`:

```typescript
// Who flies each zone (Versioning Workflows, lesson 2.1).
const COURIERS: Record<string, string[]> = {
  harbor: ['Wren', 'Pip'],
  midtown: ['Sparrow', 'Kit'],
  uplands: ['Robin'],
};

export async function assignCourier(request: CourierRequest): Promise<string> {
  const roster = COURIERS[request.zone];
  if (!roster) {
    throw ApplicationFailure.nonRetryable(`No couriers cover zone "${request.zone}"`, 'UnknownZone');
  }
  // Picked from the Workflow ID, not at random, so a retry assigns the same courier.
  let sum = 0;
  for (const char of request.workflowId) {
    sum += char.charCodeAt(0);
  }
  const courier = roster[sum % roster.length];
  log.info('Courier assigned', { courier });
  return courier;
}
```

In `app/src/activities.test.ts`, add `assignCourier` to the import from `./activities`, then at
the end:

```typescript
describe('assignCourier', () => {
  it('assigns a harbor courier, the same one every time for one booking', async () => {
    const env = newEnv();
    const request = { workflowId: 'delivery-order-2100', zone: 'harbor' };
    const courier = await env.run(assignCourier, request);
    assert.ok(['Wren', 'Pip'].includes(courier), `unexpected courier ${courier}`);
    assert.strictEqual(await env.run(assignCourier, request), courier);
  });
});
```

DO (learner): `npm run typecheck`, then `npm test`. Check: **8 passing**.

SAY: The Worker must restart to load the new Activity. Nothing calls it yet and no Workflow code
changed, so a plain restart is safe. DO (learner): Ctrl+C, `npm run worker`.

STOP

## Step 3: Ship it as a new type (REQUIRED)

SAY: The first approach: leave `bookDelivery` alone and add `bookDeliveryV2` with the courier step.
New bookings start V2; running ones finish on the old type. The Worker runs both.

DO (learner), deploy routine steps 1 to 3: start a booking on the current code, wait for its
`Receipt written` line, then stop the Worker (Ctrl+C):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2101 --input '{"customer":"Ada","zone":"harbor"}'
```

(If more than a minute passes before the Ctrl+C, 2101 finishes on the old code; that's fine for
this step: it was going to anyway.)

DO, step 4: in `workflows.ts`, add `assignCourier` to the names taken from `proxyActivities`, and
add this below `bookDelivery` (a copy, with the courier step and the courier on the confirmation):

```typescript
// Version 2: names the courier on the receipt. New bookings start this type.
export async function bookDeliveryV2(request: DeliveryRequest): Promise<BookingResult> {
  log.info('Booking started', { customer: request.customer, zone: request.zone });
  let quote = await getQuote({ zone: request.zone });
  log.info('Quote received', { price: quote.price });
  if (request.promoCode) {
    quote = await applyPromo({ quote, promoCode: request.promoCode });
  }
  const courier = await assignCourier({ workflowId: workflowInfo().workflowId, zone: quote.zone });
  const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}. Courier: ${courier}.`;
  const receiptPath = await writeReceipt({
    workflowId: workflowInfo().workflowId,
    customer: request.customer,
    confirmation,
    instructions: request.instructions,
  });
  log.info('Receipt written; waiting before the follow-up', { receiptPath, delay: FOLLOW_UP_DELAY });
  await sleep(FOLLOW_UP_DELAY);
  await sendFollowUp({ workflowId: workflowInfo().workflowId, customer: request.customer });
  log.info('Booking complete');
  return { confirmation, receiptPath };
}
```

In `client.ts`, import `bookDeliveryV2` instead of `bookDelivery`, and pass it to
`client.workflow.start`.

ASK: "Does `worker.ts` need to change for the Worker to run `bookDeliveryV2`?"

STOP

(No. The Worker registers every function exported from `workflows.ts`; the Workflow Type is the
function's name.)

ASK: "1201's saved history is a `bookDelivery` history. Will the replay test still pass with V2
added, and why?"

STOP

DO (learner): `npm run typecheck` and `npm test`.

Check: **8 passing**. 1201's history replays against `bookDelivery`, which didn't change; V2 is
a different function that no saved history uses.

ASK: "Next you'll deploy and book 2102 with the client. 2101 is finishing on the old type, 2102
will run V2. Which receipt will name a courier?"

STOP

DO (learner): step 5, the deploy: `npm run worker`. Then, in a spare terminal:

```bash
npm run client -- Bo harbor 2102
```

The client waits for the result, about a minute (the follow-up wait).

When the client prints (`Result: Bo, your parcel to harbor costs $8.00 and arrives in about 30
minutes. Courier: Pip.`), check both receipts and the list:

```bash
cat receipts/delivery-order-2101.txt receipts/delivery-order-2102.txt
temporal workflow list
```

Only 2102's names a courier; the Worker logged `Courier assigned (courier=Pip)` for it. The list's
Type column shows `bookDeliveryV2` for 2102 and `bookDelivery` for the rest.

## Step 4: Delete the old type too early (break it on purpose)

SAY: Suppose someone tidies up by deleting `bookDelivery`, while a booking of that type is still
waiting. Since `client.ts` starts V2 now, start the old type with the CLI.

DO (learner): deploy routine steps 1 to 3 with:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2103 --input '{"customer":"Cy","zone":"harbor"}'
```

Wait for `Receipt written`, then Ctrl+C the Worker. (If 2103 completes before the Ctrl+C, start
2104 the same way and use it below.) End the turn with "Tell me when the Worker is stopped."

STOP

DO (learner): delete the whole `bookDelivery` function from `workflows.ts`, and run
`npm run typecheck` and `npm test`.

EXPECT: both fail. `typecheck` prints two `error TS2724: '"./workflows"' has no exported member
named 'bookDelivery'. Did you mean 'bookDeliveryV2'?`, one for `src/status.ts` and one for
`src/workflows.test.ts`. `npm test` stops before running any test, with ` Exception during run:`
and the same TS2724 message.

End the turn with "Tell me when you've seen both fail."

STOP

SAY: These checks just stopped the deploy. Production deploys without them happen, so ignore
them on purpose and watch.

ASK: "Start the Worker. What happens to 2103, and when?"

STOP

DO (learner): `npm run worker` (it starts fine: the bundler doesn't type-check).

EXPECT: nothing at first. When 2103's 1-minute Timer fires, the Worker prints
`ERROR Failed to process Workflow Activation (error=Failed to initialize workflow of type
'bookDelivery': no such function is exported by the workflow bundle workflowExists=false)` with a
colored core `WARN ... Failing workflow task` line, and repeats (the first one may print twice),
then about every 10 seconds. If the
Timer already fired while the Worker was down, the error appears almost as soon as the Worker
starts polling.

DO (learner), once they've seen the error:
`temporal workflow list --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"'`

ASK: "What does the list show for 2103?"

STOP

2103 is still Running; its history (`temporal workflow show --workflow-id delivery-order-2103`)
ends with a `WorkflowTaskFailed`. It's stuck, not lost.

DO (learner): put `bookDelivery` back (undo the deletion, so `workflows.ts` has both functions),
`npm run typecheck`, Ctrl+C the Worker, `npm run worker`. 2103 completes within a few seconds,
receipt without a courier.

SAY: Delete an old Workflow Type only when the List Filter from lesson 1.2 shows none of its
executions are open, and the tests would have said so too.

## Step 5: The cost

ASK: "Besides `client.ts`, what else in Parcel Pigeon's world starts or names `bookDelivery`?"

STOP

SAY: Let them answer, then fill in: the `temporal workflow start --type bookDelivery` commands in
runbooks, `status.ts` and the Workflow test, and the partner florist's website, which starts
`bookDelivery` by name and can't change for weeks. Plus two copies of nearly the same Workflow to
keep in step, for every future change. So the team decides to ship the courier with patching
(next lesson), and retire the V2 trial now.

DO (learner): in `client.ts`, go back to `bookDelivery`. Then check no V2 booking is still open:

```bash
temporal workflow list --query 'WorkflowType = "bookDeliveryV2" AND ExecutionStatus = "Running"'
temporal workflow count --query 'WorkflowType = "bookDeliveryV2" AND ExecutionStatus = "Running"'
```

EXPECT: the `list` prints nothing at all when nothing matches (no header). `count` prints
`Total: 0`. (If it's 1, 2102 is still in its wait; give it a minute.)

DO (learner): delete `bookDeliveryV2` and the `assignCourier` name from `proxyActivities` in
`workflows.ts`. `npm run typecheck`, `npm test`, then restart the Worker. Check: **8 passing**.

SAY, in the same turn: a new type is still the right call when the new version is a rewrite that
branching would make messy, or when executions are short so the old type drains quickly, and you
control everything that starts it. End the turn with "Tell me when the Worker is back up."

STOP

## Wrap-up

Silently compare `app/src/` with `checkpoints/after-2-1/` (mention it only if something differs): `workflows.ts` and `client.ts` as in
`after-1-2`; `assignCourier` in `activities.ts`, `CourierRequest` in `shared.ts`, and its test.
The Worker should be running this code.

Update `PROGRESS.md` (check off 2.1 with today's date).

SAY (under 80 words): a new Workflow Type lets old and new run side by side, but every starter
must switch, and deleting the old type while executions are open leaves them stuck. Next, lesson
2.2: the same change shipped with `patched()`, keeping one `bookDelivery`. Say "start lesson 2.2".

STOP
