# Temporal 101, with an AI tutor

A hands-on introduction to [Temporal](https://temporal.io), taught interactively by the AI coding
tool in your terminal: Claude Code, Codex, GitHub Copilot CLI, or a similar tool. Instead of
watching videos and then switching to an exercise environment, you learn in one place: your AI
tutor explains one idea at a time, has you predict what will happen, then has you build and break a
small real app to find out.

> **Unofficial.** This course is a community project. It is not affiliated with, endorsed by, or
> maintained by Temporal Technologies. It covers the same topics as Temporal's free
> [Temporal 101](https://learn.temporal.io) course, which is the official place to learn Temporal.
> All lesson text and code here are original.

## What you'll build

An app for **Parcel Pigeon**, a fictional same-day courier. A booking gets a price from a pricing
service, writes a receipt, and finishes even when the pricing service goes down and the process
running it crashes. Along the way you'll write Workflows and Activities in TypeScript, run them
from the CLI and from code, read their Event History, tune retries, and watch replay recover a
Workflow its Worker abandoned.

## Requirements

- An AI coding tool that runs in your terminal and reads `AGENTS.md` or `CLAUDE.md`, such as
  [Claude Code](https://docs.claude.com/en/docs/claude-code/overview),
  [Codex](https://developers.openai.com/codex/cli), or
  [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/copilot-cli). It needs to be able to
  read and edit files and run shell commands in this folder.
- Node.js 20.3 or newer (required by the Temporal TypeScript SDK 1.22)
- The Temporal CLI: `brew install temporal` on macOS, or see the
  [install guide](https://docs.temporal.io/cli#install)
- Some JavaScript or TypeScript. No Temporal or distributed-systems experience needed.

## Start

First time? See [GETTING-STARTED.md](../GETTING-STARTED.md) for installing the tools. Then, from
the repository root:

```bash
cd 101
npm run check --prefix app   # checks your setup; changes nothing
claude                       # or: codex, copilot, ...
```

Then say **start lesson 1.1**. Your tutor takes it from there. To resume later, open your AI tool
in this folder and say "start lesson" with the next number, or just say hello; the tutor reads your
`PROGRESS.md` and picks up where you left off. In Claude Code, `/start-1-1` and the other
`/start-N-M` commands work too.

Start the tool **inside this folder**, not at the repository root; the course's instructions live
here.

You'll keep up to three terminal windows open alongside the AI tool: the Temporal dev server, your
Worker, and the pricing service. The lessons tell you when to open each one.

## Lessons

About an hour and a half in total, in ten lessons of 5 to 15 minutes, plus an optional lesson on
Temporal Cloud (it needs a Cloud account).

| Say | Lesson | Temporal 101 topics covered |
|---|---|---|
| start lesson 1.1 | Welcome and setup | Course setup, local development environment |
| start lesson 1.2 | What Temporal is | Durable execution, Workflows, architecture, running a Temporal Service, SDKs, CLI |
| start lesson 2.1 | Your first Workflow | Workflow Definitions, input and output, initializing a Worker |
| start lesson 2.2 | Running a Workflow | Executing from the CLI and from code (exercise 1) |
| start lesson 2.3 | Seeing what happened | Event History in the CLI and the Web UI (exercise 2) |
| start lesson 2.4 | Changing a Workflow | Changing code, restarting Workers |
| start lesson 3.1 | Activities | Defining, registering, and executing Activities, timeouts |
| start lesson 3.2 | When things fail | Activity failure, Retry Policies, non-retryable errors (exercise 3) |
| start lesson 3.3 | The whole picture | Full code walkthrough, replay (exercise 4) |
| start lesson 3.4 | Wrap-up | Review and next steps |
| start lesson 4.1 | Running on Temporal Cloud (optional) | Beyond Temporal 101: connecting the finished app to a Temporal Cloud Namespace with an API key |

Next: [Temporal 102](../102/README.md), in this repository.

## How it's built

```
AGENTS.md                  instructor rules the AI tool follows in every lesson
CLAUDE.md                  one line: tells Claude Code to read AGENTS.md
.claude/commands/          /start-N-M shortcuts for Claude Code
lesson-modules/N.M-*/      one teaching script (LESSON.md) per lesson
company-context/           the Parcel Pigeon scenario
app/                       the app you build (starts with TODOs)
checkpoints/after-N-M/     app/src as it should be after each lesson, for catching up
CHEATSHEET.md              every term and command on one page
```

Each lesson script tells the tutor what to explain, where to stop and wait for you, what to have
you predict, and how to check your work. Choose **You drive** (you type the code) or **I drive**
(the tutor edits, you predict) at the start, and switch any time.

The app pins `@temporalio/*` 1.22.0. The finished app, the failure and crash exercises, and the
main CLI commands the lessons use were run against Temporal CLI 1.10.1. In December 2026 the lesson
text was fact-checked claim by claim against Temporal's Temporal 101 course (.NET edition) and
docs.temporal.io; where the two differed, the current docs won. A second reviewer checked the
corrections, and two full learner runs (by agents, with Claude Code as the tutor) took every
lesson before the course was made tool-neutral.

**Not tested:** whole lessons in Codex or GitHub Copilot CLI (only starting a lesson was tried in
each), tools other than those three, and the Web UI steps beyond what the lessons' CLI fallbacks
cover. Optional lesson 4.1 (Temporal Cloud) was taken end to end by the course author but had no
agent learner run.

## Credits

The format, a course that runs inside an AI coding tool with a teaching script per lesson, is
borrowed from Carl Vellotti's [Claude Code for Product Managers](https://ccforpms.com/). The
syllabus follows Temporal's Temporal 101 course outline.

Found something wrong or confusing? Please open an issue.

## License

MIT. See [LICENSE](../LICENSE).
