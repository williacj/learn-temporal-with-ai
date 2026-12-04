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
| [`101/`](101/README.md) | Temporal 101 | Workflows, Activities, Workers, Event History, retries, replay | about 3 hours |
| [`102/`](102/README.md) | Temporal 102 | Inputs and IDs, timers, determinism, safe deploys, testing, debugging, production builds | about 5 hours |

Both use TypeScript and continue the same app, for a fictional courier called Parcel Pigeon.

## Start

**New here? Follow [GETTING-STARTED.md](GETTING-STARTED.md)**: installing the tools, getting the
course, a setup check, and troubleshooting, in about 15 minutes.

The short version, if you have Node.js 20.3+, the [Temporal CLI](https://docs.temporal.io/cli#install),
and an AI coding tool for the terminal:

```bash
git clone https://github.com/williacj/learn-temporal-with-ai
cd learn-temporal-with-ai/101     # or 102
npm run check --prefix app        # checks your setup; changes nothing
claude                            # or: codex, copilot, ...
```

Then say **start lesson 1.1**. Open the AI tool inside a course folder, not here at the root: each
course's instructions live in its own folder.

## License

MIT. See [LICENSE](LICENSE).
