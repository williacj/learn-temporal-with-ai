# Lesson 1.2: What the Temporal Service Sees

**Covers (Securing Application Data):** What data conversion is, the default data converter,
working with sensitive data, payload converter vs payload codec
**Time:** about 15 minutes
**Starts from:** `app/src/` as shipped; dev server, courier service, and Worker running; booking
1101 completed (lesson 1.1). **Ends with:** no code changes.

## Learning goals

By the end the learner can:
- Find a booking's input and results in its Event History, and say who can read them.
- Define a payload and the data converter's job.
- Tell the payload converter from a payload codec: what each does, and where each runs.

Each numbered step below is one tutor turn.

---

## Step 0: State check (instructor)

`temporal workflow list` should show `delivery-order-1101` Completed. If it's missing (for
example, the dev server restarted), have the learner book it again exactly as in lesson 1.1, Step 6,
and wait for it to finish.

## Step 1: Predict

ASK: "Booking 1101 had a gate code in its instructions. Apart from the receipt file on your own
machine, where do you think that gate code is stored right now?"

STOP

## Step 2: Look

DO (learner), in `app/`:

```bash
temporal workflow show --workflow-id delivery-order-1101 --detailed
```

ASK: "Find event 1, `WorkflowExecutionStarted`. What's in `input[0]`?"

STOP

They see `input[0].customer: Ada`, `input[0].instructions: gate code 4417, ring twice`, and
`input[0].zone: harbor`. Activity inputs and results are there too: event 5 (the quote
Activity scheduled) has `input[0].zone: harbor`.

NO BROWSER: that command is the CLI path. With a browser, the Workflow's page in the Web UI at
http://localhost:8233 shows the same input in its Input panel.

Compare with their prediction: the gate code is in the Event History, stored by the Temporal
Service. Anyone who can open its Web UI or run `temporal workflow show` against it can read it.

## Step 3: Every payload

DO (learner):

```bash
npm run payloads -- delivery-order-1101
```

SAY: This course's own tool. It reads the history *without* the app's data converter, so it shows
exactly what the Service stores: one line per payload, with the event, the field, its
`encoding`, a key column (empty for now), the size in bytes, and the start of the data.

They see eight payloads, every one `json/plain`, starting:

```
event  type                          field                     encoding          key     bytes  data
    1  WorkflowExecutionStarted      input[0]                  json/plain        -          78  {"customer":"Ada","zone":"harbor","instr
    5  ActivityTaskScheduled         input[0]                  json/plain        -          17  {"zone":"harbor"}
```

and ending with event 28, `WorkflowExecutionCompleted`, `result[0]`. The data column is cut at 40
characters, so the gate code itself shows only in `show` output: event 1, and event 11
(`writeReceipt` scheduled), whose input also carries the instructions. Say so if they ask where
else it is.

ASK: "Which events carry payloads, going by that list? What do they have in common?"

STOP

(Starting the Workflow, scheduling and completing each Activity, completing the Workflow: every
place a value crosses between the app and Temporal.)

## Step 4: Payloads and the data converter

SAY: A **payload** is a value as bytes plus a little metadata, chiefly an `encoding` saying how to
read the bytes. Every value that crosses into Temporal becomes one: Workflow input and result,
Activity input and result, and also Signal, Query and Update arguments and memos. The **data
converter** is the SDK component that does that conversion, in every process that sends or
receives values: client, Worker, status tool, tests. So far this app uses the SDK's default one,
which is why `data-converter.ts` is empty.

ASK: "Which processes in this app do you think run the data converter?"

STOP

(Client, Worker, status tool, tests, and `npm run payloads` deliberately doesn't. The Temporal
Service never does: it only stores what it's sent.)

## Step 5: The first stage, the payload converter

SAY: The data converter has two stages. The first, the **payload converter**, turns a value into a
payload and back. The default one is a chain that tries, in order: `undefined` becomes
`binary/null`; a `Uint8Array` (raw bytes) becomes `binary/plain`; everything else becomes JSON,
`json/plain`. (A separate converter, not part of the default, handles protobuf messages.)

ASK: "If an Activity were passed a `Uint8Array`, which encoding would its payload get?"

STOP

(`binary/plain`. JSON is the fallback for everything the earlier converters don't take.)

## Step 6: The second stage, payload codecs

SAY: The second, optional stage is a list of **payload codecs**. A codec turns a payload into
another payload: encrypted, compressed, or both. Show this diagram:

```
value --payload converter--> payload --codecs (encode)--> payload --> Temporal Service
value <--payload converter-- payload <--codecs (decode)-- payload <-- Temporal Service
```

The Service only ever stores what comes out of the codecs. Right now there are none, which is why
`npm run payloads` showed readable JSON.

ASK: "Once an encryption codec is added, what would `npm run payloads` show in the encoding
column?"

STOP

(Something other than `json/plain`; lesson 2.2 shows `binary/encrypted`. The original encoding
moves inside the ciphertext.)

## Step 7: Isn't the connection encrypted already?

SAY: Connections to a Temporal Service can, and in production should, use TLS (Temporal Cloud
connections always do). TLS protects data on the wire. Disk encryption protects the storage. But
neither stops whoever operates the Service, or anyone who can open its Web UI or CLI, from reading
payload contents as the client sent them: the Service decrypts the connection and stores the
payload as received. Encrypting payloads with a codec, before they leave your process, is what
keeps their contents unreadable to the Service, wherever it runs, including a hosted one.

ASK: "Lantern & Vale asked who can read their clients' gate codes. In one sentence, what's
the honest answer for booking 1101?"

STOP

## Step 8: Which stage could call out?

SAY: One more difference between the stages. The payload converter is used everywhere, including
inside the Workflow sandbox, where there's no network or file access. Codecs never run in the
sandbox: the Worker applies them on the way in and out, outside it.

ASK: "Suppose your encryption keys lived in a key-management service you reach over the network.
Which stage could fetch a key from it: the payload converter or a codec? Why?"

STOP

(A codec, because only codecs run outside the sandbox. That's why encryption is a codec's job, in
lesson 2.2, and the payload converter in lesson 2.1 must stay free of Node APIs.)

## Wrap-up

Update `PROGRESS.md` (check off 1.2 with today's date).

SAY (under 80 words): the Service stores every payload as the client sent it; the payload converter
makes values into payloads, and codecs transform payloads outside the sandbox. Next, lesson 2.1:
a value plain JSON can't carry, and a custom payload converter to fix it. Say "start lesson 2.1".

STOP
