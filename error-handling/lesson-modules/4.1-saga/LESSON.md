# Lesson 4.1: Undoing Work: the Saga Pattern

**Covers (Crafting an Error Handling Strategy):** Handling a Workflow Execution that can't
complete, rollback actions (compensations), the Saga pattern (hands-on exercise 3, the failure
half)
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-3-4/`; all four processes running; payment service in `normal`.
**Ends at:** `checkpoints/after-4-1/`.

## Learning goals

By the end the learner can:
- Describe the Saga pattern: steps, each with an undo, undone in reverse when a later step fails.
- Write compensations as Activities that are safe to repeat and safe when there's nothing to undo.
- Register each compensation before its step, and say why.
- Choose Retry Policy and timeouts for a compensation, and say why they differ from the step's.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-4/`. `npm test`: nine passing, one pending.
`curl -s localhost:4546/health` should report `"mode":"normal"`. Order number: 4101.

## Step 1: A booking that fails after money moved

SAY: Operations: "A booking failed after we'd charged the card, and we kept the money." Uplands
has no free courier today, so `dispatchCourier` fails there with `NoCourierAvailable`, after the
charge.

ASK: "Predict what an uplands booking does right now, before any change: status, and what's in
the ledger?"

STOP

(Failed, after asking all five couriers, about 10 seconds; and the charge stays. No need to run it:
that's the complaint.)

SAY: The fix is **backward recovery**, from lesson 1.2. A **Saga** is a sequence of steps where
each step that changes something outside has a **compensation**, an action that undoes it. If a
later step fails, the compensations for the steps already done run in reverse order, newest first.
In Temporal, a compensation is just another Activity, and the Workflow keeps the list.

ASK: "For our steps (quote, charge, dispatch, receipt, follow-up), which need an undo, and what is
it?"

STOP

(The charge: refund it. The dispatch: release the courier. A quote changes nothing. The receipt
and follow-up come after everything that can fail here, so there's nothing to undo when an earlier
step fails.)

## Step 2: The compensations

SAY: The payment service refunds every unrefunded charge for an order (`POST /refunds`), and the
courier service frees whoever holds an order (`POST /release`). Both are safe to repeat and safe
when there's nothing to undo. Compensations must be: a compensation can be retried, and can run for
a step that never quite happened.

DO: in `app/src/shared.ts`, before `BookingResult`:

```typescript
// Undo one step of an order: refund its charges, or release its courier.
export interface UndoRequest {
  reference: string; // the order's Workflow ID
}
```

DO: in `app/src/activities.ts`, add `UndoRequest` to the type import and add after
`dispatchCourier`:

```typescript
// Compensation for chargeCard: refunds every charge for this order. Safe to repeat, and safe when
// nothing was charged (the processor then refunds nothing).
export async function refundCharges(request: UndoRequest): Promise<number> {
  const response = await fetch(`${PAYMENT_URL}/refunds`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ reference: request.reference }),
  });
  if (!response.ok) {
    throw new Error(`Payment service returned HTTP ${response.status}`);
  }
  const { refunded } = (await response.json()) as { refunded: number };
  log.info('Charges refunded', { refunded });
  return refunded;
}

// Compensation for dispatchCourier: frees the courier holding this order, if any. Safe to repeat.
export async function releaseCourier(request: UndoRequest): Promise<boolean> {
  const response = await fetch(`${COURIER_URL}/release?order=${encodeURIComponent(request.reference)}`, { method: 'POST' });
  if (!response.ok) {
    throw new Error(`Courier service returned HTTP ${response.status}`);
  }
  const { released, courier } = (await response.json()) as { released: boolean; courier: number | null };
  log.info('Courier released', { released, courier });
  return released;
}
```

## Step 3: Their own options

ASK: "The charge gives up after 30 seconds (lesson 3.2). Should a refund give up after 30
seconds too?"

STOP

SAY: No. Giving up on a charge leaves the customer uncharged: fine. Giving up on a refund leaves
the customer charged for nothing. A compensation should keep trying until it works: no
schedule-to-close, and no non-retryable types.

DO: in `app/src/workflows.ts`, after the dispatch options:

```typescript
// Undoing must keep trying until it works: no overall time limit, and no error that makes it give up.
const { refundCharges, releaseCourier } = proxyActivities<typeof activities>({
  startToCloseTimeout: '10 seconds',
  retry: {
    initialInterval: '2 seconds',
    backoffCoefficient: 2,
    maximumInterval: '30 seconds',
  },
});
```

## Step 4: The Saga in `bookDelivery`

SAY: Each undo is registered *before* its step. A step can do its work and still fail (3.2's lost
reply charged a card on a failed attempt), so the undo must already be on the list; that's also
why it must be harmless when the step did nothing.

DO: in `bookDelivery`, everything from the charge to the `return` moves inside a new `try`. Replace
from `let charge: Charge;` to the end of the function with:

```typescript
  // The undo for each step that changes something outside, newest first.
  const compensations: Array<() => Promise<unknown>> = [];
  try {
    // Register each undo BEFORE its step: a step can do its work and still fail (a lost reply).
    compensations.unshift(() => refundCharges({ reference: workflowInfo().workflowId }));
    let charge: Charge;
    try {
      charge = await chargeCard({
        reference: workflowInfo().workflowId,
        customer: request.customer,
        card: request.card,
        price: quote.price,
      });
    } catch (err) {
      // A declined card is the customer's problem to fix, so say so plainly. Keep the original as the cause.
      if (err instanceof ActivityFailure && err.cause instanceof ApplicationFailure && err.cause.type === 'CardDeclined') {
        throw ApplicationFailure.create({
          type: 'PaymentDeclined',
          message: `${request.customer}'s card was declined`,
          cause: err,
        });
      }
      throw err; // anything else: let it fail the booking as it is
    }
    log.info('Payment taken', { chargeId: charge.id });
    compensations.unshift(() => releaseCourier({ reference: workflowInfo().workflowId }));
    const { courier } = await dispatchCourier({ reference: workflowInfo().workflowId, zone: quote.zone });
    log.info('Courier assigned', { courier });
    const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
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
  } catch (err) {
    log.warn('Booking did not complete; undoing its steps', { steps: compensations.length });
    for (const compensate of compensations) {
      try {
        await compensate();
      } catch (undoErr) {
        // Keep going: one undo failing must not stop the others. Logged so a person can follow up.
        log.error('An undo step failed', { error: undoErr });
      }
    }
    throw err; // the booking still fails, with the original reason
  }
