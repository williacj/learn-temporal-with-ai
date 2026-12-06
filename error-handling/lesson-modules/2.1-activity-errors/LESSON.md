# Lesson 2.1: Errors from Activities

**Covers (Crafting an Error Handling Strategy):** Throwing errors from Activities,
`ApplicationFailure`, non-retryable errors, how failures appear in the Event History (hands-on
exercise 1, first part)
**Time:** about 20 to 25 minutes
**Starts from:** `app/src/` as shipped; all four processes running; payment service in `normal`.
**Ends at:** `checkpoints/after-2-1/`.

## Learning goals

By the end the learner can:
- Throw an `ApplicationFailure` with a type, details, and `nonRetryable` from an Activity.
- Predict which errors Temporal retries and which it doesn't.
- Find an Activity's attempts and its failure in the Event History.

---

## Step 0: State check (instructor)

`app/src/` should match the shipped start state. `curl -s localhost:4546/health` should report
`"mode":"normal"`. Order numbers for this lesson: 2101, 2102.

## Step 1: Finance's request

SAY: Finance: "Charge the customer's card when they book." Some plumbing is already there, so the
edits can be about errors: `card?: string` on `DeliveryRequest`, `ChargeRequest` and `Charge` in
`app/src/shared.ts`, and the client sends `card-1111` unless `CARD` says otherwise (look at the
top of `client.ts`). What's missing is the Activity that calls the processor, and the Workflow
calling it.

ASK: "From lesson 1.2's sorting: when the processor answers HTTP 402 (declined) or 404 (unknown
card), should Temporal retry? And for 503 or 429?"

STOP

(No for 402 and 404: permanent application failures. Yes for 503 and 429: platform failures that
may pass.)

## Step 2: The Activity

SAY: An Activity reports failure by throwing. Temporal treats any error an Activity throws as an
`ApplicationFailure` and retries it by the Retry Policy, unless it's marked **non-retryable**.
`ApplicationFailure.create` builds one with a `message`, a `type` (a name callers can test for),
`nonRetryable`, and `details` (extra data for whoever reads it later).

DO: in `app/src/activities.ts`, add `PAYMENT_URL` to the import from `./config`, add `Charge` and
`ChargeRequest` to the type import from `./shared`, and add this after `getQuote`:

```typescript
// Charges the customer's card through the card processor (npm run payments).
export async function chargeCard(request: ChargeRequest): Promise<Charge> {
  const amountCents = toCents(request.price);
  log.info('Charging card', { card: request.card, amountCents });
  const response = await fetch(`${PAYMENT_URL}/charges`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ reference: request.reference, customer: request.customer, card: request.card, amountCents }),
  });
  if (response.status === 402 || response.status === 404) {
    // The bank said no, or there's no such card: asking again gives the same answer.
    const body = (await response.json()) as { message: string };
    throw ApplicationFailure.create({
      message: body.message,
      type: response.status === 402 ? 'CardDeclined' : 'UnknownCard',
      nonRetryable: true,
      details: [request.card],
    });
  }
  if (!response.ok) {
    // Anything else (an outage, a rate limit) may pass, so let Temporal retry it.
    throw new Error(`Payment service returned HTTP ${response.status}`);
  }
  const charge = (await response.json()) as Charge;
  log.info('Card charged', { chargeId: charge.id, replayed: charge.replayed });
  return charge;
}
```

