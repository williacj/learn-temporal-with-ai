# Lesson 4.3: Wrap-up

**Covers (Crafting an Error Handling Strategy):** Course review, self-check, next steps
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-4-2/`. Processes can be running or not; nothing here needs them.
**Ends with:** the course complete in `PROGRESS.md`.

## Learning goals

By the end the learner can:
- Explain, in their own words, the handful of decisions an error handling strategy is made of.
- Know where to go next.

---

## Step 1: What they built

SAY: Show what a booking does now, against the requests in `company-context/PARCEL_PIGEON.md`
(a code block):

```
bookDelivery(request)          customer, zone, card, instructions?, promoCode?
  no card                      ApplicationFailure MissingCard: Failed, nothing charged     2.2
  getQuote, applyPromo?        as in Temporal 102
  chargeCard                   own Retry Policy (2 s, x2, max 30 s), stops at once on       2.1-3.3
                               CardDeclined / UnknownCard, gives up after 30 s,
                               idempotency key from the run ID and Activity ID
     undo: refundCharges       retries until it works                                       4.1
  dispatchCourier              heartbeats, resumes after a crash, NoCourierAvailable is     3.4, 4.2
                               non-retryable, stops promptly when canceled
     undo: releaseCourier      retries until it works                                       4.1
  writeReceipt, 30 s, sendFollowUp
  on failure or cancel         undo in reverse, shielded from cancellation, then rethrow    4.1, 4.2

client: "Booking failed: <reason>" in one line                                               2.2
```

ASK: "Which of those decisions would you have got wrong without seeing the failure happen first?"

STOP

## Step 2: Self-check

SAY: Five questions, one at a time. It's not graded; it's to find anything worth revisiting.
Follow rule 8 strictly: before correcting anything, quote their words that are wrong. If an
answer is right but incomplete, add the missing part without calling it a mistake.

Ask each, then STOP and wait for the answer before the next:

1. "A declined card and a processor outage both fail `chargeCard`. Which is retried, and who
   decided that in the finished app?" (The outage is retried; the decline isn't, because the
   booking's Retry Policy lists `CardDeclined` in `nonRetryableErrorTypes`: the caller decided.
   Lessons 2.1 and 3.1.)
2. "Workflow code throws a plain `Error`. What's the booking's status, and how is that different
   from throwing an `ApplicationFailure`?" (Running, with its Workflow Task retried until a fix is
   deployed; an `ApplicationFailure` fails the Workflow Execution: Failed, closed. Lesson 2.2.)
3. "Why does `chargeCard` need an idempotency key, and what happens to the key if you reset the
   booking to before the charge?" (Activities run at least once: a timed-out attempt may already
   have charged. A reset starts a new run, with a new run ID, so a new key, and a second charge.
   Lessons 3.2 and 3.3. Give only this; don't add advice on cleaning up after a reset.)
4. "What does a heartbeat timeout give you that start-to-close alone doesn't?" (A crashed attempt
   is noticed within seconds instead of at start-to-close, and with heartbeat details the retry
   resumes instead of starting over. Heartbeats also carry cancellation. Lessons 3.4 and 4.2.
   Rule 9: describe what their own 4.2 run did only if this conversation or `PROGRESS.md` shows
   it; the asks stop mid-ask in some runs and between asks in others. Otherwise say it generally.)
5. Spot the bug. Show this, then ask: "A booking failed, and its history blames
   `notifyOperations`, not the step that really broke. What went wrong, and how would you fix it?"

   ```typescript
   } catch (err) {
     await notifyOperations(`Booking failed: ${err}`); // an Activity that can itself fail
     throw err;
   }
   ```

   (If `notifyOperations` throws, its error escapes the `catch` and replaces the booking's real
   failure; nobody learns why the booking failed. Wrap the extra call in its own `try`/`catch`
   that logs and carries on, as 4.1's undo loop does, then rethrow the original. Same family as
   2.2's swallowed error: a handler must never hide the failure it handles.)

STOP after each question. After the last, record any topic they struggled with in `PROGRESS.md`
under "Things I found confusing," and offer to revisit that lesson.

## Step 3: Where to go next

SAY: Pick the two or three most relevant to their answer in Step 1 and anything in `PROGRESS.md`:
- **Messages** (Signals, Queries, Updates): for example, canceling a booking with an Update that
  answers "refunded" or "too late", instead of a blunt cancel.
- **Versioning** Workflow code while executions are in flight: every edit in this course changed
  `bookDelivery`, which is safe only for bookings that start afterwards.
- **Securing application data**: card references, customer names, and failure messages are all
  stored in plain text in the Event History; payload and failure encryption keeps their contents
  unreadable to the Temporal Service.
- Temporal's documentation on failures, retries and timeouts at https://docs.temporal.io, and
  Temporal's own free courses at https://learn.temporal.io, which this course follows in outline.

ASK: "Which of those would you want to learn next, and what would you build with it?"

STOP

## Wrap-up

Update `PROGRESS.md`: check off 4.3 with today's date, and add a line `Course complete`.

SAY (under 80 words): congratulate them; every failure in Parcel Pigeon's booking now ends in a
decision they made on purpose. Remind them the processes can be stopped (Ctrl+C in each
terminal), the dev server's data and the services' ledgers go with them, and `CHEATSHEET.md` stays
as a reference. If anything in the course was wrong or confusing, an issue on the course
repository helps the next learner.

STOP
