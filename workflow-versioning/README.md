# Versioning Workflows, with an AI tutor

A hands-on course on changing [Temporal](https://temporal.io) Workflow code while executions of it
are still running, in TypeScript, taught interactively by the AI coding tool in your terminal:
Claude Code, Codex, GitHub Copilot CLI, or a similar tool. Your tutor explains one idea at a time,
has you predict what will happen, then has you ship, break, and fix real deploys to find out.

> **Unofficial.** This course is a community project. It is not affiliated with, endorsed by, or
> maintained by Temporal Technologies. It covers the same topics as Temporal's free
> Versioning Workflows course on [learn.temporal.io](https://learn.temporal.io), which is the
> official place to learn Temporal. All lesson text and code here are original.

## What you'll build

You pick up **Parcel Pigeon**, the fictional same-day courier from [Temporal 102](../102/README.md),
three months later. Bookings wait a long time before they finish, so every change to the booking
Workflow lands on bookings that are halfway through. You'll sort safe changes from risky ones,
ship a new step (a courier named on every receipt) first as a new Workflow Type and then with the
patching API, retire the patch in two more deploys, and finish with a check that replays what's
running on the server against your new code before every deploy.

## Requirements

- An AI coding tool that runs in your terminal and reads `AGENTS.md` or `CLAUDE.md`, such as
  [Claude Code](https://docs.claude.com/en/docs/claude-code/overview),
  [Codex](https://developers.openai.com/codex/cli), or
  [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/copilot-cli). It needs to be able to
  read and edit files and run shell commands in this folder.
- Node.js 20.3 or newer (required by the Temporal TypeScript SDK 1.27)
- The Temporal CLI: `brew install temporal` on macOS, or see the
  [install guide](https://docs.temporal.io/cli#install)
- What Temporal 102 teaches: Workflows, Activities, Workers, Event History, replay, determinism,
  and testing. If you took Temporal 102 here, you have it. If not, lesson 1.1 includes a short
  catch-up.

## Start

First time? See [GETTING-STARTED.md](../GETTING-STARTED.md) for installing the tools. Then, from
the repository root:

```bash
cd workflow-versioning
npm run check --prefix app   # checks your setup; changes nothing
claude                       # or: codex, copilot, ...
```

Then say **start lesson 1.1**. To resume later, open your AI tool in this folder and say "start
lesson" with the next number, or just say hello; the tutor reads your `PROGRESS.md` and picks up
where you left off. In Claude Code, `/start-1-1` and the other `/start-N-M` commands work too.

Start the tool **inside this folder**, not at the repository root; the course's instructions live
here.

You'll keep three terminal windows open alongside the AI tool: the Temporal dev server, the
courier pricing service, and one Worker, which you'll stop and start for every deploy. The lessons
tell you when.

## Lessons

About 2 hours 40 minutes in total, in seven lessons of 15 to 30 minutes. That's longer than the
official course's hour and a half, because most lessons wait on real Timers (a booking's
one-minute follow-up) to show what a deploy does to bookings in flight.

| Say | Lesson | Versioning Workflows topics covered |
|---|---|---|
| start lesson 1.1 | Welcome and setup | Course setup, the starting app, a recap of replay, non-determinism, and testing |
| start lesson 1.2 | Which changes need versioning? | What versioning is, finding open executions by Workflow Type, retrieving an Event History, what the determinism check compares, the approaches |
| start lesson 2.1 | A new Workflow Type | Versioning by Workflow Type, checking for open executions before deleting the old type, the costs |
| start lesson 2.2 | Patching a running Workflow | The patching API, markers and `TemporalChangeVersion`, testing with saved histories (the hands-on exercise) |
| start lesson 2.3 | Retiring a patch | Deprecating and removing patches, finding Workflows by version, Queries on closed executions |
| start lesson 3.1 | Replay before you deploy | `Worker.runReplayHistories` over files and over what's running, shipping a second patch |
| start lesson 3.2 | Choosing a strategy | Comparing approaches, best practices, Worker Versioning in brief, self-check |

## How it's built

```
AGENTS.md                  instructor rules the AI tool follows in every lesson
CLAUDE.md                  one line: tells Claude Code to read AGENTS.md
.claude/commands/          /start-N-M shortcuts for Claude Code
lesson-modules/N.M-*/      one teaching script (LESSON.md) per lesson
company-context/           the Parcel Pigeon scenario
app/                       the app you extend (starts as Temporal 102's finished app)
checkpoints/after-N-M/     app/src as it should be after each lesson, for catching up
checkpoints/histories/     recorded Event Histories, for catching up mid-course
CHEATSHEET.md              every term and command on one page
```

Choose **You drive** (you type the code) or **I drive** (the tutor edits, you predict) at the
start, and switch any time.

The app pins `@temporalio/*` 1.27.0; everything the course uses (`patched`, `deprecatePatch`,
`Worker.runReplayHistories`, `intoHistories`) is in that release.

## How it was checked

Every lesson's steps, with its exact commands and order numbers, were run against Temporal CLI
1.10.1 (Server 1.32.2) on a local dev server before the lessons were written: each deploy, the test
results and error messages, event numbers, Timer gaps, search attribute values and List Filters,
and what happens when a Workflow Type is deleted or a patch is removed too early. Every checkpoint
type-checks and passes its tests, with and without the recorded histories. The outline was reviewed
for coverage and teaching; two independent fact-checks re-ran every lesson against the docs and the
SDK's type definitions; and agents took all seven lessons as learners twice, with Claude Code as
the tutor. The first run's transcripts were reviewed against the tutor rules, and a final review
checked consistency. Lesson 1.1 was also started in Codex and GitHub Copilot CLI. The last round of
fixes (wording, and splitting a few long tutor turns) was not covered by a learner run.

**Not tested:**
- The Web UI: the List Filter search box, downloading a history as JSON, and search attributes on
  a Workflow's page. Every step has a CLI path, and that is what testing used.
- List Filters and `TemporalChangeVersion` on other setups (Temporal Cloud, self-hosted with other
  visibility stores): not tried; the docs describe what each supports. Everything ran on the
  local dev server.
- Worker Versioning and a Task Queue per version: described from the docs, not used.
- Other SDKs' patching and the values they write to `TemporalChangeVersion`.
- Linux and Windows (only macOS).
- Whole lessons in Codex or GitHub Copilot CLI (only starting lesson 1.1 was tried). In Codex's
  read-only sandbox, the setup check couldn't reach local ports, so it reported no Temporal Service
  and a free courier port even though both were running.
- Human learners. The learner runs were done by agents.

## Credits

The format, a course that runs inside an AI coding tool with a teaching script per lesson, is
borrowed from Carl Vellotti's [Claude Code for Product Managers](https://ccforpms.com/). The
syllabus follows Temporal's Versioning Workflows course outline.

Found something wrong or confusing? Please open an issue.

## License

MIT. See [LICENSE](../LICENSE).
