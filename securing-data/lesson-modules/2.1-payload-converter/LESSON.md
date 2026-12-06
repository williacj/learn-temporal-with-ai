# Lesson 2.1: A Custom Payload Converter

**Covers (Securing Application Data):** Custom payload converters, using a custom payload converter,
composite data converters (hands-on exercise 1, converter part)
**Time:** about 25 minutes
**Starts from:** `app/src/` as shipped; dev server, courier service, and Worker running.
**Ends at:** `checkpoints/after-2-1/`.

## Learning goals

By the end the learner can:
- Explain why a `Date` doesn't survive the default JSON conversion, and why the types didn't catch it.
- Write a payload converter and combine it with the SDK's own in a composite converter.
- Say why `payloadConverterPath` is a path, and why a fix to conversion can't rescue a history
  already written.

---

## Step 0: State check (instructor)

Compare `app/src/` with the shipped start state (`data-converter.ts` still `{}`). `npm test` should
show 6 passing, 1 pending. Order numbers in this lesson: 2101 and 2102.

## Step 1: Dispatch's request

SAY: Dispatch wants customers to choose a pickup time. In real life it would come from the website;
here the client picks one: an hour from now, rounded up to the quarter hour. The Workflow adds it
to the confirmation.

DO: two small edits now, one more next turn (in **You drive** mode, the learner types them).

In `shared.ts`, inside `DeliveryRequest`, after the `promoCode` field:

```typescript
  // Added in lesson 2.1 (dispatch): when the courier should collect the parcel.
  pickupAt?: Date;
```

In `client.ts`, right after the line that reads `process.argv.slice(2);`:

```typescript
  // Pickup: an hour from now, rounded up to the next quarter hour (lesson 2.1).
  const QUARTER_HOUR = 15 * 60 * 1000;
  const pickupAt = new Date(Math.ceil((Date.now() + 60 * 60 * 1000) / QUARTER_HOUR) * QUARTER_HOUR);
```

and in the same file change `args: [{ customer, zone, instructions }],` to
`args: [{ customer, zone, instructions, pickupAt }],`.

STOP

## Step 1b: Use it in the Workflow

DO: in `workflows.ts`, inside `bookDelivery`, replace the line that starts `const confirmation =` with:

```typescript
  let confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
  if (request.pickupAt) {
    // UTC, so the text doesn't depend on the Worker machine's time zone.
    const time = `${twoDigits(request.pickupAt.getUTCHours())}:${twoDigits(request.pickupAt.getUTCMinutes())}`;
    confirmation += ` Pickup at ${time} UTC.`;
  }
```

and add at the very bottom of the file:

```typescript
function twoDigits(n: number): string {
  return String(n).padStart(2, '0');
}
```

DO (learner): `npm run typecheck`. It passes.

STOP

## Step 2: Predict, then run

ASK: "TypeScript is happy. Restart the Worker and book order 2101. What do you predict the
confirmation will say?"

STOP

EXPECT: tell them before they run it: the Worker will print a `WARN` line that says
`Workflow failed`, followed once or twice by a very long, colored line from the SDK's core. The
`WARN` line keeps repeating.
Despite the wording, the booking has not failed; that's the point of the step.

DO (learner): restart the Worker (Ctrl+C, `npm run worker`), then in a spare terminal:

```bash
npm run client -- Ada harbor 2101 "ring twice"
```

The client prints `Started Workflow delivery-order-2101` and keeps waiting. The Worker prints
`WARN [delivery-order-2101] Workflow failed (error=request.pickupAt.getUTCHours is not a function)`,
a few times in the first second, then every 10 seconds or so, further apart over time.

ASK: "Leave that client waiting. Check `npm run status -- delivery-order-2101`. What status does
the booking have, and why not Failed?"

STOP

SAY: `Status: RUNNING`. Calling a method that doesn't exist is a bug in Workflow code, so it fails
the **Workflow Task**, not the Workflow: Temporal keeps the booking Running and retries the task,
hoping for a fixed Worker. (The SDK's log line says "Workflow failed", but the history is what
counts.)

