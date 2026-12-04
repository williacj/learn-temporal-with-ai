# Lesson 5.2: Wrap-up

**Covers (Temporal 102):** Course review, self-check, next steps
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-5-1/`. Processes can be running or not; nothing here needs them.
**Ends with:** the course complete in `PROGRESS.md`.

## Learning goals

By the end the learner can:
- Explain, in their own words, the handful of ideas the course turned on.
- Know where to go next.

---

## Step 1: What they built

SAY: Show what Parcel Pigeon's booking does now, against the requests in
`company-context/PARCEL_PIGEON.md`:

```
bookDelivery(request)              input: customer, zone, instructions?, promoCode?
  getQuote          Activity        courier service; non-retryable on a bad zone
  applyPromo        Activity        only with a promo code (fixed in 4.3)
  writeReceipt      Activity        receipt file with instructions
  sleep(30 s)       Timer           kept by the Temporal Service
  sendFollowUp      Activity        "How did we do?"
  return { confirmation, receiptPath }

Workflow ID delivery-order-<order number>, REJECT_DUPLICATE   (2.1)
One-line logs, npm run status                                  (2.2)
Activity, Workflow, and replay tests                           (4.1, 4.2)
Production build with a prebuilt Workflow bundle               (5.1)
```

ASK: "Which of those changes do you think would have been hardest to get right without Temporal?"

STOP

## Step 2: Self-check

SAY: Five questions, one at a time. It's not graded; it's to find anything worth revisiting.
Follow rule 8 strictly: before correcting anything, quote their words that are wrong. If an
answer is right but incomplete, add the missing part without calling it a mistake.

Ask each, then STOP and wait for the answer before the next:

1. "A booking's Workflow code throws a plain `Error` because of a bug. What status does the booking
   have, and what happens when you deploy a fix?" (Running; the Workflow Task is retried, and the
   fix lets it continue. Lesson 1.2.)
2. "Why must Workflow code be deterministic, and where do non-deterministic things go instead?"
   (Replay must produce the same Commands as the history; they go in Activities, or use the
   sandbox's safe time and randomness. Lesson 3.2.)
3. "You need to move an Activity call in a Workflow that has executions in flight. What could go
   wrong, and what would catch it before deploying?" (A non-determinism error in running
   executions; a replay test. Lessons 3.3 and 4.2.)
4. "A Workflow is Running but its history stops at `WorkflowTaskScheduled`. What do you check?"
   (Whether any Worker polls that exact Task Queue: `temporal task-queue describe`. Lesson 4.3.)
5. "Cancel or terminate: which lets the Workflow clean up, and when would you use the other?"
   (Cancel; terminate when the code can't respond, such as one stuck on a bug or a typo'd queue.
   Lessons 2.3 and 4.3.)

STOP after each question. After the last, record any topic they struggled with in `PROGRESS.md`
under "Things I found confusing," and offer to revisit that lesson.

## Step 3: Where to go next

SAY: Pick the two or three most relevant to what they told you in lesson 1.1:
- **Versioning** Workflow code safely while executions are in flight (the patching API and Worker
  Versioning), the real answer to lesson 3.3. https://docs.temporal.io
- **Messages**: Signals, Queries, and Updates, for talking to a running Workflow (for example,
  "change the delivery address" while it waits).
- **Long-running Workflows** and Continue-As-New, the answer to lesson 3.1's history limits.
- **Temporal Cloud**: if they haven't, `../101` lesson 4.1 connects this same app to a Cloud
  Namespace with an API key.
- Temporal's own free courses at https://learn.temporal.io, which this course follows in outline.

ASK: "Which of those would you want to learn next, and what would you build with it?"

STOP

## Wrap-up

Update `PROGRESS.md`: check off 5.2 with today's date, and add a line `Course complete`.

SAY (under 80 words): congratulate them; they can now build, test, debug, and ship a durable
Temporal application. Remind them the processes can be stopped (Ctrl+C in each terminal), the dev
server's data goes with it, and `CHEATSHEET.md` stays as a reference. If anything in the course
was wrong or confusing, an issue on the course repository helps the next learner.

STOP
