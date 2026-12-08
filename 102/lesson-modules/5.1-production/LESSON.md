# Lesson 5.1: Toward Production

**Covers (Temporal 102):** Overview of Temporal application deployment, the deployment landscape,
building the application, bundling Workflows, configuring a Temporal Client for production, using
the CLI with a remote Temporal Service
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-4-3/`; dev server, courier service, and a Worker running.
**Ends at:** `checkpoints/after-5-1/` (the finished app).

## Learning goals

By the end the learner can:
- Describe what gets deployed for a Temporal application and why Workers are restarted in rolling
  fashion.
- Build the app to JavaScript and run a Worker from a prebuilt Workflow bundle.
- Name the client options that change between development and production (address, Namespace,
  TLS or API key, identity), and point the CLI at a non-local Temporal Service.

This lesson runs everything locally. Nothing here was tested against a remote Temporal Service
or with TLS certificates; those parts are shown, not run.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-4-3/`. `npm test` should show seven passing. (Six
passing and one pending means the replay test's saved history from lesson 4.2,
`histories/delivery-order-4201.json`, is missing; that's fine for this lesson.)

## Step 1: What production looks like

SAY (after the one-line state check): In production Temporal works the same; what changes is
everything around it.
- The **Temporal Service** is a cluster (self-hosted: many copies of lesson 1.2's four services,
  plus a database) or Temporal Cloud. Clients and Workers talk only to the Frontend, at one
  address, usually behind a load balancer.
- The **Workers** are what you deploy: compiled code, `node_modules`, and Node, several copies on
  servers or in containers.

ASK: "Parcel Pigeon runs its Worker today with `npm run worker`. What in that command would you
not want on a production server?"

STOP

SAY: `ts-node` compiles TypeScript on every start, and the Worker bundles the Workflow code on
every start too. Production should run prebuilt JavaScript.

## Step 2: A build, with a Workflow bundle

SAY: The Worker runs Workflow code in the sandbox from lesson 3.2, which needs the Workflow code
packed into one file. In development the Worker does that on startup. `bundleWorkflowCode` can do
it ahead of time, at build time.

DO: create `app/src/bundle.ts`:

```typescript
// Lesson 5.1: package all Workflow code into one file ahead of time, so a production Worker
// starts without bundling it on every launch. Run by `npm run build`, after `tsc`.
import { bundleWorkflowCode } from '@temporalio/worker';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

async function run() {
  const { code } = await bundleWorkflowCode({ workflowsPath: require.resolve('./workflows') });
  const bundlePath = path.join(__dirname, 'workflow-bundle.js');
  await writeFile(bundlePath, code);
  console.log(`Wrote ${path.relative(process.cwd(), bundlePath)} (${Math.round(code.length / 1024)} KB)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

And in `worker.ts`, replace the line `workflowsPath: require.resolve('./workflows'),` in
`Worker.create` with:

```typescript
      // In production, load the prebuilt bundle (npm run build); in development, bundle on startup.
      ...(process.env.NODE_ENV === 'production'
        ? { workflowBundle: { codePath: require.resolve('./workflow-bundle.js') } }
        : { workflowsPath: require.resolve('./workflows') }),
```

(`...` spreads one of two option objects into the options: the bundle in production, the source
path otherwise.) `package.json` already has the scripts: `npm run build` runs `tsc` (compiling
`src/` to `lib/`) and then `node lib/bundle.js`; `npm run start:prod` runs
`NODE_ENV=production node lib/worker.js`.

DO (learner): `npm run build`.

It ends with `Wrote lib/workflow-bundle.js (...)`, about 1.7 MB. Only Workflow code is in the
bundle; Activities are ordinary Node code, loaded normally. (`tsc` also compiles the test files
into `lib/`. Harmless here; a real project would usually exclude them with a separate build
config.)

STOP

## Step 3: Two kinds of Worker, side by side

ASK: "Start the production Worker in another terminal while the development one keeps running.
Predict: which starts faster, and will bookings work with both running at once?"

STOP

DO (learner): in a new terminal in `app/`: `npm run start:prod`. Then book two at once, each in
its own terminal (each client waits about 30 seconds for its booking):
`npm run client -- Lin uplands 5101` and `npm run client -- Mo harbor 5102`.

Both Workers are on the same Task Queue, so either may run a booking (check which terminal logs
it). In testing, the production Worker was polling in about 0.4 seconds; the ts-node one in about
2 seconds.

SAY: A deploy restarts Workers a few at a time (a **rolling restart**), so some are always
polling. Lesson 2.3 showed why that's safe; lesson 3.3 showed the catch: code changes must be
compatible.

DO (learner): a rolling restart in miniature: stop the development Worker (Ctrl+C) and book
again: `npm run client -- Ada harbor 5103`. The production Worker carries on alone.

STOP

## Step 4: Client options for production

SAY: The app's client already reads `TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, and
`TEMPORAL_API_KEY` from the environment (see `config.ts`). In production those
point at the real Service. The other choices:
- **TLS.** Temporal Cloud requires TLS, and self-hosted Services meant for production should use
  it too. With an API key the app sets `tls: true`. A self-hosted cluster may instead use
  **mTLS**, where the client proves who it is with a certificate and key:

```typescript
const connection = await Connection.connect({
  address: 'temporal.example.internal:7233',
  tls: { clientCertPair: { crt: await readFile('client.pem'), key: await readFile('client.key') } },
});
```

  (Shown only; not tested in this course.)
- **Identity.** How this client is named in Event Histories. The default, `<process ID>@<hostname>`,
  says little when there are many machines.

DO: in `client.ts`, give the client an identity: replace the line
`const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE });` with:

```typescript
  // identity: how this client appears in Event Histories (lesson 5.1). The default is <process ID>@<hostname>.
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE, identity: 'parcel-pigeon-website' });
```

DO (learner): `npm run client -- Ada harbor 5104`, then
`temporal workflow show --workflow-id delivery-order-5104 --detailed` and find the `identity` on
event 1.

ASK: "What does it say, and where would that help someone debugging later?"

STOP

(`parcel-pigeon-website`. It says which part of the system started the booking.)

## Step 5: The CLI against a remote Service

SAY: The `temporal` CLI is another client, and it defaults to `localhost:7233` and Namespace
`default`. For any other Service it needs the same settings as the code. The simplest way is
flags: `--address`, `--namespace`, and `--api-key` or the TLS certificate flags.

DO (learner): try the flags against the local dev server, which proves them without a remote
Service:

```bash
temporal workflow list --address localhost:7233 --namespace default
```

Same list as always.

STOP

SAY: Two other ways to give the same settings:
- environment variables (`TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, `TEMPORAL_API_KEY`, ...);
  `temporal options` lists them all;
- a named **profile** in the CLI's config file: `temporal config set --profile prod --prop address
  --value <host:port>` (and the same for `namespace`), then `temporal workflow list --profile prod`.

ASK: "Your team has a staging Service and a production Service. Which of the three ways would you
use day to day, and why?"

STOP

(Profiles keep each environment's settings together and make the target explicit on every
command. Environment variables suit scripts and CI. Avoid putting API keys in shell history.)

## Wrap-up

Compare `app/src/` with `checkpoints/after-5-1/`. Stop the extra Worker if they like; one running
Worker is enough.

Update `PROGRESS.md` (check off 5.1 with today's date).

SAY (under 80 words): production Workers run compiled code with a prebuilt Workflow bundle,
deployed by rolling restarts; clients and the CLI point at the real Service with address,
Namespace, TLS or an API key, and a meaningful identity. Last lesson next: 5.2, a review and where
to go from here. Say "start lesson 5.2".

STOP