```

SAY: `unshift` adds to the front, so the list is newest first, which is the reverse order the
Saga needs. Each undo has its own `try`/`catch`: one failing must not stop the others. And the
outer `catch` rethrows, so the booking still ends Failed with its original reason; the
compensations clean up, they don't turn a failure into a success.

DO (learner): `npm run typecheck`, restart the Worker.

## Step 5: Run it

ASK: "Book uplands now. Predict: the status, the order of the Worker's undo lines, and the
ledger."

STOP

EXPECT: `WARN ... Activity failed` (no courier), `WARN Booking did not complete; undoing its steps
(steps=2)`, and `WARN ... Workflow failed`. All planned.

DO (learner):

```bash
npm run client -- Di uplands 4101
```

About 11 seconds later: `Booking failed: No courier is free in uplands`. The Worker logs
`Card charged`, five `Asking courier` lines 2 seconds apart (no retry: `NoCourierAvailable` is
non-retryable, from 3.4), then `Booking did not complete; undoing its steps (steps=2)`,
`Courier released (released=false)`, and `Charges refunded (refunded=1)`. The courier log
says `release delivery-order-4101: no courier was held`, and the payment log
`refund delivery-order-4101: refunded 1 charge(s) (ch_<n>)`.

DO (learner): `curl -s "localhost:4546/charges?reference=delivery-order-4101"`. One charge, now
`"refunded":true`.

SAY: The release ran even though no courier was held: it was registered before dispatch, and it's
harmless when there's nothing to release.

## Step 6: When the undo itself fails

ASK: "What if the processor were `down` when the refund runs?"

STOP

SAY: With these options, the refund keeps retrying (2, 4, 8, 16 seconds apart, growing to every
30), and the booking stays **Running** the whole time, with `refundCharges` pending in
`temporal workflow describe`. When the processor comes back, the next attempt refunds and the
booking closes Failed. So a stuck undo shows up as a booking that stays Running, with a pending
Activity whose attempt count keeps climbing; that's what to alert on. The `log.error` catches only
what skips the Retry Policy: a non-retryable failure, or a cancellation (lesson 4.2).
Compensations need to be the most reliable steps you have.

## Step 7: A test for the Saga

DO: in `app/src/workflows.test.ts`, the declined-card test's `mocks` gain the compensations
(the refund is registered before the charge, so a decline runs it too, refunding nothing):

```typescript
      // The refund is registered before the charge, so a declined card runs it too (refunding nothing).
      refundCharges: sinon.stub().resolves(0),
      releaseCourier: sinon.stub().resolves(false),
```

ASK: "What would that test do without those two mocks?"

STOP

(It would hang until its 60-second timeout: calling an Activity the test Worker doesn't have fails
with "not registered on this Worker", and that error is retried like any other.)

DO: add a third test:

```typescript
  it('undoes the charge when no courier is free', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'uplands', price: '$16.25', eta: '70 minutes' }),
      chargeCard: sinon.stub().resolves({ id: 'ch_1', reference: 'test-3', amountCents: 1625, replayed: false }),
      dispatchCourier: sinon.stub().rejects(
        ApplicationFailure.create({ type: 'NoCourierAvailable', message: 'No courier is free in uplands', nonRetryable: true }),
      ),
      writeReceipt: sinon.stub().resolves('receipts/test-3.txt'),
      sendFollowUp: sinon.stub().resolves('outbox/test-3.txt'),
      refundCharges: sinon.stub().resolves(1),
      releaseCourier: sinon.stub().resolves(false),
    } satisfies Partial<typeof activities>;

    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue: 'test',
      workflowsPath: require.resolve('./workflows'),
      activities: mocks,
    });

    await assert.rejects(
      worker.runUntil(
        env.client.workflow.execute(bookDelivery, {
          workflowId: 'test-3',
          taskQueue: 'test',
          args: [{ customer: 'Di', zone: 'uplands', card: 'card-1111' }],
        }),
      ),
      WorkflowFailedError,
    );
    // Undo in reverse order: the courier first, then the charge.
    assert.ok(mocks.refundCharges.calledOnceWithExactly({ reference: 'test-3' }));
    assert.ok(mocks.releaseCourier.calledOnce);
    assert.ok(mocks.releaseCourier.calledBefore(mocks.refundCharges));
    assert.ok(mocks.writeReceipt.notCalled);
  });
```

DO (learner): `npm test`. Ten passing, one pending.

## Wrap-up

Compare `app/src/` with `checkpoints/after-4-1/` silently: fix any difference before the wrap-up,
and don't report a match.

Update `PROGRESS.md` (check off 4.1 with today's date).

SAY (under 80 words): a Saga pairs each step with an undo, registered before the step and run in
reverse when the booking can't finish; compensations are Activities that are safe to repeat and
keep retrying. Next, lesson 4.2: the same cleanup when a customer cancels, which turns out to need
one more idea. Say "start lesson 4.2".

STOP
