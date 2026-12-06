# Lesson 4.3: Debugging

**Covers (Temporal 102):** Debugging a Workflow that doesn't progress, terminating a Workflow
Execution, finding and fixing an Activity bug while a Workflow runs, reading Event History while
debugging (hands-on exercise 3)
**Time:** about 30 minutes
**Starts from:** `checkpoints/after-4-2/`; dev server, courier service, and a Worker running.
**Ends at:** `checkpoints/after-4-3/`.

## Learning goals

By the end the learner can:
- Diagnose a Workflow that never starts running code, using its history and `task-queue describe`.
- Terminate a Workflow Execution with a recorded reason, and say when that's the right call.
- Find a failing Activity's error while it retries, reproduce it in a test, and fix it without
  restarting the Workflow.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-4-2/`. `npm test` should show five passing.

## Step 1: A Workflow that does nothing

SAY: A support engineer started a booking by hand from the CLI and says it's "stuck."

DO (learner): run exactly what they ran:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigoen --workflow-id delivery-order-4300 --input '{"customer":"Ada","zone":"harbor"}'
```

ASK: "Check `temporal workflow list` and `temporal workflow show --workflow-id delivery-order-4300`.
What's the status, and what's the last event? What does that tell you about the Worker?"

STOP

SAY: Running, and the history stops at event 2, `WorkflowTaskScheduled`. The Service put a
Workflow Task on a queue, and no Worker ever started it (there's no `WorkflowTaskStarted`). Two
usual causes: no Worker is running, or the Workers poll a different Task Queue. Here the queue is
misspelled: `parcel-pigoen`.

## Step 2: Confirm it from the Task Queue's side

DO (learner):

```bash
temporal task-queue describe --task-queue parcel-pigoen
temporal task-queue describe --task-queue parcel-pigeon
```

The misspelled queue has a workflow backlog of 1 and no pollers. The real one lists their
Worker's identity (`<process ID>@<hostname>`) under Pollers.

EXPECT: the real queue may also list Workers that have since stopped (from lessons 2.3 and 3.3).
The list is of Workers that polled *recently* (with a `LastAccessTime`), not proof that they're
alive now. In testing, a Worker stopped four minutes earlier was still listed.

NO BROWSER: the commands above are the CLI path. With a browser, the Workflow's page in the Web UI
shows its Task Queue and the Workers polling it, and warns when there are none.

## Step 3: Terminate, with a reason

ASK: "Would starting a Worker on `parcel-pigoen` be a good fix? What would you do instead?"

STOP

SAY: It would work, but it would bless a typo. The booking hasn't done anything yet, so the clean
fix is to stop it and start it again correctly. Terminate is right here: there's no Workflow code
running that could react to a cancel.

DO (learner):

```bash
temporal workflow terminate --workflow-id delivery-order-4300 --reason "Started on a misspelled Task Queue"
temporal workflow show --workflow-id delivery-order-4300 --detailed
```

(With a browser they can instead use the Terminate action on the Workflow's page in the Web UI,
which also asks for a reason, then look at the history there.)

The last event, `WorkflowExecutionTerminated`, records the reason and who did it (`identity` shows
the CLI, or the Web UI user). Always give a reason: it's the note the next person reads.

SAY: One more "stuck" cause they've met: a Worker still running old code because nobody restarted
it after a change. When code doesn't seem to change anything, check every terminal for a Worker.

STOP

## Step 4: A teammate's feature arrives

SAY: Marketing's spring campaign: promo code `SPRING15` takes 15% off. A teammate wrote it and
it's been merged: a new optional `promoCode` input field and an `applyPromo` Activity. It's in
`checkpoints/start-4-3/`.

DO: tell the learner you'll copy `checkpoints/start-4-3/` over `app/src/` (it only adds to what
they have), and ask if that's OK.

STOP

DO: once they agree, copy it. Then have them read the changes: `promoCode` in
`shared.ts`, `applyPromo` at the bottom of `activities.ts`, the `if (request.promoCode)` in
`workflows.ts`, and the new `applyPromo` test.

