# Getting started

From nothing to your first lesson in about 15 minutes. You'll install a few tools, get the
courses, check your setup for one, and then talk to your tutor.

The courses were built and tested on macOS. Linux should work the same way. Windows hasn't been
tested; if you try it, use PowerShell or Windows Terminal.

## 1. Open a terminal

- **Mac:** press Cmd+Space, type **Terminal**, and press Return.
- **Windows:** open the Start menu and type **Terminal** (or **PowerShell**).
- **Linux:** you probably know where yours is.

Everything below is typed in this window.

## 2. Install the tools

You need four things. Check each one with the command shown; if it prints a version, you have it.

| Tool | Check | Install |
|---|---|---|
| Node.js 20.3 or newer | `node --version` | The LTS version from [nodejs.org](https://nodejs.org), or `brew install node` on a Mac with Homebrew |
| Temporal CLI | `temporal --version` | `brew install temporal` on a Mac, otherwise see [docs.temporal.io/cli](https://docs.temporal.io/cli#install) |
| Git | `git --version` | Usually already there; otherwise [git-scm.com](https://git-scm.com). (You can skip Git and download a ZIP instead; see step 3.) |
| An AI coding tool for the terminal | see the tool's docs | [Claude Code](https://claude.com/claude-code), [Codex CLI](https://github.com/openai/codex), [GitHub Copilot CLI](https://github.com/github/copilot-cli), or a similar tool that reads `AGENTS.md`. Each needs its own account. |

After installing something, **open a new terminal window** so it can find the new command.

## 3. Get the courses

All eight courses are in one repository, one folder each. Pick one way to get it.

### Option A: let your AI tool do it

Make an empty folder, open your AI tool in it, and paste this:

```text
Clone https://github.com/williacj/learn-temporal-with-ai into this folder. Don't run anything
else or start any servers. When it's done, list the course folders it holds.
```

### Option B: do it yourself

```bash
git clone https://github.com/williacj/learn-temporal-with-ai
```

No Git? On the repository's GitHub page, click **Code**, then **Download ZIP**, and unzip it.
The unzipped folder is called `learn-temporal-with-ai-main`; use that name wherever step 4 says
`learn-temporal-with-ai`.

## 4. Check your setup for a course

Pick a course folder (see "Which course first?" below; new to Temporal: `101`). Then, from the
same folder as in step 3, paste this into your AI tool, with your course's folder in place of
`101` both times. (The [course site](https://williacj.github.io/learn-temporal-with-ai/) has this prompt
ready to copy for each course under **Get the course**. It also clones the repository, if you skipped
step 3.)

```text
If there's no learn-temporal-with-ai folder here, clone
https://github.com/williacj/learn-temporal-with-ai into this folder. Then run
"npm run check --prefix app" in its 101 folder and help me install anything it marks FAIL.
Don't start any servers. When the check passes, tell me how to open you in the 101 folder so I
can start lesson 1.1.
```

Or do it yourself:

```bash
cd learn-temporal-with-ai/101        # or 102, interacting, ...
npm run check --prefix app
```

`npm run check --prefix app`, run inside a course folder, checks everything the course needs. It
only looks; it doesn't start or change anything.

```text
OK    Node.js 26.13.0
OK    Temporal CLI: temporal version 1.10.1 (Server 1.32.2, UI 2.56.4)
INFO  The app's packages aren't installed yet
      Lesson 1.1 has you run npm install in app/.
INFO  No Temporal Service at localhost:7233 yet
      That is fine: the lessons have you start one with: temporal server start-dev
OK    Port 4545 is free for the courier service

Your setup is ready for the course.
```

`INFO` lines are fine: the first lesson takes care of them. Fix anything marked `FAIL` (the
message says how) and run it again. Your tutor runs this check again at the start of lesson 1.1.

## 5. Start the first lesson

Open your AI tool **inside the course folder** (not the repository's top folder: each course's
instructions live in its own folder), then say:

> start lesson 1.1

In Claude Code you can also type `/start-1-1`. The tutor asks a couple of questions, then you're
under way.

**Coming back later:** open your AI tool in the same course folder and say "start lesson" with
the next number, or just say hello. Your progress is kept in `PROGRESS.md` in the course folder.

**Your AI tool works on your own machine.** The tutor is an AI following the lesson's script: it
reads the course files and, depending on the mode you pick and your tool's permission settings,
edits files and runs commands such as `npm`, `temporal`, and the course's local servers. The
lessons keep it to the course folder, but an AI can still get things wrong:
keep your tool's approval prompts on, read what it asks to run before you allow it, and never
paste passwords or API keys into the chat.

## Which course first?

- **New to Temporal:** start with `101`, then take `102`.
- **Took Temporal 101 somewhere else**, such as at [learn.temporal.io](https://learn.temporal.io):
  you can start with `102`. Its first lesson has a short catch-up on the starting app.
- **Finished 102** (here or elsewhere): the other six courses each start from 102's finished app
  and don't depend on each other, so pick by interest. If you have no preference, this order works:

  | Folder | Course | Time |
  |---|---|---|
  | `interacting` | Interacting with Workflows: Signals, Queries, Search Attributes, cancellation | about 2 hours 15 minutes |
  | `error-handling` | Crafting an Error Handling Strategy: failures, retries, timeouts, Sagas | about 2 hours |
  | `workflow-versioning` | Versioning Workflows: patching and replay testing | about 1 hour 20 minutes |
  | `worker-versioning` | Worker Versioning: Worker Deployments, Pinned and Auto-Upgrade | about 1 hour |
  | `securing-data` | Securing Application Data: payload encryption and a Codec Server | about 1 hour 50 minutes |
  | `cloud-intro` | Introduction to Temporal Cloud (needs your own Temporal Cloud account) | about 1.5 hours |

  Each first lesson has a short catch-up if you learned 102's material elsewhere.

## Troubleshooting

**`command not found` after installing something.** Close the terminal and open a new one.

**The check says Node.js is too old.** Install the current LTS from
[nodejs.org](https://nodejs.org). If you use a version manager such as nvm, switch with
`nvm use --lts`.

**Port 7233 is already in use** when a lesson starts the Temporal dev server. Another dev server
is probably running already, perhaps from an earlier lesson. You can use it, or stop it (press
Ctrl+C in its terminal) and start it again.

**The check warns that port 4545 is in use.** Another program has the courier service's port.
Stop that program, or use another port: set `COURIER_PORT=<port>` where you run the courier
service and `COURIER_URL=http://localhost:<port>` where you run the Worker. Tell your tutor which
port you chose.

**The tutor doesn't seem to know the course.** Make sure you opened the AI tool inside a course
folder (such as `101` or `102`), not the top folder. Then say "start lesson 1.1" again.

**Something in a lesson doesn't match what you see.** Tell the tutor exactly what you see; it is
told to check the files and history rather than assume. Versions matter: the apps pin their
Temporal SDK version, so stick with `npm install` and don't upgrade packages mid-course.

**Still stuck, or found a mistake in a lesson?** [Open an issue](https://github.com/williacj/learn-temporal-with-ai/issues) with the course folder,
the lesson and step, your AI tool, your operating system, and what you saw (paste the error text).
Leave out API keys, Temporal Cloud account details, and anything else private.

## Ports the courses use

| Port | What | Courses |
|---|---|---|
| 7233 | Temporal dev server | all (`cloud-intro` also connects to your Temporal Cloud Namespace) |
| 8233 | Temporal Web UI (http://localhost:8233) | all |
| 4545 | The course's pretend courier service | all |
| 4546 | A second helper service: the dispatch board (`interacting`), the payment service (`error-handling`), or the Codec Server (`securing-data`) | those three |

Only one course's services can use these ports at a time. Before starting another course, stop the
previous course's courier and helper (Ctrl+C in their terminals). Each course's lessons say how
to start the dev server it needs: `worker-versioning` (from lesson 1.1) and `interacting` (from
lesson 4.2) start it with extra settings. Each course's check (`npm run check --prefix app`)
tells you if a port is taken.
