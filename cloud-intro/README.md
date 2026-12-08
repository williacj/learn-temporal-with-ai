# Introduction to Temporal Cloud, with an AI tutor

A hands-on course on moving a [Temporal](https://temporal.io) application from the local dev
server to Temporal Cloud, taught interactively by the AI coding tool in your terminal: Claude
Code, Codex, GitHub Copilot CLI, or a similar tool. Your tutor explains one idea at a time, has
you predict what will happen, then has you run it, break it, and fix it to find out.

> **Unofficial.** This course is a community project. It is not affiliated with, endorsed by, or
> maintained by Temporal Technologies. It covers the same topics as Temporal's free
> [Introduction to Temporal Cloud](https://learn.temporal.io) course, which is the official place
> to learn Temporal. All lesson text and code here are original.

## What you'll do

You pick up **Parcel Pigeon**, the fictional same-day courier from [Temporal 102](../102/README.md),
as the team moves its bookings to Temporal Cloud. You sort out what Cloud runs and what stays
yours, and what Cloud stores. You set up a staging Namespace locally, then point the `temporal`
CLI at your own Cloud Namespace with an API key (and break the connection on purpose twice). You
run the app's own client and Worker against Cloud, strand a booking with no Worker and rescue it,
find bookings on a shared Namespace with List Filters, and clean up after yourself. The last part
is a guided tour of what account administrators look after: roles, users, service accounts,
Namespaces, keys and certificates, metrics, audit logs, and usage.

## Requirements

- An AI coding tool that runs in your terminal and reads `AGENTS.md` or `CLAUDE.md`, such as
  [Claude Code](https://docs.claude.com/en/docs/claude-code/overview),
  [Codex](https://developers.openai.com/codex/cli), or
  [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/copilot-cli). It needs to be able to
  read and edit files and run shell commands in this folder.
- Node.js 20.3 or newer (required by the Temporal TypeScript SDK 1.27)
- The Temporal CLI: `brew install temporal` on macOS, or see the
  [install guide](https://docs.temporal.io/cli#install)
- **Your own Temporal Cloud account and a Namespace in it** that uses API-key authentication and
  that you may start and terminate Workflows in, plus an API key for it. This course can't create
  them; see [Get started with Temporal Cloud](https://docs.temporal.io/cloud/get-started). The
  course runs a handful of short Workflows there, which count toward your account's usage. Without
  an account you can still take Part 1, the code changes and local connection check in lesson
  2.2, the local part of lesson 2.3, and Part 3.
- The Temporal basics. If you took Temporal 102 here, you have them; if not, lesson 1.1 includes a
  short catch-up.

## Start

First time? See [GETTING-STARTED.md](../GETTING-STARTED.md) for installing the tools. Then, from
the repository root:

```bash
cd cloud-intro
npm run check --prefix app   # checks your setup; changes nothing, never prints a key
claude                       # or: codex, copilot, ...
```

Then say **start lesson 1.1**. To resume later, open your AI tool in this folder and say "start
lesson" with the next number, or just say hello; the tutor reads your `PROGRESS.md` and picks up
where you left off. In Claude Code, `/start-1-1` and the other `/start-N-M` commands work too.

Start the tool **inside this folder**, not at the repository root; the course's instructions live
here.

Your API key never goes to the tutor: you load it into your own terminal at a hidden prompt, and
you run the commands that talk to Cloud yourself. You'll keep a few terminal windows open
alongside the AI tool: the dev server, the courier pricing service, a local Worker, and from
lesson 2.1 one or two "Cloud terminals". The lessons tell you when.

## Lessons

About an hour and a half in total, in seven lessons of 10 to 15 minutes.

| Say | Lesson | Introduction to Temporal Cloud topics covered |
|---|---|---|
| start lesson 1.1 | Welcome and setup | About the course, setup, what your Cloud account needs |
| start lesson 1.2 | What Cloud runs, and Namespaces | The role of Temporal Cloud, logging in and the UI, what a Namespace is |
| start lesson 2.1 | API keys, and the CLI on Cloud | Authentication; beyond the class course: the CLI on Cloud with variables, flags, and profiles |
| start lesson 2.2 | Parcel Pigeon on Cloud | Cloud's role in practice, Workflows in the UI; beyond: the app's client and Worker on Cloud |
| start lesson 2.3 | Finding bookings on Cloud | The Workflows list and filters, Search Attributes |
| start lesson 3.1 | The account: people and access | Navigating the UI, getting help, Namespaces, roles, users; beyond: service accounts, key and certificate rotation |
| start lesson 3.2 | Metrics, audit logs, and usage | Observability, the metrics endpoint, usage; beyond: audit logs; conclusion |

## How it's built

```
AGENTS.md                  instructor rules the AI tool follows in every lesson
CLAUDE.md                  one line: tells Claude Code to read AGENTS.md
.claude/commands/          /start-N-M shortcuts for Claude Code
lesson-modules/N.M-*/      one teaching script (LESSON.md) per lesson
company-context/           the Parcel Pigeon scenario
app/                       the app (starts as Temporal 102's finished app)
checkpoints/after-2-2/     app/src after lesson 2.2, the only lesson that changes code
CHEATSHEET.md              every term and command on one page
```

Choose **You drive** (you type the code) or **I drive** (the tutor edits, you predict) at the
start, and switch any time. In both modes, commands against Cloud run in your terminal.

The app pins `@temporalio/*` 1.27.0, the same as Temporal 102; nothing in this course needs a newer
release. The client and Worker turn TLS on when an API key is set (`tls: true` with `apiKey`),
because Temporal Cloud requires TLS. In a terminal with a `WORKFLOW_ID_PREFIX`, the client and
Worker also put the prefix in front of the Task Queue name, so on a shared Namespace each
person's Worker runs only their own bookings.

**How it was checked:** the local exercises (the setup check in nine different terminal states,
a second Namespace on the dev server, a client and Worker in different Namespaces, CLI profiles
and which setting wins, Search Attributes) were run against Temporal CLI 1.10.1 (Server 1.32.2)
on macOS with Node 26 before they were written down. The Cloud exercises were run against a real
Temporal Cloud Namespace with a Namespace-scoped API key: the CLI with environment variables,
flags, and a profile; the short Namespace name, a missing key, an empty key, and a wrong key;
`npm run ping` in each of those states; a booking with no Cloud Worker, then picked up; Worker
identity in the history; a Worker stopped during the Timer and restarted; every List Filter and
count in lesson 2.3; and terminate by ID and by query. The Action count in lesson 3.2 was taken
from a real booking's history and the docs' list of Actions. The Cloud UI was looked at
read-only (the Namespace list, a Namespace's overview, its Workflows page with a query). Account
administration was checked against docs.temporal.io only. The checkpoint type-checks and its
tests pass. The lesson text was then fact-checked twice, independently, against Temporal's
course, the docs, and the same Cloud Namespace; agents took every lesson as learners, with Claude
Code as the tutor, twice, running the Cloud steps against that Namespace; and a final review
checked originality, ports, versions, and that no key or account detail appears in the files.
Starting lesson 1.1 was also tried in Codex and GitHub Copilot CLI. The last round of fixes
(wording in the lesson scripts and cheat sheet about authentication methods and what is fixed
when a Namespace is created, a turn break and clearer instructions in a few steps, and one code
comment in the checkpoint; no code changed) was not covered by a learner run.

**Not tested:**
- Anything that changes a Cloud account: creating, editing, or deleting Namespaces; deletion
  protection; inviting, editing, or removing users; roles and permissions; service accounts;
  creating, rotating, or deleting API keys (`setApiKey` was type-checked only), including how a
  brand-new key behaves in its first minute; certificates and
  mTLS connections (the code in lesson 3.1 was type-checked only); switching a Namespace's
  authentication method; custom Search Attributes on Cloud (listing them was refused for the test
  key); the Codec Server setting; support requests.
- The OpenMetrics endpoint and SDK metrics, audit logs, and the usage and billing pages (checked
  against the docs only).
- Signing in to the Cloud UI, and most of its pages: the Connect dialog, Settings, users and
  service accounts, usage, and a single Workflow's page were not opened. Projects (shown by the UI
  as a preview) are mentioned, not used.
- Regional endpoints and High Availability Namespaces; a Namespace that allows only mTLS, or
  both methods; accounts where users can't create API keys. Whether a Namespace's cloud provider
  or region can change after creation (the docs don't say).
- The `temporal cloud` CLI extension and `tcld` (neither is part of the standard CLI 1.10.1).
- The local Web UI. Every Web UI step has a CLI path, and that is what testing used.
- Linux and Windows (only macOS on Apple silicon). On Windows, the `export` and `read -s` lines
  in lesson 2.1 need PowerShell equivalents, which the course doesn't give.
- Whole lessons in Codex or GitHub Copilot CLI (only starting lesson 1.1 was tried, against a
  local dev server; neither tool was given Cloud credentials). Codex was run with network access
  allowed so the setup check could see local ports; its read-only sandbox was not tried.
- Human learners.

## Credits

The format, a course that runs inside an AI coding tool with a teaching script per lesson, is
borrowed from Carl Vellotti's [Claude Code for Product Managers](https://ccforpms.com/). The
syllabus follows Temporal's Introduction to Temporal Cloud course outline, with additions for API
keys and connecting real code.

Found something wrong or confusing? Please open an issue.

## License

MIT. See [LICENSE](../LICENSE).
