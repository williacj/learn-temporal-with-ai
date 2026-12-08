# Lesson 1.2: What Can Go Wrong

**Covers (Crafting an Error Handling Strategy):** Platform failures vs application failures; the
three kinds of failure (transient, intermittent, permanent); forward and backward recovery;
idempotence as an idea; what the course will use for each
**Time:** about 10 minutes
**Starts from:** `app/src/` as shipped; all four processes running.
**Ends at:** the same code (no code changes); the payment service back in `normal` mode.

## Learning goals

By the end the learner can:
- Tell a platform failure from an application failure, with an example of each.
- Sort a failure into transient, intermittent, or permanent, and say what that means for retrying.
- Say why "the reply got lost" is the dangerous case for a step that charges money.

---

## Step 0: State check (instructor)

`app/src/` should match the shipped start state (no `chargeCard` in `activities.ts`). Check the
payment service: `curl -s localhost:4546/health` should report `"mode":"normal"`.

## Step 1: Failures and errors

SAY: Finance wants Parcel Pigeon to charge the card when a customer books. Before writing any
code, it pays to list what can go wrong, because each kind of trouble wants a different answer.
Two words to keep apart: a **failure** is what happened (the processor didn't charge the card);
an **error** is how code reports it (an exception thrown, a status code returned).

ASK: "Think of 'charge the customer's card' as one step. List three different ways it could go
wrong."

STOP

(Anything reasonable: the network drops, the processor is down, it's overloaded, the card is
declined, the card number is wrong, the request times out, the charge happens but the answer never
arrives. Keep their list; you'll sort it in a minute.)

## Step 2: Words for sorting them

SAY: Two ways to sort a failure. First, by **where it comes from**:
- A **platform failure** comes from the machinery: a network drop, a service that's down or
  overloaded, a timeout, a crashed process. Nothing about the request itself is wrong.
- An **application failure** is the business saying no, or a bug: a declined card, an unknown
  card, an input that makes no sense.

ASK: "Where does 'the card is declined' come from: platform or application?"

STOP

(Application: the processor worked fine and the bank said no. Confirm or correct in one sentence,
then go on in a new turn.)

SAY: Second, by **whether trying again helps**:
- **Transient**: gone on the next try, a moment later.
- **Intermittent**: comes back if you wait first, sometimes a while.
- **Permanent**: no retry will fix it; something (or someone) has to change.

ASK: "Pick one item from your list and place it on both scales."

STOP

Accept any reasoned answer. Only correct a clear contradiction, such as calling a declined card
transient.

## Step 3: Meet the payment service: approved and declined

SAY: The payment service in `app/payment-service/` plays the card processor. It knows two cards:
`card-1111` (approved) and `card-0002` (declined). Try both, straight from the terminal (in any
folder):

DO (learner):

```bash
curl -s -X POST localhost:4546/charges -H 'content-type: application/json' -d '{"reference":"try-1","customer":"Ada","card":"card-1111","amountCents":800}'
curl -s -X POST localhost:4546/charges -H 'content-type: application/json' -d '{"reference":"try-2","customer":"Bo","card":"card-0002","amountCents":800}'
```

The first returns a charge: `{"id":"ch_1","reference":"try-1",...,"refunded":false,...,"replayed":false}`
(the ID number depends on how many charges came before). The second returns
`{"error":"card_declined","message":"Card card-0002 was declined"}`, with HTTP status 402 (add
`-i` to see the status line, if they're curious). The payment service's terminal logs a line for
each, with a time stamp.

ASK: "You already placed the decline as an application failure. On the other scale: transient,
intermittent, or permanent?"

STOP

Answer key: permanent for this card: asking again gets the same answer. (If they bring up the
source again, a few words are enough: application, as settled in Step 2.) Mention in passing that
an unknown card, such as `card-9999`, gets HTTP 404 `unknown_card`: also application, also permanent (bad input).

## Step 4: Two kinds of bad minute

SAY: Now make the processor misbehave. `POST /mode?set=hiccup` makes the next two requests fail
with HTTP 503 ("service unavailable"), after which it recovers by itself. `busy` turns callers
away with HTTP 429 ("too many requests") for 20 seconds, with a `Retry-After` header saying how
long to wait.

DO (learner): hiccup first, three charges in a row:

```bash
curl -s -X POST "localhost:4546/mode?set=hiccup"
curl -s -X POST localhost:4546/charges -H 'content-type: application/json' -d '{"reference":"try-3","customer":"Ada","card":"card-1111","amountCents":800}'
```

(Run the second command three times.) The first two say
`{"error":"processor_unavailable","message":"The card processor had a hiccup"}`; the third
succeeds.

DO (learner): then busy, and one charge right away:

```bash
curl -s -X POST "localhost:4546/mode?set=busy"
curl -s -X POST localhost:4546/charges -H 'content-type: application/json' -d '{"reference":"try-4","customer":"Ada","card":"card-1111","amountCents":800}'
```

It answers `{"error":"rate_limited","message":"Too many requests; retry after 20 seconds"}` (the
number counts down if they repeat it). After 20 seconds it's back to normal by itself, and the
payment log says `busy period over; mode is normal again` on the next request.

ASK: "Classify both: platform or application, and which of the three kinds?"

STOP

Answer key: both are platform failures. `hiccup` is transient. `busy` is intermittent: it does
clear, but only after a wait, and the processor even says how long. If they call `busy`
transient but add "after a wait," that's the same idea; accept it.

## Step 5: The long outage

DO (learner):

```bash
curl -s -X POST "localhost:4546/mode?set=down"
curl -s -X POST localhost:4546/charges -H 'content-type: application/json' -d '{"reference":"try-5","customer":"Ada","card":"card-1111","amountCents":800}'
```

It answers `{"error":"processor_unavailable","message":"The card processor is unavailable"}`, and
keeps answering that until someone sets another mode. `curl -s localhost:4546/health` now shows
`"mode":"down"`.

ASK: "Same question for `down`. From the caller's side, which kind is it?"

STOP

Answer key: a platform failure. There's no single right kind, and you must not mark a reasoned
answer wrong here. From the caller's side it looks intermittent with an unknown length; if it lasts
long enough, it is permanent until someone fixes it. Either answer is fine if it mentions time. The
point to land: **retrying needs a time limit**, because "wait and try again" can't go on forever
while a customer waits. Lesson 3.2 adds one.

DO (learner): put it back:

```bash
curl -s -X POST "localhost:4546/mode?set=normal"
```

## Step 6: The lost reply

SAY: One failure is worse than the rest. **Idempotent** means doing something twice has the same
effect as doing it once. "Mark this booking as paid" is idempotent: run it twice and the booking
is still just paid. "Add $8 to the customer's bill" is not: run it twice and they owe $16. Charging
a card is the second kind: each charge request takes money again.

ASK: "Predict: the processor charges the card, then the reply gets lost on the way back (the
network drops, or it takes too long and the caller gives up). The caller tries again. What
happens?"

STOP

SAY: Two charges. The caller can't tell "it didn't happen" from "it happened and I didn't hear".
Temporal runs an Activity **at least once**: if an attempt times out or its Worker dies before
reporting, the Activity runs again. Lesson 3.2 makes exactly this happen to a real booking, and
lesson 3.3 fixes it.

## Step 7: The map of tools

SAY: Show how the course answers each kind (a code block). Before the block, one more pair of
words, briefly: **forward recovery** is retrying until the step succeeds and carrying on;
**backward recovery** is undoing what was already done. Every row but the last is forward; the
last row (Part 4) is backward.

```
Transient, intermittent         retry with growing waits: a Retry Policy          3.1
Permanent (a decline)           don't retry: non-retryable errors                  2.1, 3.1
"Too long" (an outage)          stop after a time limit: timeouts                  3.2
Retried steps that move money   make them safe to repeat: idempotency keys         3.3
A step that dies mid-way        notice fast and resume: heartbeats                 3.4
Can't finish at all             undo what was done: compensations (Saga)           4.1, 4.2
```

ASK: "So for the declined card, which tool from that list should the booking use, and why not a
retry?"

STOP

(Non-retryable errors: retrying a permanent failure only wastes time, and here it could annoy the
bank. Lesson 2.1 builds it.)

## Wrap-up

Check silently that `curl -s localhost:4546/health` shows `"mode":"normal"` (set it back if not;
don't report the check in the wrap-up).

Update `PROGRESS.md` (check off 1.2 with today's date).

SAY (under 80 words): failures sort by source (platform or application) and by whether a retry
helps (transient, intermittent, permanent); a lost reply makes a retried charge dangerous. Next,
lesson 2.1: charging the card for real, and making a decline stop at once while an outage is
retried. Say "start lesson 2.1".

STOP