## Step 3: What actually arrived

DO (learner):

```bash
temporal workflow show --workflow-id delivery-order-2101 --detailed
```

ASK: "Look at `input[0].pickupAt` in event 1, and at the `WorkflowTaskFailed` event. What type of
value arrived in the Workflow?"

STOP

SAY: `input[0].pickupAt: 2026-...T..:..:00.000Z`: a string, not a `Date`. JSON has no date type:
`JSON.stringify` turns a `Date` into an ISO string, and `JSON.parse` leaves it a string. The
`WorkflowTaskFailed` event shows `failure.message: request.pickupAt.getUTCHours is not a function`.
TypeScript's types disappear at runtime, so `pickupAt?: Date` was a promise the default converter
couldn't keep.

## Step 4: Where conversion is configured

SAY: Remember `data-converter.ts`, empty since lesson 1.1. Every process that turns values into
payloads or back must agree on how, so it's already imported everywhere that matters.

DO (learner): `grep -n "from './data-converter'" src/*.ts`

Six files: `bundle.ts` (the production build of the Workflow code, from 102 lesson 5.1),
`client.ts`, `replay.test.ts` (replays saved histories), `status.ts`, `worker.ts`, and
`workflows.test.ts`. One change to `data-converter.ts` reaches all of them.

ASK: "Why would it go wrong if only the Worker used a new converter and the client didn't?"

STOP

(They'd write and read payloads differently: one side's `{"$date": ...}` would be the other side's
plain object, or the reverse.)

## Step 5: Write the converter

ASK: "A converter needs to spot each `Date` while writing JSON. Why not just pass `JSON.stringify` a
replacer function that checks `value instanceof Date`?"

STOP

(It's too late there: `Date` has a `toJSON` method that runs before the replacer, so the replacer
only ever sees the string. If they don't know, tell them; it's a trap, not a test.)

SAY: The plan: a converter that still writes `json/plain` (so the CLI and Web UI keep showing
readable JSON), but walks the value first and writes each `Date` as `{"$date": "<ISO time>"}`, then
turns that back into a `Date` when reading. It runs inside the Workflow sandbox too, so it uses no
Node APIs: `TextEncoder` and `TextDecoder` exist everywhere.