DO (learner): `npm test` (six passing, including the teammate's harbor test), then restart the
Worker.

ASK: "The teammate tested harbor: $8.00 becomes $6.80. Anything in `applyPromo` that makes you
nervous about other prices?"

STOP

(Don't confirm or deny yet; let the next step answer it.)

## Step 5: Exercise 3, a booking that won't finish (REQUIRED)

DO (learner): book midtown with the code:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-4301 --input '{"customer":"Grace","zone":"midtown","promoCode":"SPRING15"}'
```

EXPECT: the Worker prints a `WARN ... Activity failed` line every few seconds. Each is one retry.

ASK: "It hasn't completed. Use `temporal workflow describe --workflow-id delivery-order-4301` to
find out why: which Activity, which attempt, and what's the last failure?"

STOP

They'll find `applyPromo` pending, its attempt count climbing, and `LastFailure` with
`Expected a whole number of cents, got 977.5` (plus a stack trace pointing into `activities.ts`).

DO (learner): `temporal workflow show --workflow-id delivery-order-4301`.

ASK: "Lesson 3.1 said something about the history of an Activity that keeps failing. What's the
last event now?"

STOP

(`ActivityTaskScheduled`: no event per attempt; the attempts live on the pending Activity.)

## Step 6: Reproduce it in a test

SAY: Before touching the code, capture the bug in a test, so the fix can be proven.

DO: add a test inside `describe('applyPromo', ...)` in `activities.test.ts`:

```typescript
  it('takes 15% off a midtown booking with SPRING15', async () => {
    const env = newEnv();
    const quote = await env.run(applyPromo, {
      quote: { zone: 'midtown', price: '$11.50', eta: '45 minutes' },
      promoCode: 'SPRING15',
    });
    assert.strictEqual(quote.price, '$9.78');
  });
```

DO (learner): `npm test`. One failing, with the same `Expected a whole number of cents, got 977.5`.

ASK: "Find the bug in `applyPromo`. Why does harbor work and midtown fail?"

STOP

SAY: 15% of 800 cents is exactly 120, but 15% of 1150 is 172.5, so the discounted price is 977.5
cents. `formatCents` rightly refuses half a cent. The fix is to round the discount, in
`applyPromo` in `activities.ts`: replace the line
`const discounted = cents - (cents * percent) / 100;` with:

```typescript
  const discounted = Math.round(cents - (cents * percent) / 100);
```

(Rounding 977.5 up to 978 gives $9.78. Which way to round money is a business decision; here it's
the customer's half-cent loss, which is worth asking marketing about.)

DO (learner): make the fix and run `npm test`: seven passing.

## Step 7: Deploy the fix into a running Workflow

ASK: "Booking 4301 is still retrying. Do you need to terminate and restart it, or will a Worker
restart be enough? Why is this different from lesson 3.3?"

STOP

SAY: A restart is enough. Changing an *Activity's* code doesn't change the Workflow's Commands, so
replay is unaffected; the next attempt just runs the new code. (In 3.3 it was the Workflow's code.)

DO (learner): restart the Worker and watch its output. Within about 10 seconds (the Retry Policy's
maximum wait) it logs `Promo applied (... price=$9.78)`. The booking then writes its receipt and
waits 30 seconds for the follow-up, so about 40 seconds after the restart, run
`npm run status -- delivery-order-4301`.

**Completed**, with `Grace, your parcel to midtown costs $9.78 ...`. In
`temporal workflow show --workflow-id delivery-order-4301 --detailed`, the `applyPromo`
`ActivityTaskStarted` event's `attempt` shows how many tries it took.

## Wrap-up

Compare `app/src/` with `checkpoints/after-4-3/`.

Update `PROGRESS.md` (check off 4.3 with today's date).

SAY (under 80 words): a Workflow stuck at `WorkflowTaskScheduled` has no Worker on its Task Queue;
terminate with a reason when nothing can be saved; an Activity bug shows up in `describe` while it
retries, and fixing the Activity code rescues the Workflow on the next attempt. Next, lesson 5.1:
getting ready for production. Say "start lesson 5.1".

STOP
