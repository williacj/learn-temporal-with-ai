# Lesson 3.2: The Web UI, CORS, and Access

**Covers (Securing Application Data):** Configuring CORS, integrating with the Web UI, ingress and
authentication, using a Codec Server with Temporal Cloud
**Time:** about 20 minutes
**Starts from:** `checkpoints/after-3-1/`; dev server, courier service, Worker, and Codec Server
running. **Ends at:** `checkpoints/after-3-2/`, with the Codec Server running *without* a token.

## Learning goals

By the end the learner can:
- Explain why the Web UI needs CORS from the Codec Server, and why CORS isn't access control.
- Point the Web UI (or the CLI) at a Codec Server.
- Require a token on the Codec Server, and recognize what a rejected request looks like.
- Say what's different with Temporal Cloud.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-1/`. The Codec Server is running on 4546 (`npm run
check` reports `A Codec Server is already running on port 4546`).

## Step 1: Who calls the Codec Server from the Web UI?

SAY: The Web UI is a web page. When it decodes, the JavaScript running in *their browser* calls the
Codec Server directly; the request doesn't go through the Temporal Service. That matters twice:
the Codec Server only needs to be reachable from the people who use it, not from the Service; and
the browser applies its cross-origin rules.

ASK: "So who has to be able to reach the Codec Server: the Temporal Service, or the people using the
Web UI?"

STOP

(The people, through their browsers. The Service never calls it.)

SAY: Those rules are **CORS** (cross-origin resource sharing). A page from one origin
(`http://localhost:8233`, the Web UI) may only call a server on another origin
(`http://localhost:4546`) if that server says so in its response headers. For a JSON `POST`, the
browser first sends an `OPTIONS` "preflight" request to ask, then the real request.

ASK: "Does the CLI care about CORS? Why or why not?"

STOP

(No. CORS is enforced by browsers, to protect people browsing; the CLI isn't a browser. That's also
why CORS protects nothing on its own.)

## Step 2: Add CORS

DO: three edits to `codec-server.ts`.

Below the `const PORT = ...` line:

```typescript
// The one browser origin allowed to call this server: the Web UI (lesson 3.2).
const CORS_ORIGIN = process.env.CODEC_CORS_ORIGIN ?? 'http://localhost:8233';
```

At the very top of the request handler, before the `// /decode, /encode, ...` comment:

```typescript
  // CORS (lesson 3.2): tell the browser that pages from the Web UI's origin may call this server.
  if (req.headers.origin === CORS_ORIGIN) {
    res.setHeader('Access-Control-Allow-Origin', CORS_ORIGIN);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Namespace, Authorization');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    return send(res, 204); // the browser's preflight check; it never carries the token
  }
```

SAY: `X-Namespace` is a header the Web UI sends with the Namespace's name; `Authorization` is for
the token in Step 5. (Step 5 also adds a startup line about CORS.)

DO (learner): `npm run typecheck`, restart the Codec Server, then:

```bash
curl -i -X OPTIONS http://localhost:4546/decode -H "Origin: http://localhost:8233" -H "Access-Control-Request-Method: POST"
```

They see `HTTP/1.1 204 No Content` with the three `Access-Control-Allow-...` headers and
`Vary: Origin`.

ASK: "Now predict: the same command with `-H "Origin: http://evil.example"`. What comes back? And
would a plain `curl` POST with that origin still get decoded data?"

STOP

DO (learner): run the preflight with the other origin. `204 No Content`, but no
`Access-Control-...` headers, so a browser on that page would refuse to send the real request.

DO (learner): now the second half, a real POST claiming that origin (the payload is the encrypted
`{"customer":"Ada"}` made fresh by an `/encode` call, as in lesson 3.1 Step 6):

```bash
curl -s -X POST http://localhost:4546/encode -H 'Content-Type: application/json' \
  -d '{"payloads":[{"metadata":{"encoding":"anNvbi9wbGFpbg=="},"data":"eyJjdXN0b21lciI6IkFkYSJ9"}]}' \
  | curl -s -X POST http://localhost:4546/decode -H "Origin: http://evil.example" -H 'Content-Type: application/json' -d @-
```

It comes back decoded: the same `json/plain` payload they sent to `/encode` (a `200`, with no
`Access-Control-...` headers, which `curl` doesn't care about).

SAY: CORS keeps other *web pages* from using the server through a visitor's browser. It doesn't keep
anyone else out: `curl` ignores it. That needs authentication (Step 5).

## Step 3: Point the Web UI at it

DO (learner, with a browser): open http://localhost:8233, open booking `delivery-order-2202`, and
use the Web UI's Codec Server setting (in its navigation; the exact place depends on the UI
version) to set the endpoint to `http://localhost:4546`, then apply it. The Input and Result
panels should decode. That setting is stored for their own browser.

NO BROWSER: the CLI command from lesson 3.1 is the same check:
`temporal workflow show --workflow-id delivery-order-2202 --codec-endpoint http://localhost:4546`.