DO: create `src/payload-converter.ts`. Show them the whole file from
`checkpoints/after-2-1/payload-converter.ts` (read it and paste it; it's about 70 lines). Its parts:
- `tagDates(value)`: walks objects and arrays and replaces each `Date` with `{ $date: ... }`.
- `reviveDates(_key, value)`: a `JSON.parse` reviver that turns each one-key `{ $date: "..." }`
  object back into a `Date`.
- `class DateJsonPayloadConverter implements PayloadConverterWithEncoding`, with
  `encodingType = 'json/plain'`; `toPayload` returns `undefined` for `undefined` (so the next
  converter handles it) and otherwise `{ metadata: { encoding: 'json/plain' }, data: ... }`.
- `export const payloadConverter = new CompositePayloadConverter(new UndefinedPayloadConverter(),
  new BinaryPayloadConverter(), new DateJsonPayloadConverter());`

In **You drive** mode, offer to let them write `tagDates` and `reviveDates` themselves from the
comments before showing those two functions. If they write a replacer that checks
`value instanceof Date`, the symptom later is a *new* booking still failing with the same
`getUTCHours` error after the converter is installed; that's a converter bug, not the effect in
Step 7.

SAY: `CompositePayloadConverter` is the chain from lesson 1.2, rebuilt with their JSON converter in
JSON's place. The export must be named `payloadConverter`: that's the name the SDK looks for.

STOP

## Step 6: Wire it in

ASK: "The SDK wants the converter's *path* here (`payloadConverterPath`), not the object you just
exported. Why do you think that is?"

STOP

DO: in `data-converter.ts`, replace `export const dataConverter: DataConverter = {};` with:

```typescript
export const dataConverter: DataConverter = {
  // A path, not an object: the Worker bundles this file into the Workflow sandbox (lesson 2.1).
  payloadConverterPath: require.resolve('./payload-converter'),
};
```

(Also delete the `// Empty for now ...` comment line above the import, and the bare `//` line
above it.)

SAY (answering their guess): Why a *path*: Workflow code runs in its own sandbox, built from a bundle of files. An object
created in the Worker's process can't be passed in; the Worker has to bundle the converter's file
into the sandbox. `bundle.ts` already passes the same path to the production build; without it, a
production Worker would quietly use the default converter and fail exactly like 2101 did.

DO (learner): `npm run typecheck`.

## Step 7: Will 2101 recover?

DO: check the guard first: the 2101 client is still waiting, and
`temporal workflow list --query "ExecutionStatus='Running'"` should list only
`delivery-order-2101`.

ASK: "Restart the Worker now. Booking 2101 is still being retried. Will it recover with the new
converter? Predict before you look."

STOP

DO (learner): restart the Worker. EXPECT: the webpack output now lists
`./src/payload-converter.ts`. Then the Worker may sit quiet for a while: the same
`Workflow failed (error=request.pickupAt...` line for 2101 can take up to about a minute to come
back, because by now the Workflow Task retries are spaced well apart (in testing it came anywhere
from a few seconds to about 40 seconds after the Worker started). Tell them to wait for it, not to
judge from a quiet half minute.

SAY: It doesn't recover. The client wrote `pickupAt` as a plain string into the history before the
converter existed, and a history never changes. The new converter only revives
`{"$date": ...}`, so it reads the same string. A fix to conversion helps new data, never data
already written.

STOP

## Step 8: Clear it out and try again

EXPECT: once 2101 is terminated, its waiting client prints an error ending
`WorkflowFailedError: pickup time sent before the Date converter existed` with a
`TerminatedFailure` cause, and exits. That's the reason they type, coming back to the client.

DO (learner):

```bash
temporal workflow terminate --workflow-id delivery-order-2101 --reason "pickup time sent before the Date converter existed"
npm run client -- Ada harbor 2102 "ring twice"
```

About 30 seconds later: `Result: Ada, your parcel to harbor costs $8.00 and arrives in about 30
minutes. Pickup at HH:MM UTC.` with a real time.

DO (learner): `temporal workflow show --workflow-id delivery-order-2102 --detailed`. They find
`input[0].pickupAt.$date: ...`, still readable JSON.

ASK: "Anyone can still read this booking's history. What did this lesson change about *what* the
Service stores, and what didn't it change?"

STOP

(It changed the shape: Dates are tagged so they come back as Dates. It didn't hide anything; the
payload converter decides representation, not secrecy. Lesson 2.2 adds secrecy with a codec.)

## Step 9: A test for the converter

DO: create `src/payload-converter.test.ts`. Show them the file from
`checkpoints/after-2-1/payload-converter.test.ts` (about 30 lines, no dev server needed). Its four
tests: nested `Date`s come back as `Date`s; a `Date` is written as readable
`{"pickupAt":{"$date":"..."}}` with encoding `json/plain`; `undefined` stays `undefined`; and a
value without `Date`s comes back unchanged.

EXPECT: `npm test` prints a colored `WARN` from the SDK's core mentioning `Temporal Server 1.16.0 or
newer is required ... heartbeat details`. The test server doesn't advertise that feature; it
doesn't affect these tests, and it appears on every `npm test` in this course.

DO (learner): `npm test`. 10 passing, 1 pending (the replay test, which has no saved histories in
this course yet).

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-1/`.

Update `PROGRESS.md` (check off 2.1 with today's date).

SAY (under 80 words): the payload converter decides how values become bytes; theirs keeps Dates,
is wired by path so the sandbox gets it, and can't fix data already in a history. Next, lesson 2.2:
making those bytes unreadable to the Temporal Service. Say "start lesson 2.2".

STOP
