# Temporal 102, with an AI tutor

The second hands-on course on [Temporal](https://temporal.io), taught interactively by the AI
coding tool in your terminal: Claude Code, Codex, GitHub Copilot CLI, or a similar tool. Your
tutor explains one idea at a time, has you predict what will happen, then has you build, break,
and fix a real app to find out.

> **Unofficial.** This course is a community project. It is not affiliated with, endorsed by, or
> maintained by Temporal Technologies. It covers the same topics as Temporal's free
> [Temporal 102](https://learn.temporal.io) course, which is the official place to learn Temporal.
> All lesson text and code here are original.

## What you'll build

You pick up **Parcel Pigeon**, the fictional same-day courier from [Temporal 101](../101/README.md),
six weeks after launch, with a backlog of requests. You'll add delivery instructions, bookings
that can never be made twice, readable logs, and a follow-up message that waits durably. Then you
look under the hood: you read Event Histories closely, break determinism on purpose, ship a
deploy that strands bookings in flight, and rescue them. You write tests for Activities and
Workflows (including a replay test that would have caught that deploy), debug a teammate's bug in
a running booking, and finish with a production-style build.

## Requirements

- An AI coding tool that runs in your terminal and reads `AGENTS.md` or `CLAUDE.md`, such as
  [Claude Code](https://docs.claude.com/en/docs/claude-code/overview),
  [Codex](https://developers.openai.com/codex/cli), or
  [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/copilot-cli). It needs to be able to
  read and edit files and run shell commands in this folder.
- Node.js 20.3 or newer (required by the Temporal TypeScript SDK 1.27)
- The Temporal CLI: `brew install temporal` on macOS, or see the
  [install guide](https://docs.temporal.io/cli#install)
- The Temporal basics: Workflows, Activities, Workers, Task Queues, Event History, retries. If
  you took Temporal 101 here, you have them. If not, lesson 1.1 includes a short catch-up.

## Start

First time? See [GETTING-STARTED.md](../GETTING-STARTED.md) for installing the tools. Then, from
the repository root:

```bash
cd 102
npm run check --prefix app   # checks your setup; changes nothing
claude                       # or: codex, copilot, ...
```

Then say **start lesson 1.1**. To resume later, open your AI tool in this folder and say "start
lesson" with the next number, or just say hello; the tutor reads your `PROGRESS.md` and picks up
where you left off. In Claude Code, `/start-1-1` and the other `/start-N-M` commands work too.

Start the tool **inside this folder**, not at the repository root; the course's instructions live
here.

You'll keep up to four terminal windows open alongside the AI tool: the Temporal dev server, the
courier pricing service, and one or two Workers. The lessons tell you when.

## Lessons

About five hours in total, in thirteen lessons of 15 to 30 minutes.

| Say | Lesson | Temporal 102 topics covered |
|---|---|---|
| start lesson 1.1 | Welcome and setup | Course setup, the starting app, a catch-up for newcomers |
| start lesson 1.2 | Key concepts, revisited | Workflow vs Workflow Task failure, the Temporal Service's architecture, how executions close |
| start lesson 2.1 | Inputs, results, and IDs | Input and output best practices, Workflow IDs, ID Reuse and Conflict Policies, retention |
| start lesson 2.2 | Logs and results | Logging, customizing the logger, retrieving results |
| start lesson 2.3 | Durable timers | Timers, multiple Workers, a Worker stopping mid-Workflow (exercise 1), cancel vs terminate |
| start lesson 3.1 | Event History in depth | Commands and Events, Workflow Tasks, sticky execution, history limits |
| start lesson 3.2 | Determinism | Why it's required, the TypeScript sandbox, safe and unsafe changes |
| start lesson 3.3 | A bad deploy | Non-determinism errors, reset, recovering with compatible code |
| start lesson 4.1 | Testing Activities | Mocha, `MockActivityEnvironment`, testing failures |
| start lesson 4.2 | Testing Workflows | Time skipping, mocked Activities, replay tests (exercise 2) |
| start lesson 4.3 | Debugging | A Workflow that doesn't progress, terminating, fixing an Activity bug in flight (exercise 3) |
| start lesson 5.1 | Toward production | Building, Workflow bundles, client options, the CLI against a remote Service |
| start lesson 5.2 | Wrap-up | Review, self-check, next steps |

## How it's built

```
AGENTS.md                  instructor rules the AI tool follows in every lesson
CLAUDE.md                  one line: tells Claude Code to read AGENTS.md
.claude/commands/          /start-N-M shortcuts for Claude Code
lesson-modules/N.M-*/      one teaching script (LESSON.md) per lesson
company-context/           the Parcel Pigeon scenario
app/                       the app you extend (starts as Temporal 101's finished app)
checkpoints/after-N-M/     app/src as it should be after each lesson, for catching up
checkpoints/start-4-3/     a teammate's code, bug included, for lesson 4.3
CHEATSHEET.md              every term and command on one page
```

Choose **You drive** (you type the code) or **I drive** (the tutor edits, you predict) at the
start, and switch any time.

The app pins `@temporalio/*` 1.27.0. The exercises, and the behaviors the lessons have you
observe, were run against Temporal CLI 1.10.1 (Server 1.32.2) before they were written down. A few
background facts the lessons mention without an exercise (such as history size limits and
archival) were checked against docs.temporal.io instead. The lesson text was then fact-checked
against Temporal's Temporal 102 course and the docs, the corrections were reviewed, and agents
took every lesson as learners, with Claude Code as the tutor, three times in all.

**Not tested:**
- The Web UI. Every step has a CLI path, and that is what testing used.
- Linux and Windows (only macOS on Apple silicon). On Windows, `npm run start:prod` won't work as
  written.
- Anything remote: Temporal Cloud, a self-hosted cluster, or the mTLS example in lesson 5.1.
- Some facts were checked only against the docs, not run: history size limits, the Workflow ID
  Conflict Policy's alternatives, archival, `createLocal()`, cleanup inside
  `CancellationScope.nonCancellable`, and the sticky-queue timeout.
- Whole lessons in Codex or GitHub Copilot CLI (only starting a lesson was tried).
- Human learners.

## Credits

The format, a course that runs inside an AI coding tool with a teaching script per lesson, is
borrowed from Carl Vellotti's [Claude Code for Product Managers](https://ccforpms.com/). The
syllabus follows Temporal's Temporal 102 course outline.

Found something wrong or confusing? Please open an issue.

## License

MIT. See [LICENSE](../LICENSE).
