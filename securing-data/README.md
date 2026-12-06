# Securing Application Data, with an AI tutor

A hands-on course on protecting the data a [Temporal](https://temporal.io) application sends to
the Temporal Service, taught interactively by the AI coding tool in your terminal: Claude Code,
Codex, GitHub Copilot CLI, or a similar tool. Your tutor explains one idea at a time, has you
predict what will happen, then has you encrypt, break, and recover a real app to find out.

> **Unofficial.** This course is a community project. It is not affiliated with, endorsed by, or
> maintained by Temporal Technologies. It covers the same topics as Temporal's free
> [Securing Application Data](https://learn.temporal.io) course, which is the official place to
> learn Temporal. All lesson text and code here are original.

## What you'll build

You pick up **Parcel Pigeon**, the fictional same-day courier from [Temporal 102](../102/README.md),
as its first big business customer, a law firm, asks who can read its clients' names and gate
codes. You'll find out exactly what the Temporal Service stores, then change it: a custom payload
converter that keeps dates intact, an AES-256-GCM encryption codec with keys you generate, a
compression codec (and why its order matters), a Codec Server so support can read bookings in the
CLI and Web UI, with CORS and a token, a failure converter for error messages that leak, a tour of
what can never be encrypted, and a key rotation done wrong twice and then right.

## Requirements

- An AI coding tool that runs in your terminal and reads `AGENTS.md` or `CLAUDE.md`, such as
  [Claude Code](https://docs.claude.com/en/docs/claude-code/overview),
  [Codex](https://developers.openai.com/codex/cli), or
  [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/copilot-cli). It needs to be able to
  read and edit files and run shell commands in this folder.
- Node.js 20.3 or newer (required by the Temporal TypeScript SDK 1.27)
- The Temporal CLI: `brew install temporal` on macOS, or see the
  [install guide](https://docs.temporal.io/cli#install)
- `curl` and `git` (preinstalled on macOS and most Linux systems)
- Temporal basics and a little more: Workflows, Activities, Workers, Task Queues, Event History,
  replay, Workflow Task failures, testing. Temporal 102 (in [`../102`](../102/README.md)) covers all
  of it. If you learned elsewhere, lesson 1.1 includes a short catch-up.

## Start

First time? See [GETTING-STARTED.md](../GETTING-STARTED.md) for installing the tools. Then, from
the repository root:

```bash
cd securing-data
npm run check --prefix app   # checks your setup; changes nothing
claude                       # or: codex, copilot, ...
```

Then say **start lesson 1.1**. To resume later, open your AI tool in this folder and say "start
lesson" with the next number, or just say hello; the tutor reads your `PROGRESS.md` and picks up
where you left off. In Claude Code, `/start-1-1` and the other `/start-N-M` commands work too.

Start the tool **inside this folder**, not at the repository root; the course's instructions live
here.

You'll keep up to four terminal windows open alongside the AI tool: the Temporal dev server, the
courier service (port 4545), the Worker, and from lesson 3.1 the Codec Server (port 4546). The
lessons tell you when. Don't restart the dev server during the course: it keeps bookings in memory,
and later lessons look at earlier ones.

**Your keys.** Lesson 2.2 has you generate your own encryption keys into `app/.keys.env`, which git
ignores. The course never ships a key. Never paste one into a chat, including with your tutor; the
tutor's rules forbid it from reading the file, and in Claude Code this folder's
`.claude/settings.json` also denies reading it.

## Lessons

About 3 hours 45 minutes in total, in eleven lessons of 15 to 30 minutes (plus about 10 minutes
of catch-up if you didn't take Temporal 102 here).

| Say | Lesson | Topics covered |
|---|---|---|
| start lesson 1.1 | Welcome and setup | Course setup, the starting app, a catch-up for newcomers |
| start lesson 1.2 | What the Temporal Service sees | Payloads, the default data converter, payload converter vs payload codec, sensitive data |
| start lesson 2.1 | A custom payload converter | Dates in JSON, composite payload converters, why the converter is a path (exercise 1) |
| start lesson 2.2 | Encrypting payloads | Keys, an AES-GCM encryption codec, wiring it into client and Worker, rolling it out |
| start lesson 2.3 | Compression and size limits | A compression codec, codec order, payload size limits, large data |
| start lesson 3.1 | A Codec Server | Sharing converter logic, `/decode` and `/encode`, the CLI's codec endpoint, encrypted replay (exercise 2) |
| start lesson 3.2 | The Web UI, CORS, and access | CORS, the Web UI's Codec Server setting, authentication, Temporal Cloud |
| start lesson 3.3 | Errors leak too | Failure converters, encoding messages and stack traces (exercise 1) |
| start lesson 3.4 | What stays plain | What the Service can always read, Search Attributes, naming |
| start lesson 4.1 | Rotating keys | Key IDs, rotation done wrong and right |
| start lesson 4.2 | Wrap-up | Review, self-check, a production checklist, next steps |

## How it's built

```
AGENTS.md                  instructor rules the AI tool follows in every lesson
CLAUDE.md                  one line: tells Claude Code to read AGENTS.md
.claude/commands/          /start-N-M shortcuts for Claude Code
.claude/settings.json      read-only commands allowed; reading the key files denied
lesson-modules/N.M-*/      one teaching script (LESSON.md) per lesson
company-context/           the Parcel Pigeon scenario
app/                       the app you extend (starts as Temporal 102's finished app)
app/scripts/keygen.mjs     makes and rotates your keys (npm run keygen)
checkpoints/after-N-M/     app/src as it should be after each lesson, for catching up
checkpoints/start-3-3/     a teammate's code, leaky error message included, for lesson 3.3
CHEATSHEET.md              every term and command on one page
```

Choose **You drive** (you type the code) or **I drive** (the tutor edits, you predict) at the
start, and switch any time.

The app pins `@temporalio/*` 1.27.0, the same as Temporal 102, and adds `@temporalio/common` and
`@temporalio/proto` (also 1.27.0) as direct dependencies for the converter and codec types.
Nothing in this course needs a newer release. Encryption, compression and the Codec Server use
only Node's built-in modules (`node:crypto`, `node:zlib`, `node:http`).

**How it was checked:** the exercises, and the behaviors the lessons have you observe (the Date failure and why the old booking can't recover, a
client without the codec failing on encrypted results, payload sizes for each codec order, the
size-limit refusal, the CLI's codec endpoint and its failure modes, CORS and token rejections,
failure messages before and after the failure converter, Search Attributes staying plain, and both
key-rotation breaks with their timings), were run against Temporal CLI 1.10.1 (Server 1.32.2) with
the course's own app before they were written down, on macOS with Node 26. Every checkpoint
type-checks and its tests pass. Background facts the lessons state without an exercise (the 2 MB
payload and 4 MB request limits, Codec Server requirements on Temporal Cloud, and NIST's limit
on encryptions per AES-GCM key) were checked against docs.temporal.io and the NIST publication
instead. The lesson text was then fact-checked twice, independently, against Temporal's course, the
docs and the SDK's type definitions, and the two reviews were reconciled by re-running every point
they disagreed on. Agents took every lesson as learners, with Claude Code as the tutor, twice in
all. The last round of fixes (wording in five lesson scripts and two added tutor rules) was not
covered by a learner run; only lesson 1.1's opening was re-tried, in GitHub Copilot CLI.

**Not tested:**
- The Web UI: its Codec Server setting and options ("pass access token", "include cross-origin
  credentials"), decoded display, and the effect of `--ui-codec-endpoint` in a browser. Every
  step has a CLI path, and that is what testing used; CORS headers were checked with `curl`.
- Anything remote: Temporal Cloud (its per-Namespace Codec Server setting and its HTTPS
  requirement) or a self-hosted cluster. These are from the docs only.
- Key management services and per-Namespace keys; the SDK's experimental serialization context,
  external storage for large payloads, and `codecHeaders`. Mentioned only.
- The 4 MB gRPC request limit and Temporal Cloud's 2 MB payload limit (the dev server's refusal of
  an oversized start was run).
- Whether `.claude/settings.json`'s deny rules actually stop a tutor reading the key files (the
  AGENTS.md rule is the main guard).
- Linux and Windows (only macOS on Apple silicon).
- Whole lessons in Codex or GitHub Copilot CLI (only starting lesson 1.1 was tried).
- Human learners.

## Credits

The format, a course that runs inside an AI coding tool with a teaching script per lesson, is
borrowed from Carl Vellotti's [Claude Code for Product Managers](https://ccforpms.com/). The
syllabus follows Temporal's Securing Application Data course outline.

Found something wrong or confusing? Please open an issue.

## License

MIT. See [LICENSE](../LICENSE).
