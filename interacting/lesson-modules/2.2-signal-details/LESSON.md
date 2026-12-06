# Lesson 2.2: Changing a Booking in Flight

**Covers (Interacting with Workflows):** A second Signal, what happens to a Signal with no
handler, the default Signal handler, registering handlers before the first `await`, common issues
with Signals
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-2-1/`; dev server, courier service, and Worker running.
**Ends at:** `checkpoints/after-2-2/`.

## Learning goals

By the end the learner can:
- Add a Signal that changes Workflow state the result depends on.
- Explain what happens to a Signal whose name has no handler, and catch it with a default handler.
- Say why handlers are registered at the top of a Workflow.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-1/`. Check for running bookings
(`temporal workflow list --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"'`);
if there are any, offer to terminate them as `AGENTS.md` describes.

## Step 1: A second Signal

SAY: Customers book, then remember the door code. They want to change the delivery instructions
while the booking runs. A Signal fits: news from outside that changes the booking's state.

DO: three edits.

1. `messages.ts`:

```typescript
// Signal: the customer changed the delivery instructions (lesson 2.2).
export const updateInstructionsSignal = defineSignal<[string]>('updateInstructions');
```

2. `shared.ts`: add to `BookingResult`:

```typescript
  // The instructions the booking ended with, after any updateInstructions Signals (lesson 2.2).
  instructions?: string;
```

3. `workflows.ts`: import `updateInstructionsSignal`. Under the first handler:

```typescript
  let instructions = request.instructions;
  setHandler(updateInstructionsSignal, (newInstructions) => {
    instructions = newInstructions;
    log.info('Instructions changed', { instructions });
  });
```

and return `instructions` in the result as well.

DO (learner): `npm run typecheck`, then restart the Worker.

STOP

## Step 2: Change the instructions

SAY: Next they'll book 62201 with the instructions "Ring the bell", wait until the receipt is
written, then send the door code. The receipt Activity is given `request.instructions`, the
booking's original input; the result returns the `instructions` variable the handler changes.

ASK: "Which instructions will end up in the receipt file, and which in the booking's result?"

STOP

DO (learner): start the booking, and wait until the Worker logs `Receipt written; waiting for
delivery`:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-62201 --input '{"customer":"Ada","zone":"harbor","instructions":"Ring the bell"}'
```

Then change the instructions:

```bash
temporal workflow signal --workflow-id delivery-order-62201 --name updateInstructions --input '"Door code 4521, leave it inside"'
```

The Worker logs `Instructions changed (instructions=Door code 4521, leave it inside)`. Note the
input: a Signal whose payload is a plain string is sent as a JSON string, quotes included.

STOP

SAY: Compare with their prediction. The receipt file (`app/receipts/delivery-order-62201.txt`)
keeps "Ring the bell": it was written from the original input, before the change. The result will
carry the new instructions. Leave 62201 waiting; it's needed next.

## Step 3: A typo in the courier app (REQUIRED)

SAY: A courier app build went out with a typo: it sends `parcelDeliverd`.

ASK: "Predict: a Signal named `parcelDeliverd` is sent to 62201. What does the CLI say, what does
the Worker print, and what happens to the booking?"

STOP

DO (learner):

```bash
temporal workflow signal --workflow-id delivery-order-62201 --name parcelDeliverd --input '{"courier":"Rosa"}'
temporal workflow show --workflow-id delivery-order-62201
temporal workflow list --query 'WorkflowId = "delivery-order-62201"'
```

The CLI says `Signal workflow succeeded`. The history has a new `WorkflowExecutionSignaled` and a
Workflow Task after it. The Worker prints nothing. The booking is still `Running`, still waiting
for delivery.

SAY: The Temporal Service doesn't know which names a Workflow handles, so it accepts and records
any Signal. In the Workflow, the SDK holds a Signal that has no handler, in case a handler for
that name is registered later. Nothing tells anyone; the courier thinks the parcel is marked
delivered.

STOP

## Step 4: A default handler

SAY: `setDefaultSignalHandler` registers one handler for every Signal name that has no handler of
its own. Here it can at least make the typo visible.

DO: `workflows.ts`: import `setDefaultSignalHandler`, and after the other handlers:

```typescript
  // Any Signal name without its own handler lands here, so a typo shows up in the Worker's log.
  setDefaultSignalHandler((signalName) => {
    log.warn('Signal with no handler', { signalName });
  });
```

ASK: "Once that's in, run `npm run typecheck` and restart the Worker. Then predict: you send the
same `parcelDeliverd` Signal to 62201 again. How many `Signal with no handler` warnings will the
Worker print, counting the typo Signal already in the history?"

STOP

DO (learner): send the typo Signal again (the same `parcelDeliverd` command as before).

STOP

The Worker logs `WARN [delivery-order-62201] Signal with no handler (signalName=parcelDeliverd)`.

ASK: "The first typo Signal is in the history too. Why didn't the restarted Worker warn about that
one?"

STOP

SAY: That part of the history was replayed when the booking next moved, and the Workflow logger
stays quiet during replay. Only the new Signal reached the handler for the first time.

DO (learner): deliver it properly, then read the result after the follow-up:

```bash
npm run deliver -- 62201 Rosa
temporal workflow result --workflow-id delivery-order-62201
```

After about 30 seconds the result shows `"deliveredBy":"Rosa"` and
`"instructions":"Door code 4521, leave it inside"`.

STOP

## Step 5: Handlers first

SAY: One rule, and why. Register every handler at the top of the Workflow, before the first
`await`. A Signal can arrive at any time, even in the same Workflow Task that starts the
Workflow. Signals that arrive before their handler exists are held and handed over as soon as the
handler is registered, but a handler registered late may miss the moment the code needed it.
Registering them all first means none of that can matter.

ASK: "Suppose someone moved the `parcelDelivered` handler down to just after the
`await condition(() => delivery !== undefined)` line. What would a booking do when the courier
signals?"

STOP

SAY: It would wait forever: the Signal is held, but its handler is only registered after the
wait, and the wait only ends once the handler has run. Placed earlier but still late (say, after
`writeReceipt`) it would happen to work, because held Signals reach their handler when it's
registered; at the top, there's nothing to reason about.

## Step 6: The test

ASK: "Will the test still pass?"

STOP

DO (learner): `npm test`: still `6 passing`, `1 pending`. Nothing it checks changed.

DO: extend it as in `checkpoints/after-2-2/workflows.test.ts` (in **You drive** mode, copy it; two
turns, as `AGENTS.md` says). What's new: the booking starts with `instructions: 'Ring the bell'`, the test
sends `updateInstructionsSignal` with `'Door code 4521'` before the delivery Signal, and asserts
`result.instructions`.

DO (learner): `npm test`: `6 passing`, `1 pending`.

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-2/`.
Do this silently: mention it only if something differs, and fix that before the wrap-up
message.

Update `PROGRESS.md` (check off 2.2 with today's date).
Don't mention either in the wrap-up message.

SAY (under 80 words): any Signal name is accepted and recorded, handled or not; a default handler
makes strays visible; register handlers first. Next, lesson 2.3: one long-running tab per
business account, opened with Signal-With-Start. Say "start lesson 2.3".

STOP