SAY: `toCents` already exists at the bottom of the file (from 102's promo feature), so no money
arithmetic happens in Workflow code. `details` holds the card *reference*; never put a real card
number in a failure, because failures are stored in the Event History too.

## Step 3: The Workflow calls it

DO: in `app/src/workflows.ts`, add `chargeCard` to the names taken from the existing
`proxyActivities` call, and add this in `bookDelivery` right after the `applyPromo` block:

```typescript
  const charge = await chargeCard({
    reference: workflowInfo().workflowId,
    customer: request.customer,
    card: request.card ?? '', // lesson 2.2 deals with a booking that has no card
    price: quote.price,
  });
  log.info('Payment taken', { chargeId: charge.id });
```

SAY: `card` is optional on the input, and `chargeCard` wants a string; `?? ''` means "or an empty
string" (an empty card is unknown to the processor). The order's Workflow ID is the charge's
`reference`, so the ledger can be searched by booking.

DO: the Workflow test mocks every Activity the Workflow calls. In `app/src/workflows.test.ts`, add
to the `mocks` object of the existing test:

```typescript
      chargeCard: sinon.stub().resolves({ id: 'ch_1', reference: 'test-1', amountCents: 800, replayed: false }),
```

DO (learner): `npm run typecheck`, then restart the Worker.

## Step 4: A hiccup

ASK: "You'll set `hiccup` (two 503s, then fine) and book. Predict: what happens to the booking,
and what will the payment service's terminal show?"

STOP

EXPECT: the Worker will print two `WARN ... Activity failed` lines with `Payment service returned
HTTP 503`. Each is one failed attempt that Temporal will retry; nothing is broken.

DO (learner), in `app/`:

```bash
curl -s -X POST "localhost:4546/mode?set=hiccup"
npm run client -- Ada harbor 2101
```

The payment log shows two `503 charge delivery-order-2101 (mode hiccup, ...)` lines, one second
and then two seconds apart (the Retry Policy's 1-second first wait, doubled), then
`200 charge delivery-order-2101: ch_<n> for 800 cents on card-1111`. The Worker logs
`Card charged` and `Payment taken`, and the booking completes about 30 seconds later, as usual.

ASK: "Matches your prediction? Why didn't the client see any error at all?"

STOP

(Retries happen between the Worker and the Temporal Service; the Workflow only sees the final
result of `chargeCard`, and the client only sees the Workflow's. Call the two `WARN`s "two failed
attempts", not "the Worker failed": the Worker was fine throughout.)

## Step 5: The retries in the history

Catch-up branch (see `AGENTS.md`): `temporal workflow show --workflow-id <id>` prints a booking's
Event History, one line per event; `--detailed` adds every field of every event. Each Activity
call appears as `ActivityTaskScheduled`, `ActivityTaskStarted`, and then `ActivityTaskCompleted`
or `ActivityTaskFailed`.

DO (learner):

```bash
temporal workflow show --workflow-id delivery-order-2101
```

ASK: "Three attempts were made to charge the card. `chargeCard` is the second Activity in the
list (events 11 to 13; the plain output doesn't print Activity names). How many
`ActivityTaskStarted` events do you see for it?"

STOP

SAY: One. There's no event per attempt: the history records the attempt that finished. The
attempts are counted on that event instead: the `--detailed` view (they'll use it in Step 7)
shows event 12 with `attempt: 3` and a `lastFailure` whose message is `Payment service returned
HTTP 503` and whose `applicationFailureInfo.type` is `Error`: a plain `Error` arrives as an
`ApplicationFailure` typed with the error's class name.

## Step 6: A declined card

ASK: "Now `card-0002`, which the processor declines. Predict: status, how long it takes, and how
many decline lines in the payment log."

STOP

EXPECT: this version of the client doesn't catch errors (2.2 adds that), so it prints a long
`WorkflowFailedError: Workflow execution failed` with nested causes, and the Worker prints
`WARN ... Activity failed` and `WARN ... Workflow failed`. All expected.

DO (learner):

```bash
CARD=card-0002 npm run client -- Bo harbor 2102
```

It fails within a second. One line in the payment log:
`402 charge delivery-order-2102: card-0002 declined`. In the client's output, find the chain:
`WorkflowFailedError`, whose cause is `ActivityFailure: Activity task failed`, whose cause is
`ApplicationFailure: Card card-0002 was declined` with `type: 'CardDeclined'` and
`nonRetryable: true`.

## Step 7: The failure in the history

EXPECT: `--detailed` prints stack traces, with file paths from their own machine.

DO (learner):

```bash
temporal workflow show --workflow-id delivery-order-2102 --detailed
```

ASK: "Find event 13, `ActivityTaskFailed`. What does it say about the failure's type, whether it
was retryable, and the card?"

STOP

They find `failure.applicationFailureInfo.type: CardDeclined`, `nonRetryable: true`,
`details[0]: card-0002`, `failure.message: Card card-0002 was declined`, and
`retryState: RETRY_STATE_NON_RETRYABLE_FAILURE`. Then event 17, `WorkflowExecutionFailed`: its
`failure.message` is `Activity task failed`, naming `chargeCard`, and its `failure.cause` is the
`CardDeclined` failure.

SAY: The error thrown on the Worker crossed to the Temporal Service as a **Failure**: a
language-neutral record of message, type, details, stack, and cause. That's why the CLI can show
it, why it's stored in the history (in plain text unless payloads and failures are encrypted), and
why a Workflow can catch it, which is lesson 2.2. "A 503 is retried, a decline isn't" is now true
of the app.

## Step 8: A test for the decline

Catch-up branch: Activity tests use `MockActivityEnvironment` from `@temporalio/testing`, which
runs one Activity function with an Activity context but no Worker and no Temporal Service, so one
call is one attempt with no retries. `env.run(activity, input)` calls it.

DO: in `app/src/activities.test.ts`, add `chargeCard` to the import from `./activities`, and add
at the end:

```typescript
describe('chargeCard', () => {
  it('fails without retrying when the card is declined', async () => {
    const env = newEnv();
    const request = { reference: 'test-charge', customer: 'Bo', card: 'card-0002', price: '$8.00' };
    await assert.rejects(env.run(chargeCard, request), (err) => {
      assert.ok(err instanceof ApplicationFailure);
      assert.strictEqual(err.type, 'CardDeclined');
      assert.strictEqual(err.nonRetryable, true);
      return true;
    });
  });
});
```

SAY: like the `getQuote` tests, it calls the real payment service, which must be running in
`normal` mode.

DO (learner): `npm test`. Seven passing, one pending. Say what the pending one is: the replay
test, which skips when there are no saved histories (nothing is wrong).

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-1/` and check the payment mode is `normal` (`hiccup`
resets itself), both silently: fix any difference before the wrap-up, and don't report a match.

Update `PROGRESS.md` (check off 2.1 with today's date).

SAY (under 80 words): an Activity reports failure by throwing; a plain `Error` is retried, an
`ApplicationFailure` with `nonRetryable` stops at once, and the history keeps the last failure and
the attempt count. Next, lesson 2.2: the Workflow's side, including a booking with no card at all.
Say "start lesson 2.2".

STOP
