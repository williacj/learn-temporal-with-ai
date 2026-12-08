# Lesson 3.4: What Stays Plain

**Covers (Securing Application Data):** Working with sensitive data: what encryption can't cover,
Search Attributes, naming
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-3-3/`; dev server, courier service, Worker, and Codec Server
(no token) running. **Ends with:** no code changes; one Search Attribute registered on the dev
server.

## Learning goals

By the end the learner can:
- List what the Temporal Service can read about a booking even with every converter and codec on.
- Explain why Search Attributes can't be encrypted, and what belongs in them and in Workflow IDs.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-3/`. Order number in this lesson: 3401.

## Step 1: Predict

ASK: "Booking 3302 has encrypted payloads and an encoded failure. Name three things about it that
the Temporal Service, or anyone who can open its UI, can still read."

STOP

DO (learner): check their list against the history with no codec endpoint:
`temporal workflow show --workflow-id delivery-order-3302 --detailed`. Let them find what they can.

SAY: 3302 failed on its first Workflow Task, so its history has no Activities or Timers. For those,
look at a booking that completed: the same command for `delivery-order-2202` (or any completed
booking).

ASK: "What did you find that's readable? List everything you spotted."

STOP

## Step 2: The full list

SAY: The Service has to run the Workflow, so it has to read everything it acts on. Tick off what
they found, then give only the items below they didn't find (one line each), not the whole list:

- **Workflow ID** (`delivery-order-3302`) and **Workflow type** (`bookDelivery`)
- **Task Queue** (`parcel-pigeon`)
- **Activity types and IDs** (`getQuote`, `writeReceipt`, ... in 2202)
- **Signal, Query and Update names** (this app has none, but their *arguments* are payloads and
  are encrypted)
- **Timer durations** (2202's 30-second follow-up)
- **Failure types** (3302's `InstructionsTooLong`) and the fact that something failed
- **Search Attributes** (Step 3)
- **Identities** of clients and Workers (`parcel-pigeon-website`)
- **Timestamps** of every event, and **sizes**: of each payload, and of the whole history
- **Key IDs** (`key-1`), readable on purpose so the right key can be found (lesson 4.1)
- **Payload headers** (this app sets none)

(Only if asked about headers: in SDK 1.27 they go through codecs only if the Worker opts in with an
experimental option (`codecHeaders`), which is off by default, and even then headers a client sets
are not encoded.)

Memos, on the other hand, are payloads, and the codecs encrypt them like inputs.

And outside Temporal entirely: the Worker's logs and the receipt files, which hold names and
instructions in plain text.

ASK: "Which item on that list surprised you most, and could it reveal anything about Lantern &
Vale's clients?"

STOP

## Step 3: Search Attributes, predict then run

SAY: A **Search Attribute** is an indexed field on a Workflow Execution that `temporal workflow
list --query` can filter by. Support asks for one: find bookings by customer name.

DO (learner): register it on the dev server:

```bash
temporal operator search-attribute create --name CustomerName --type Keyword
```

It prints `Search attributes have been added`.

SAY: This time, start a booking from the CLI, the way support might start one by hand. With
`--codec-endpoint`, the CLI sends the input through the Codec Server's `/encode`, so it's encrypted
like the app's own bookings.

ASK: "The input will be encrypted. What about the Search Attribute, `CustomerName="Ada"`?"

STOP

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-3401 --input '{"customer":"Ada","zone":"harbor","instructions":"gate code 4417"}' --search-attribute 'CustomerName="Ada"' --codec-endpoint http://localhost:4546
```

The Codec Server logs one `POST /encode namespace=default payloads=1 auth=no -> 200`; the Worker
logs `Booking started (customer=Ada zone=harbor)` as usual.

DO (learner): `npm run payloads -- delivery-order-3401`. Event 1's `input[0]` is
`binary/encrypted`, `key-1`; and there's a line for
`searchAttributes.indexedFields.CustomerName`, `json/plain`, with `"Ada"` in plain sight.

STOP

DO (learner): support's whole point was searching by name:
`temporal workflow list --query "CustomerName='Ada'"`

ASK: "What does it find, and what does that tell you about who can read that field?"

STOP

(It finds 3401. The Service evaluated the query itself, so it can read the value.)

SAY: Search Attributes are never sent through codecs, and can't be: the Service has to read them to
index and filter by them. (In testing, an SDK client with the codec also stored them in plain JSON.)
`temporal workflow describe --workflow-id delivery-order-3401` shows `Ada` with or without a codec
endpoint.

## Step 4: What to put where

SAY: The rule that follows: put only opaque identifiers in anything the Service must read. A Search
Attribute `CustomerId = c-20931` lets support find bookings without telling the Service who the
customer is. The same goes for Workflow IDs: `delivery-order-3401` is fine;
`delivery-ada-lovelace-gate-4417` would publish a name and a gate code in every list, log and URL.

ASK: "Parcel Pigeon's Workflow ID is `delivery-order-<order number>`. Is that safe by this rule?
What would make an order number unsafe?"

STOP

(Safe, as long as the order number means nothing by itself. An ID built from a phone number,
email address, or name would not be.)

DO: let 3401 finish on its own (about 30 seconds after it started); it's a normal booking.

DO (learner), once the follow-up timer has passed: `npm run status -- delivery-order-3401`. Then
confirm it yourself with `temporal workflow describe --workflow-id delivery-order-3401` before the
wrap-up; if it still says Running, wait a little and check again rather than taking their word.
Expected: `Status: COMPLETED`.

STOP

## Wrap-up

Update `PROGRESS.md` (check off 3.4 with today's date).

SAY (under 80 words): encryption hides payload contents, but IDs, names, types, Search Attributes,
timings and sizes stay readable because the Service needs them, so keep customer data out of all
of them. Next, lesson 4.1: rotating keys without stranding bookings. Say "start lesson 4.1".

STOP
