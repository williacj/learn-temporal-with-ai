# Worker Versioning, with an AI tutor

A short hands-on course on Worker Versioning in [Temporal](https://temporal.io), taught
interactively by the AI coding tool in your terminal: Claude Code, Codex, GitHub Copilot CLI, or a
similar tool. Your tutor explains one idea at a time, has you predict what will happen, then has
you run two versions of a Worker side by side to find out.

> **Unofficial.** This course is a community project. It is not affiliated with, endorsed by, or
> maintained by Temporal Technologies. It covers the same topics as Temporal's free
> [Worker Versioning](https://learn.temporal.io) course, which is the official place to learn
> Temporal. All lesson text and code here are original.

## What you'll build

You pick up **Parcel Pigeon**, the fictional same-day courier from [Temporal 102](../102/README.md),
three months on. Every booking waits a day before its follow-up, so there are always bookings in
flight, and Support wants a change that would break every one of them. You make the booking
Worker versioned, roll out the change as a second version while the first keeps serving its own
bookings, watch a PINNED booking survive the rollout and an AUTO_UPGRADE one break, and roll back
with one command. Then a teammate's change gets a trial booking, a 50% ramp, a bug, a rollback, an
emergency move of the stuck bookings, and a fix that ships safely.

## Requirements

- An AI coding tool that runs in your terminal and reads `AGENTS.md` or `CLAUDE.md`, such as
  [Claude Code](https://docs.claude.com/en/docs/claude-code/overview),
  [Codex](https://developers.openai.com/codex/cli), or
  [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/copilot-cli). It needs to be able to
  read and edit files and run shell commands in this folder.
- Node.js 20.3 or newer (required by the Temporal TypeScript SDK 1.27)
- The Temporal CLI, a recent one: the course uses the `temporal worker deployment` commands and
  was tested with CLI 1.10.1. `brew install temporal` (or `brew upgrade temporal`) on macOS, or see
  the [install guide](https://docs.temporal.io/cli#install). `npm run check` tells you if yours is
  too old.
- Temporal basics, including replay and the non-determinism error. If you took Temporal 102 here,
  you have them. If not, lesson 1.1 includes a short catch-up. This course doesn't depend on any
  other course in this repository.

## Start

First time? See [GETTING-STARTED.md](../GETTING-STARTED.md) for installing the tools. Then, from
the repository root:

```bash
cd worker-versioning
npm run check --prefix app   # checks your setup; changes nothing
claude                       # or: codex, copilot, ...
```

Then say **start lesson 1.1**. To resume later, open your AI tool in this folder and say "start
lesson" with the next number, or just say hello; the tutor reads your `PROGRESS.md` and picks up
where you left off. In Claude Code, `/start-1-1` and the other `/start-N-M` commands work too.

Start the tool **inside this folder**, not at the repository root; the course's instructions live
here.

You'll keep up to four terminal windows open alongside the AI tool: the Temporal dev server, the
courier pricing service, and two Workers of different versions. The lessons tell you when. The dev
server is started with `npm run server`, which adds two settings to `temporal server start-dev`
so that old versions are reported as finished within seconds (see `app/scripts/server.mjs`). If a
dev server or courier from another course is still running, stop it first: they use the same
ports (7233, 8233, 4545).

## Lessons

About 1 hour 50 minutes in total, in six lessons, plus 10 minutes of catch-up if you're new to
Temporal 102's topics. That's longer than a read-through would take, because you run every
rollout, ramp and rollback yourself, with real one-minute waits in between.

| Say | Lesson | Worker Versioning topics covered |
|---|---|---|
| start lesson 1.1 | Welcome and setup | Course setup, the starting app, a catch-up on replay and non-determinism |
| start lesson 1.2 | Why Worker Versioning? | The deployment problem, the alternatives (including patching), rolling, blue-green and rainbow deployments, Worker Deployments and Versions, Build IDs, the Current Version, PINNED and AUTO_UPGRADE |
| start lesson 2.1 | Versioned Workers | Configuring a versioned Worker, the default and per-Workflow behavior, no Current Version, setting it, inspecting versions |
| start lesson 2.2 | Two versions at once | Rolling out an incompatible change, PINNED vs AUTO_UPGRADE in practice, overrides, instant rollback, drainage and retiring a version |
| start lesson 2.3 | Test, ramp, and rescue | Pre-deployment tests, Ramping Versions, rolling back a ramp, moving Workflows in an emergency, fixing forward, AUTO_UPGRADE on a compatible change |
| start lesson 3.1 | Choosing a strategy | Choosing behaviors, child Workflows and Continue-As-New, review, self-check, next steps |

## How it's built

```
AGENTS.md                  instructor rules the AI tool follows in every lesson
CLAUDE.md                  one line: tells Claude Code to read AGENTS.md
.claude/commands/          /start-N-M shortcuts for Claude Code
lesson-modules/N.M-*/      one teaching script (LESSON.md) per lesson
company-context/           the Parcel Pigeon scenario
app/                       the app you extend (starts as Temporal 102's finished app)
checkpoints/after-N-M/     app/src as it should be after each lesson, for catching up
checkpoints/start-2-3/     a teammate's change, bug included, for lesson 2.3
CHEATSHEET.md              every term and command on one page
```

Choose **You drive** (you type the code) or **I drive** (the tutor edits, you predict) at the
start, and switch any time.

The app pins `@temporalio/*` 1.27.0, the same as Temporal 102. It has everything the course needs
except a client method for changing a running Workflow's versioning override; the course uses
`temporal workflow update-options` from the CLI for that. Starting a Workflow with an override (`versioningOverride`) is in 1.27.0 and is used.

**How it was checked.** Every exercise, and every output line, timing and error message the
lessons quote, was run against Temporal CLI 1.10.1 (Server 1.32.2) on a local dev server before it
was written down, using the checkpoint code. Every checkpoint type-checks and passes its tests. The
dev server needed no special configuration for Worker Deployments; the two drainage settings in
`npm run server` only make drainage status appear within seconds instead of about three minutes.
A few background facts (drainage and Queries on closed Workflows, how ramps treat AUTO_UPGRADE
Workflows, child Workflows and Continue-As-New) were checked against docs.temporal.io instead.
Two independent fact-checks re-ran the behavioral claims, and agents then took every lesson as
learners, with Claude Code as the tutor, twice; the tutor's messages were also reviewed against
the course rules. The last round of fixes (the tutor now checks running Workers with
`temporal worker list`, plus wording and shorter turns) was checked by running the commands, but
not covered by a learner run.

**Not tested:**
- The Web UI (including its Worker Deployments view). Every step has a CLI path, and that is what
  testing used.
- Linux and Windows (only macOS on Apple silicon). On Windows, `npm run start:prod` won't work as
  written.
- Anything remote: Temporal Cloud or a self-hosted cluster, where the drainage settings are not
  yours to change.
- Some facts were checked only against the docs, not run: AUTO_UPGRADE Workflows following a
  ramp, Queries on closed Workflows needing the old version's Workers, child Workflows and
  Continue-As-New under versioning, the experimental upgrade-on-Continue-As-New option, the
  Temporal Worker Controller, and the deprecation of the older Build-ID-based versioning (seen in
  the SDK's type definitions).
- The `one_time` override behavior (not taught).
- Whole lessons in Codex or GitHub Copilot CLI (only starting lesson 1.1 was tried).
- Human learners.

## Credits

The format, a course that runs inside an AI coding tool with a teaching script per lesson, is
borrowed from Carl Vellotti's [Claude Code for Product Managers](https://ccforpms.com/). The
syllabus follows Temporal's Worker Versioning course outline.

Found something wrong or confusing? Please open an issue.

## License

MIT. See [LICENSE](../LICENSE).