SAY (mention only, don't do it now): the dev server can also set a Codec Server for everyone who
uses its Web UI: `temporal server start-dev --ui-codec-endpoint http://localhost:4546`. Doing that
means restarting the dev server, which would erase every booking so far, so not today.

STOP

## Step 4: A skeleton key

ASK: "Imagine the Codec Server runs on a shared server instead of a laptop, still with no password.
Someone copies ciphertext out of a backup of the Temporal Service. What can they do?"

STOP

SAY: Send it to `/decode` and read it. The keys never left, but the server will use them for
anyone. On a laptop, listening only on localhost, that's acceptable. Anywhere else it needs
authentication, and HTTPS.

## Step 5: Require a token

DO: three more edits to `codec-server.ts`.

Below `CORS_ORIGIN`:

```typescript
// If set, every request must carry "Authorization: Bearer <token>" (lesson 3.2). Unset: no check.
const TOKEN = process.env.CODEC_TOKEN;
```

In the handler, replace the lines from `const namespace = ...` through the end of the `catch` block
so the token is checked first and every log line says whether a token came:

```typescript
  const namespace = pathNamespace ?? req.headers['x-namespace'] ?? '-';
  const auth = req.headers.authorization ? 'yes' : 'no'; // log whether a token came, never the token
  const time = new Date().toISOString().slice(11, 19);
  if (TOKEN && req.headers.authorization !== `Bearer ${TOKEN}`) {
    console.log(`${time} POST ${req.url} namespace=${namespace} auth=${auth} -> 401`);
    return send(res, 401, { error: 'Missing or wrong token' });
  }
  try {
    const { payloads } = JSON.parse(await readBody(req)) as { payloads: JsonPayload[] };
    const input = payloads.map(fromJson);
    const output = action === 'decode' ? await decode(input) : await encode(input);
    // Log what happened, never the payloads themselves.
    console.log(`${time} POST ${req.url} namespace=${namespace} payloads=${payloads.length} auth=${auth} -> 200`);
    send(res, 200, { payloads: output.map(toJson) });
  } catch (err) {
    console.log(`${time} POST ${req.url} namespace=${namespace} auth=${auth} -> 400 (${(err as Error).message})`);
    send(res, 400, { error: (err as Error).message });
  }
```

And in `server.listen`, after the first `console.log`:

```typescript
  console.log(`CORS origin: ${CORS_ORIGIN}. Token required: ${TOKEN ? 'yes' : 'no'}.`);
```

Also add `// Lesson 3.2 adds CORS for the Web UI (CODEC_CORS_ORIGIN) and an optional token
(CODEC_TOKEN).` to the header comment, after the `// Routes:` line.

DO (learner): `npm run typecheck`, stop the Codec Server, and start it with a demo token:

```bash
CODEC_TOKEN=lesson-3-2-demo npm run codec-server
```

It prints `Token required: yes.` SAY: a real token is long and random, comes from a secrets
manager or an identity provider, and never appears in a chat; this demo one is only for this
laptop and this step.

ASK: "Run the lesson 3.1 `--codec-endpoint` command again, without a token. What do you predict
the CLI will print?"

STOP

EXPECT: the same as a stopped server: about 10 seconds of waiting, then `Error: displaying history
failed: context deadline exceeded`. The CLI doesn't say "unauthorized"; the evidence is in the
Codec Server's own log: five lines `POST /decode namespace=default auth=no -> 401` over those
seconds (the CLI retries).

DO (learner): run it, then look at the Codec Server's log. Then:

```bash
temporal workflow show --workflow-id delivery-order-2202 --codec-endpoint http://localhost:4546 --codec-auth "Bearer lesson-3-2-demo"
```

Decoded at once; the log shows eight `auth=yes -> 200` lines. The token never appears in the log.

ASK: "The CLI got `context deadline exceeded` both when the server was down and when the token was
missing. Where would you look first to tell those two apart?"

STOP

(The Codec Server's own log: `auth=no -> 401` lines mean it's up and refusing.)

SAY (from the docs; not tried in this course): the Web UI's Codec Server setting has an option to
pass an access token, sent as a JWT in the `Authorization` header (on Temporal Cloud, the server
can verify it against Temporal Cloud's published keys), and one to include cross-origin
credentials (cookies). A real server would check that token, and the `X-Namespace` header against
what that user may read.

(Only if asked: with credentials, the server must also answer
`Access-Control-Allow-Credentials: true` and name the exact origin, never `*`; this one already
names it.)

STOP

## Step 6: Temporal Cloud

SAY (from Temporal's docs; not something this course can run): On Temporal Cloud the Web UI is at
`https://cloud.temporal.io`, so that's the origin to allow. A Namespace Admin can set a Codec
Server endpoint on a Namespace; it's the default for everyone using that Namespace, though each
user can choose their own browser setting instead. Temporal Cloud accepts only an HTTPS endpoint
for that setting, and anywhere else, anything beyond localhost should be HTTPS with every request
authenticated. Either way, the team hosts the Codec Server and the keys; Temporal never gets them.

ASK: "Why is it fine, even good, that the Codec Server doesn't have to be reachable from Temporal
Cloud at all?"

STOP

(The browser or CLI on the team's own network calls it directly, so it can sit behind the team's VPN
or firewall, out of the hosted Service's reach.)

## Step 7: Put it back (REQUIRED)

DO (learner): stop the Codec Server and start it plainly, `npm run codec-server`. It prints
`CORS origin: http://localhost:8233. Token required: no.` Then run the lesson 3.1
`--codec-endpoint` command once without `--codec-auth`: it decodes. Later lessons assume this.

## Wrap-up

Compare `app/src/` with `checkpoints/after-3-2/`.

Update `PROGRESS.md` (check off 3.2 with today's date).

SAY (under 80 words): the browser calls the Codec Server directly, so it needs CORS for the Web UI's
origin, but CORS isn't a lock; a token (and HTTPS beyond localhost) is. Next, lesson 3.3: a
teammate's change shows that error messages leak too. Say "start lesson 3.3".

STOP
