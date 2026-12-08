# Interacting with Workflows, with an AI tutor

A hands-on course on talking to [Temporal](https://temporal.io) Workflows while they run, taught
interactively by the AI coding tool in your terminal: Claude Code, Codex, GitHub Copilot CLI, or
a similar tool. Your tutor explains one idea at a time, has you predict what will happen, then has
you build, break, and fix a real app to find out.

> **Unofficial.** This course is a community project. It is not affiliated with, endorsed by, or
> maintained by Temporal Technologies. It covers the same topics as Temporal's free
> [Interacting with Workflows](https://learn.temporal.io) course, which is the official place to
> learn Temporal. All lesson text and code here are original.

## What you'll build

You pick up **Parcel Pigeon**, the fictional same-day courier from [Temporal 102](../102/README.md),
three months on. Until now a booking ran from start to finish on its own; every new request needs
to talk to one while it runs. Couriers mark parcels delivered and customers change their
instructions (Signals). Business accounts get one long-running tab each, opened with
Signal-With-Start and kept small with Continue-As-New, and each delivered booking signals its tab.
Support asks a booking where it stands (Queries). Operations find bookings by zone and stage
(custom Search Attributes) and cancel a whole zone at once. Bookings wait for a courier on a
dispatch board, hear cancellations through heartbeats, give up in time with Cancellation Scopes,
and finally let the courier's own app complete the Activity (asynchronous Activity completion).

## Requirements

- An AI coding tool that runs in your terminal and reads `AGENTS.md` or `CLAUDE.md`, such as
  [Claude Code](https://docs.claude.com/en/docs/claude-code/overview),
  [Codex](https://developers.openai.com/codex/cli), or
  [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/copilot-cli). It needs to be able to
  read and edit files and run shell commands in this folder.
- Node.js 20.3 or newer (required by the Temporal TypeScript SDK 1.27)
- The Temporal CLI: `brew install temporal` on macOS, or see the
  [install guide](https://docs.temporal.io/cli#install)
- The Temporal basics, including testing with the time-skipping test environment. If you took
  Temporal 102 here, you have them. If not, lesson 1.1 includes a short catch-up; if Workflows and
  Activities are new to you, start with [Temporal 101](../101/README.md).

## Start

First time? See [GETTING-STARTED.md](../GETTING-STARTED.md) for installing the tools. Then, from
the repository root:

```bash
cd interacting
npm run check --prefix app   # checks your setup; changes nothing
claude                       # or: codex, copilot, ...
```

Then say **start lesson 1.1**. To resume later, open your AI tool in this folder and say "start
lesson" with the next number, or just say hello; the tutor reads your `PROGRESS.md` and picks up
where you left off. In Claude Code, `/start-1-1` and the other `/start-N-M` commands work too.

Start the tool **inside this folder**, not at the repository root; the course's instructions live
here.

You'll keep up to four terminal windows open alongside the AI tool: the Temporal dev server, the
courier pricing service, the Worker, and (from lesson 5.2) the dispatch board on port 4546. The
lessons tell you when.

## Lessons

About 2 hours 15 minutes in total, in thirteen lessons of 5 to 15 minutes.

| Say | Lesson | Interacting with Workflows topics covered |
|---|---|---|
| start lesson 1.1 | Welcome and setup | Course setup, the starting app, a catch-up for newcomers |
| start lesson 2.1 | Signals: a delivery you can mark done | What Signals are, developing and sending them (CLI and client), Signals in the Event History |
| start lesson 2.2 | Changing a booking in flight | A second Signal, unhandled Signals, the default handler, handler order, common issues |
| start lesson 2.3 | Business accounts (15 min) | Signal-With-Start, entity Workflows, Continue-As-New with a queue |
| start lesson 2.4 | Bookings that report back | Signals from one Workflow to another, a missing receiver |
| start lesson 3.1 | Queries: where is my parcel? | What Queries are, developing and sending them, static and dynamic definitions |
| start lesson 4.1 | Finding bookings | Visibility, List Filters, custom Search Attributes set at start, listing from the SDK |
| start lesson 4.2 | Tracking a booking's stage | Upserting from a Workflow, reading back, dev server restarts, removing, types |
| start lesson 5.1 | Canceling a booking | Canceling (CLI, SDK, Web UI), cleanup in a non-cancellable scope, batch cancel, cancel vs terminate |
| start lesson 5.2 | Waiting for a courier: heartbeats | Heartbeats, details, throttling, Heartbeat Timeout, canceling an Activity |
| start lesson 5.3 | Giving up on a courier | Cancellation Scopes, `withTimeout`, `consideredCancelled`, Activity cancellation types |
| start lesson 6.1 | Let the courier answer (15 min) | Asynchronous Activity completion, task tokens, completing and failing from a client |
| start lesson 6.2 | Wrap-up | Review, self-check, Updates in brief, next steps |

## How it's built

```
AGENTS.md                  instructor rules the AI tool follows in every lesson
CLAUDE.md                  one line: tells Claude Code to read AGENTS.md
.claude/commands/          /start-N-M shortcuts for Claude Code
lesson-modules/N.M-*/      one teaching script (LESSON.md) per lesson
company-context/           the Parcel Pigeon scenario
app/                       the app you extend (starts as Temporal 102's finished app)
app/dispatch-service/      the dispatch board, another team's service (lesson 5.2 on)
checkpoints/after-N-M/     app/src as it should be after each lesson, for catching up
CHEATSHEET.md              every term and command on one page
```

Choose **You drive** (you type the code) or **I drive** (the tutor edits, you predict) at the
start, and switch any time.

The app pins `@temporalio/*` 1.27.0, the same as Temporal 102; nothing in this course needs a newer
release. Search Attributes use the typed API (`typedSearchAttributes`, `defineSearchAttributeKey`)
that replaces the deprecated untyped one in 1.27.

**How it was checked:** the exercises, and the behaviors the lessons have you observe (Signals and
Queries in the Event History, a stuck Workflow Task waiting for a Search Attribute, what a dev
server restart forgets, cancels with and without cleanup, heartbeat timings, a Worker killed
mid-Activity, timeouts, and completing an Activity from outside), were run against Temporal CLI
1.10.1 (Server 1.32.2) with the course's own app before they were written down, on macOS with
Node 26. Every checkpoint type-checks and its tests pass. Background facts the lessons mention
without an exercise were checked against docs.temporal.io and the SDK's type definitions instead.
The lesson text was then fact-checked twice, independently, against Temporal's course and the
docs; agents took every lesson as learners, with Claude Code as the tutor, twice; and a final
review checked originality, ports and versions. Starting lesson 1.1 was also tried in Codex and
GitHub Copilot CLI. The last round of fixes (wording, a few added prediction questions and turn
breaks in the lesson scripts, and tutor-rule clarifications; no code changed) was not covered by
a learner run.

**Not tested:**
- The Web UI (the filter box and custom columns, Request Cancellation, the Signal and Query
  views). Every step has a CLI path, and that is what testing used.
- Linux and Windows (only macOS on Apple silicon). On Windows, `kill -9` (lesson 5.2) is
  `taskkill /F /PID <id>`; that was not tried.
- Anything remote: Temporal Cloud, including adding Search Attributes there through Cloud's own
  tooling and the rule that they can't be removed on Cloud.
- Facts checked only against the docs, not run: the limits on Signals per Workflow Execution,
  history and payload size limits, `continueAsNewSuggested` actually turning true, Visibility
  delay on production clusters, that Search Attribute values are stored unencrypted, the
  heartbeat throttle rule (only the one 4-second interval the lessons show was measured), Local
  Activities being cancelable without heartbeats, the Service closing executions at the Workflow
  Execution Timeout or history limits, `ActivityCancellationType.ABANDON`, external heartbeating
  and completing by Workflow and Activity ID, and Updates.
- Whole lessons in Codex or GitHub Copilot CLI (only starting lesson 1.1 was tried). Codex was
  run with network access allowed so the setup check could see local ports; its read-only sandbox
  was not tried with this course.
- Human learners.

## Credits

The format, a course that runs inside an AI coding tool with a teaching script per lesson, is
borrowed from Carl Vellotti's [Claude Code for Product Managers](https://ccforpms.com/). The
syllabus follows Temporal's Interacting with Workflows course outline.

Found something wrong or confusing? Please open an issue.

## License

MIT. See [LICENSE](../LICENSE).
