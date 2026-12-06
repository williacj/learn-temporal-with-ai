# Crafting an Error Handling Strategy, with an AI tutor

A hands-on course on handling failure in a [Temporal](https://temporal.io) application, taught
interactively by the AI coding tool in your terminal: Claude Code, Codex, GitHub Copilot CLI, or
a similar tool. Your tutor explains one idea at a time, has you predict what will happen, then has
you make each failure happen on purpose and decide what the app should do about it.

> **Unofficial.** This course is a community project. It is not affiliated with, endorsed by, or
> maintained by Temporal Technologies. It covers the same topics as Temporal's free
> [Crafting an Error Handling Strategy](https://learn.temporal.io) course, which is the official
> place to learn Temporal. All lesson text and code here are original.

## What you'll build

You pick up **Parcel Pigeon**, the fictional same-day courier from [Temporal 102](../102/README.md),
as it starts charging customers' cards. You'll meet every way that can go wrong, on purpose: a
card processor with bad minutes, rate limits, and outages; declined cards; a booking with no card;
a reply that never arrives and a card charged four times; a Worker that crashes halfway through
finding a courier; a booking that fails after the money moved; a customer who cancels. You'll
answer each with the right tool: non-retryable errors, Retry Policies, timeouts, idempotency keys,
heartbeats, and compensations (the Saga pattern), and finish with a booking where every failure
ends in a decision you made.

## Requirements

- An AI coding tool that runs in your terminal and reads `AGENTS.md` or `CLAUDE.md`, such as
  [Claude Code](https://docs.claude.com/en/docs/claude-code/overview),
  [Codex](https://developers.openai.com/codex/cli), or
  [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/copilot-cli). It needs to be able to
  read and edit files and run shell commands in this folder.
- Node.js 20.3 or newer (required by the Temporal TypeScript SDK 1.27)
- The Temporal CLI: `brew install temporal` on macOS, or see the
  [install guide](https://docs.temporal.io/cli#install)
- `curl` (preinstalled on macOS and most Linux systems)
- Temporal basics and a little more: Workflows, Activities, Workers, Task Queues, Event History,
  Retry Policies, Workflow IDs, testing. Temporal 102 (in [`../102`](../102/README.md)) covers all
  of it. If you learned elsewhere, lesson 1.1 includes a short catch-up.

## Start

First time? See [GETTING-STARTED.md](../GETTING-STARTED.md) for installing the tools. Then, from
the repository root:

```bash
cd error-handling
npm run check --prefix app   # checks your setup; changes nothing
claude                       # or: codex, copilot, ...
```

Then say **start lesson 1.1**. To resume later, open your AI tool in this folder and say "start
lesson" with the next number, or just say hello; the tutor reads your `PROGRESS.md` and picks up
where you left off. In Claude Code, `/start-1-1` and the other `/start-N-M` commands work too.

Start the tool **inside this folder**, not at the repository root; the course's instructions live
here.

You'll keep four terminal windows open alongside the AI tool: the Temporal dev server, the
courier service (port 4545), the payment service (port 4546), and a Worker. The lessons tell you
when.

## Lessons

About four hours in total, in eleven lessons of 15 to 30 minutes.

| Say | Lesson | Topics covered |
|---|---|---|
| start lesson 1.1 | Welcome and setup | Course setup, the starting app, a catch-up for newcomers |
| start lesson 1.2 | What can go wrong | Platform vs application failures; transient, intermittent, permanent; idempotence |
| start lesson 2.1 | Errors from Activities | `ApplicationFailure`, non-retryable errors, failures in the Event History (exercise 1) |
| start lesson 2.2 | Handling errors in the Workflow | Failing a Workflow on purpose, Workflow Task vs Execution failures, catching and wrapping, the failure classes (exercise 1) |
| start lesson 3.1 | Retry Policies | Defaults, a custom policy for one Activity, non-retryable error types (exercise 2) |
| start lesson 3.2 | Timeouts | Activity timeouts, Workflow timeouts, a lost reply |
| start lesson 3.3 | Charged twice: idempotency | Idempotency keys from Activity info, atomic steps, resetting a Workflow |
| start lesson 3.4 | Heartbeats | Crash detection, heartbeat timeouts, resuming from heartbeat details (exercise 2) |
| start lesson 4.1 | Undoing work: the Saga pattern | Compensations and their Retry Policy (exercise 3) |
| start lesson 4.2 | Canceling a booking | Cancellation, cleanup that survives it, cancellation through heartbeats, terminate (exercise 3) |
| start lesson 4.3 | Wrap-up | Review, self-check, next steps |

## How it's built

```
AGENTS.md                  instructor rules the AI tool follows in every lesson
CLAUDE.md                  one line: tells Claude Code to read AGENTS.md
.claude/commands/          /start-N-M shortcuts for Claude Code
lesson-modules/N.M-*/      one teaching script (LESSON.md) per lesson
company-context/           the Parcel Pigeon scenario
app/                       the app you extend (starts as Temporal 102's finished app)
app/payment-service/       a stand-in card processor you can make misbehave
checkpoints/after-N-M/     app/src as it should be after each lesson, for catching up
CHEATSHEET.md              every term and command on one page
```

Choose **You drive** (you type the code) or **I drive** (the tutor edits, you predict) at the
start, and switch any time.

The app pins `@temporalio/*` 1.27.0. Nothing in this course needs a newer release. Where Temporal's
course uses a field that doesn't exist in this SDK version (a run ID read inside an Activity),
lesson 3.3 uses the one that does: the run ID of the Workflow that called the Activity,
`activityInfo().workflowExecution?.runId`.

**How it was checked:** the exercises, and the behaviors the lessons have you observe (retry
gaps, timeouts, charge counts, crash recovery times, the order of compensations, cancellation),
were run against Temporal CLI 1.10.1 (Server 1.32.2) with the course's own app before they were
written down, on macOS with Node 26. Every checkpoint type-checks and its tests pass. A few
background facts the lessons mention without an exercise (such as the default Retry Policy and
the Workflow Task timeout's default) were checked against docs.temporal.io and the SDK's type
definitions instead. The lesson text was then fact-checked twice, independently, against
Temporal's course and the docs; agents took every lesson as learners, with Claude Code as the
tutor, twice; and a final review checked originality, ports and versions. Starting lesson 1.1 was
also tried in Codex and GitHub Copilot CLI. The last round of fixes (wording and a few added turn
breaks in the lesson scripts; no code changed) was not covered by a learner run.

**Not tested:**
- The Web UI. Every step has a CLI path, and that is what testing used.
- Linux and Windows (only macOS on Apple silicon). On Windows, `kill -9` is
  `taskkill /F /PID <id>`, and `CARD=card-0002 npm run client ...` needs a different form in
  PowerShell; neither was tried.
- `ServerFailure` and `ChildWorkflowFailure` are named but never produced (the app has no child
  Workflows, and a Service-side failure can't be caused on demand).
- Workflow Retry Policies, run timeouts, and Workflow Task timeouts are explained, not run (an
  execution timeout is run). Schedule-to-start timeouts were run once while planning, not in a
  lesson.
- Failure converters and encrypting failure messages are mentioned only.
- Anything remote: Temporal Cloud or a self-hosted cluster.
- Whole lessons in Codex or GitHub Copilot CLI (only starting lesson 1.1 was tried). Codex was
  run with network access allowed so the setup check could see local ports; its read-only sandbox
  was not tried with this course.
- Human learners.

## Credits

The format, a course that runs inside an AI coding tool with a teaching script per lesson, is
borrowed from Carl Vellotti's [Claude Code for Product Managers](https://ccforpms.com/). The
syllabus follows Temporal's Crafting an Error Handling Strategy course outline.

Found something wrong or confusing? Please open an issue.

## License

MIT. See [LICENSE](../LICENSE).
