# Learn Temporal with AI

Hands-on courses on [Temporal](https://temporal.io), taught interactively by the AI coding tool in
your terminal: Claude Code, Codex, GitHub Copilot CLI, or a similar tool. Each course is one small,
real app that you build step by step, with a tutor that explains one idea at a time and has you
predict, run, break, and fix things.

> **Unofficial.** These courses are a community project. They are not affiliated with, endorsed
> by, or maintained by Temporal Technologies. They cover the same topics as Temporal's free
> courses at [learn.temporal.io](https://learn.temporal.io), which is the official place to learn
> Temporal. All lesson text and code here are original.

## Courses

| Folder | Course | You'll learn | Time |
|---|---|---|---|
| [`101/`](101/README.md) | Temporal 101 | Workflows, Activities, Workers, Event History, retries, replay | about 1.5 hours |
| [`102/`](102/README.md) | Temporal 102 | Inputs and IDs, timers, determinism, safe deploys, testing, debugging, production builds | about 2.5 hours |
| [`interacting/`](interacting/README.md) | Interacting with Workflows | Signals, Queries, Search Attributes, cancellation and Cancellation Scopes, Heartbeats, asynchronous Activity completion | about 2 hours 15 minutes |
| [`error-handling/`](error-handling/README.md) | Crafting an Error Handling Strategy | Failure types, `ApplicationFailure`, Retry Policies, timeouts, idempotency, Heartbeats, the Saga pattern | about 2 hours |
| [`workflow-versioning/`](workflow-versioning/README.md) | Versioning Workflows | Which changes need versioning, new Workflow Types, patching and retiring patches, replay testing before a deploy | about 1 hour 20 minutes |
| [`worker-versioning/`](worker-versioning/README.md) | Worker Versioning | Worker Deployments and Versions, Pinned and Auto-Upgrade Workflows, ramping, rollback | about 1 hour |
| [`securing-data/`](securing-data/README.md) | Securing Application Data | Data Converters, payload encryption, compression, a Codec Server, key rotation | about 1 hour 50 minutes |
| [`cloud-intro/`](cloud-intro/README.md) | Introduction to Temporal Cloud | Namespaces, API keys, the CLI and the app on Cloud, finding Workflows, account administration | about 1.5 hours |

All use TypeScript and continue the same app, for a fictional courier called Parcel Pigeon.

**Suggested order:** `101`, then `102`. The other six each start from 102's finished app and
don't depend on each other, so take them in any order; if you have no preference, go
`interacting`, `error-handling`, `workflow-versioning`, `worker-versioning`, `securing-data`,
`cloud-intro`. Each one's first lesson has a short catch-up for people who learned 102's material
elsewhere. `cloud-intro` needs your own Temporal Cloud account.

## Start

**Course site:** [williacj.github.io/learn-temporal-with-ai](https://williacj.github.io/learn-temporal-with-ai/),
with a copy-and-paste setup prompt for each course.

**New here? Follow [GETTING-STARTED.md](GETTING-STARTED.md)**: installing the tools, getting the
courses, a setup check for the course you pick, and troubleshooting, in about 15 minutes.

The short version, if you have Node.js 20.3+, the [Temporal CLI](https://docs.temporal.io/cli#install),
and an AI coding tool for the terminal:

```bash
git clone https://github.com/williacj/learn-temporal-with-ai
cd learn-temporal-with-ai/101     # or 102, interacting, ...
npm run check --prefix app        # checks your setup; changes nothing
claude                            # or: codex, copilot, ...
```

Then say **start lesson 1.1**. Open the AI tool inside a course folder, not here at the root: each
course's instructions live in its own folder.

**Your AI tool works on your own machine.** The tutor is an AI following the lesson's script: it
reads the course files and, depending on the mode you pick and your tool's permission settings,
edits files and runs commands such as `npm`, `temporal`, and the course's local servers. The
lessons keep it to the course folder, but an AI can still get things wrong:
keep your tool's approval prompts on, read what it asks to run before you allow it, and never
paste passwords or API keys into the chat.

## Problems and feedback

Found a mistake, or a lesson that doesn't match what you see? [Open an issue](https://github.com/williacj/learn-temporal-with-ai/issues) with the
course folder, the lesson and step, your AI tool, your operating system, and what you saw (paste
the error text). Leave out API keys, Temporal Cloud account details, and anything else private.

## License

MIT. See [LICENSE](LICENSE).
