# Lesson 6.2: Wrap-up

**Covers (Interacting with Workflows):** Course review, self-check, next steps
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-6-1/`. Processes can be running or not; nothing here needs them.
**Ends with:** the course complete in `PROGRESS.md`.

## Learning goals

By the end the learner can:
- Explain, in their own words, the ways to talk to a running Workflow and when to use each.
- Know where to go next.

---

## Step 1: What they built

SAY: Show what a Parcel Pigeon booking does now, against the requests in
`company-context/PARCEL_PIGEON.md`:

```
bookDelivery(request)                 input: customer, zone, instructions?, promoCode?, account?
  handlers, set first: parcelDelivered (Signal), updateInstructions (Signal),
                       default Signal handler (warns), getStatus (Query)          2.1-3.1
  getQuote, applyPromo?, writeReceipt                         stage: quoted, receipt-written
  waitForCourier: withTimeout(45 s, requestCourier)           stage: awaiting-courier   5.3, 6.1
     requestCourier: completed or failed by the courier's app with a task token        6.1
     timeout: withdrawJob (non-cancellable), then fail with NoCourier                   5.3, 6.1
  condition: wait for parcelDelivered                         stage: out-for-delivery, delivered
  account? signal account-<name> with addCharge (external Signal)                       2.4
  sleep(30 s), sendFollowUp                                   stage: follow-up-sent
  canceled after the receipt: withdrawJob + sendCancellationNotice (non-cancellable)    5.1, 6.1
  Search Attributes: DeliveryZone (set at start), DeliveryStage (upserted)               4.1, 4.2

accountTab(state)   Workflow ID account-<name>, opened with Signal-With-Start            2.3
  addCharge (Signal) -> queue; Continue-As-New every 3 charges, carrying the queue; getTab (Query)
```

ASK: "Which way of talking to a booking would have been hardest to build without Temporal?"

STOP

## Step 2: Self-check

SAY: Five questions, one at a time. It's not graded; it's to find anything worth revisiting.
Follow rule 8 strictly: before correcting anything, quote their words that are wrong. If an
answer is right but incomplete, add the missing part without calling it a mistake.

Ask each, then STOP and wait for the answer before the next:

1. "A courier app sends a Signal with a misspelled name. What does the sender see, and what does
   the Workflow do?" (The sender is told it succeeded, and the Signal is recorded; with no handler
   for that name, the Workflow holds it and carries on, unless a default handler catches it.
   Lesson 2.2.)
2. "Why can't a Query handler change state or start an Activity, and who answers a Query on a
   completed Workflow?" (Queries aren't recorded in the history, so replay would never see the
   change; a Worker replays the history and runs the handler, so with no Worker the Query fails.
   Lesson 3.1.)
3. "Your entity Workflow continues as new. What happens to Signals it has received but not yet
   processed?" (They're lost unless they're carried in the new run's input. Lesson 2.3.)
4. "A cancel arrives while a booking is waiting. Why must the cleanup Activity run in
   `CancellationScope.nonCancellable`?" (The Workflow's root scope is canceled, so anything new
   started in it is canceled at once; the non-cancellable child scope ignores that. Lesson 5.1.)
5. "Polling Activity with heartbeats, or asynchronous completion: what's the trade-off you saw?"
   (Polling holds a Worker slot but hears cancels and resumes from heartbeat details; async
   completion frees the slot, but nothing on the Worker hears a cancel, so the Workflow must clean
   up, and a silent outside system is only noticed at a timeout. Lessons 5.2 and 6.1. An outside
   system can heartbeat with `client.activity.heartbeat`, which carries details to a retry and
   hears a cancel; this app's courier app doesn't, so don't say async completion can't do it.)

STOP after each question. Keep each reply to an answer under 80 words, and don't attach side
points to it. After the last, record any topic they struggled with in `PROGRESS.md`
under "Things I found confusing," and offer to revisit that lesson.

## Step 3: Updates, in one turn

SAY: One message type this course didn't use: **Updates**. An Update is like a Signal that also
returns a result (or an error) to the sender, and can have a validator that rejects it before
anything is recorded. In SDK 1.27 it's `defineUpdate`, `setHandler`, and `handle.executeUpdate`,
and there's Update-With-Start, the Update counterpart to Signal-With-Start. This course used the
Signal-and-Query design the class course teaches; "change the instructions and tell me if that
worked" would be a natural Update. https://docs.temporal.io has the details.

ASK: "Which of this course's Signals would you turn into an Update, and why?"

STOP

Confirm their choice in a sentence or two (or gently say why it fits a Signal better), then STOP.
Give the next step in the next turn.

## Step 4: Where to go next

SAY: Pick only the two or three most relevant to what they told you in lesson 1.1:
- **Versioning**: most lessons here changed `bookDelivery`'s Commands, which is why they started
  by terminating old bookings. The real answer is versioning Workflow code (patching, Worker
  Versioning). Only if `PROGRESS.md` says they took 102 here: that's what 102's replay test guards
  against; `replay.test.ts` is still in the app and fails on a history from before a change like
  lesson 6.1's.
- **Long-running Workflows**: Continue-As-New in depth, for entity Workflows like `accountTab`.
- **Updates** (just above), and the docs on message handlers that `await`.
- Temporal's own free courses at https://learn.temporal.io, which this course follows in outline.

ASK: "Which of those would you want to learn next, and what would you build with it?"

STOP

## Wrap-up

Update `PROGRESS.md`: check off 6.2 with today's date, and add a line `Course complete`.

SAY (under 80 words): congratulate them; they can now signal, query, find, cancel, and hand off
work from running Workflows. Remind them the processes can be stopped (Ctrl+C in each terminal;
the dev server's data goes with it) and that `CHEATSHEET.md` stays as a reference.

STOP
