# Lesson 2.1: Your First Workflow

**Covers (Temporal 101):** Writing a Workflow Definition, Input parameters and return values,
Initializing the Worker
**Time:** about 10 minutes
**Starts from:** the starter files in `app/src/` (no checkpoint).
**Ends at:** `checkpoints/after-2-1/`, with a Worker running.

## Learning goals

By the end the learner can:
- Write a Workflow Definition in TypeScript that takes input and returns a value.
- Explain what each option passed to `Worker.create` does.
- Start a Worker and say what it's doing while it waits.

---

## Step 0: State check (instructor)

Read `app/src/workflows.ts` and `app/src/worker.ts`. They should still have their `TODO`s. If the
learner already filled them in, compare with `checkpoints/after-2-1/` and skip ahead as needed.
Confirm the dev server is running (`temporal workflow list` should succeed). If not, ask them to
start it as in lesson 1.1.

## Step 1: A Workflow is just a function

SAY: In the TypeScript SDK, a Workflow Definition is an exported `async` function. Its parameters
are the Workflow's input; its return value is the Workflow's result. Both must be serializable to
JSON, because Temporal stores them in the Event History. Two consequences: keep them small (pass
an ID or a file location, not a whole file; Temporal enforces size limits), and remember they're
stored, so sensitive data should be encrypted (Temporal supports this with a "Payload Codec," a
topic beyond this course).

Open `app/src/workflows.ts` with them and read the `TODO`.

DO (learner, or you in I-drive mode): write `greetCustomer`.

Hint if needed: "It's two lines plus the closing brace: an exported async function signature, and a
return of a template string."

ASK: "Tell me when it's written, and I'll take a look."

STOP

Check the file. It should match:

```typescript
export async function greetCustomer(name: string): Promise<string> {
  return `Hello, ${name}!`;
}
```

Small differences (parameter name, quotes) are fine. If the function isn't exported or isn't
`async`, explain why it must be: the Worker finds Workflows by their exported names, and Workflows
are asynchronous because they can wait (for Activities, for timers, for days).

## Step 2: Why so plain?

SAY: Notice there's no Temporal import, no decorator, nothing special. That's on purpose. What
makes it a Workflow is *how it's run*: by a Worker, with every step recorded. Later Workflows will
import helpers from `@temporalio/workflow`, but the shape stays this simple.

One rule to keep in mind (from lesson 1.2): this file runs inside a sandbox that keeps Workflow
code deterministic. No network calls, no file access, no reading environment variables here. That's
why `config.ts` (which reads `process.env`) is kept separate from `shared.ts`.

## Step 3: The Worker

SAY: A Workflow Definition alone does nothing. A **Worker** is the process that hosts it. Open
`app/src/worker.ts` and walk through it top to bottom, one short line each:

- `NativeConnection.connect(...)`: connect to the Temporal Service (the dev server, at
  `localhost:7233`).
- `Worker.create({...})`: build a Worker with:
  - `namespace: 'default'`: Namespaces isolate groups of Workflows; the dev server comes with
    `default`.
  - `taskQueue`: which Task Queue to poll. (TODO)
  - `workflowsPath`: the file with the Workflow code. (TODO) The SDK bundles this file into the
    sandbox, which is why it takes a path, not an import.
- `worker.run()`: start polling, and keep going until stopped.

DO (learner): fill in the two `TODO`s.

ASK: "Tell me when done."

STOP

Check: `taskQueue: TASK_QUEUE,` and `workflowsPath: require.resolve('./workflows'),`. Then run
`npm run typecheck` in `app/` (you may run it) and fix any errors together.

## Step 4: Start the Worker

ASK: "Before you start it: what do you expect the Worker to do once it's running, given that no
one has asked for a Workflow yet?"

STOP

EXPECT: before they run it, tell them the first start prints about 20 lines of bundling output
(webpack packaging their Workflow code), then a `[WARN] No activities registered` line (they have
none yet; that's lesson 3.1) and an `[INFO]` line mentioning Nexus (a feature this course doesn't
use). All expected.

DO (learner): open a **second new terminal**, `cd app`, and run:

```bash
npm run worker
```

It takes a few seconds the first time. Among the output they should see:

```
Worker polling task queue "parcel-pigeon" on localhost:7233. Ctrl+C to stop.
```

and a line saying the Worker state changed to `RUNNING`. Point out that the polling line prints
the queue name the Worker was actually given, so a typo in `taskQueue` would show up right there.

SAY: Compare with their prediction. The Worker is now waiting. It's long-polling the
`parcel-pigeon` Task Queue: asking the Service "any work for me?" and holding the line open.
Nothing happens until something starts a Workflow. That's lesson 2.2.

Point out the terminals they now have: (1) dev server, (2) Worker, plus this AI tool session.

If the Worker fails with a connection error, the dev server isn't running; restart it.

## Common confusions

- "Is the Workflow running now?" No. The Worker is running and *able* to run `greetCustomer`.
  No Workflow Execution exists until one is started.
- "Why `require.resolve` and not `import`?" The Worker loads Workflow code into an isolated
  sandbox, so it needs the file's location, not the already-loaded module.

## Wrap-up

ASK (self-check; say it's a guess, since nothing so far covers it): "If you started a second copy
of the Worker in another terminal, polling the same Task Queue, what would you guess happens when
a Workflow starts?"

STOP

Answer: only one Worker runs each task; the Service hands it to whichever is polling. Running
several Workers is how you scale and stay available. (They don't need to try it.)

Update `PROGRESS.md`. In under 80 words, tell them to leave both terminals running and type
"start lesson 2.2".

STOP
