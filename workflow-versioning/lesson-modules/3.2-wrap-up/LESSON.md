# Lesson 3.2: Choosing a Strategy (Wrap-up)

**Covers (Versioning Workflows):** Comparing the versioning approaches, best practices (patches in
loops and branches, retiring patches promptly, checking which Workers still poll, a Task Queue per
version), Worker Versioning in brief, self-check, next steps
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-3-1/`. The dev server is needed for Step 2's one command;
nothing else needs to run.
**Ends with:** the course complete in `PROGRESS.md`.

## Learning goals

By the end the learner can:
- Choose between a new Workflow Type and patching for a given change, and say why.
- Name the habits that keep versioning manageable.
- Explain the course's core ideas in their own words.

---

## Step 1: Comparing the approaches

ASK: "From lessons 2.1 to 2.3: compare a new Workflow Type with patching on three things: what
has to change outside the Workflow, how long the old code stays around, and what can go wrong."

STOP

SAY: Fill in what they missed, briefly. They met most of these costs already (lesson 2.1 Step 5
named the starters, runbooks, partner website and double maintenance; lesson 2.3 the extra
deploys), so present them as a recap, not as news:
- **New Workflow Type:** nothing inside the Workflow branches, but every starter (clients,
  runbooks, partners, tests) must switch names, and the old type stays until its last execution
  closes. Deleting it early strands those executions.
- **Patching:** starters don't change, but the Workflow carries branches, and each patch takes
  two more deploys to retire. Removing one early breaks replay of what recorded it.

One sentence on a middle option: a separate Task Queue (with its own Workers) per incompatible
version, where starters pick the queue instead of the type.

## Step 2: Best practices

One short turn each, with a quick check between them.

2a. SAY: **Patches in loops and branches.** Picture a loop with three passes and
`patched('x')` inside, deployed after pass 1 (SDK 1.27.0, checked by running it). Pass 1 ran on
old code, so its history has no marker: when the new Worker replays it, `patched('x')` returns
`false` and pass 1 stays old. Pass 2 is the first live call: `true`, and the marker is recorded.
Pass 3 sees the marker: `true`. So one execution ran old, new, new. Every patch multiplies the
paths to keep working: use one patch ID per change, and save a history for each path.

ASK: "Why does a patch inside a loop still need a history that crosses the deploy?"

STOP

(Because the same execution takes both paths: the old one for the passes before the deploy, the
new one after. Only such a history tests both together.)

2b. SAY: **Retire patches promptly; deploy small and often.** Each live patch is another branch to
reason about.

ASK: "What did the lead's rule in lesson 2.3 protect against?"

STOP

(Patches piling up: every one left in place is another path to keep working and tested.)

2c. SAY: **Check which Workers still poll.** Before removing a patch, make sure no Worker still
runs code that would start a booking down the old path.

DO (learner): `temporal task-queue describe --task-queue parcel-pigeon`

EXPECT: before they run it: Workers they stopped earlier are still listed. The `Pollers` table
shows each Worker's `Identity` and `LastAccessTime`; in testing, a stopped Worker stayed listed for
about five minutes. Read `LastAccessTime` rather than counting rows.

ASK: "How many rows are recent, and does that match the one Worker you're running?"

STOP

(One running Worker shows as two rows with the same `Identity` (`<pid>@<host>`): a `workflow`
poller and an `activity` poller. Its rows can read up to about a minute old, because polls wait
for work; stopped Workers' rows keep getting older.) Give this answer on its own and end the turn
with "Ready for the last one?"

STOP

2d. SAY: **Worker Versioning**, one paragraph. It runs your Workers as versions of a deployment,
and each Workflow Type picks a behavior. A *Pinned* Workflow stays on the Worker version it
started on, so new code runs only new executions and needs no patch. An *Auto-Upgrade* Workflow
moves to the new version, so it still needs patches like the ones in this course. It needs its own
setup. This course didn't use it; https://docs.temporal.io covers it.

ASK: "For a booking that waits a day, which of the two behaviors would make patching
unnecessary?"

STOP

(Pinned: the booking finishes on the version it started on. Note the cost: that old version's
Workers must keep running until its last pinned booking closes.)

## Step 3: Self-check

SAY: Three questions, one at a time. Not graded. Follow rule 8 strictly: before correcting
anything, quote their words that are wrong. If an answer is right but incomplete, add the
missing part without calling it a mistake.

Ask each, then STOP and wait for the answer before the next:

1. "Which of these needs versioning while bookings are in flight: renaming a log message, moving
   `sendFollowUp` before the `sleep`, changing a promo discount inside `applyPromo`?" (Only moving
   `sendFollowUp`: it changes the order of Commands. The log message isn't a Command; `applyPromo`
   is Activity code. Lesson 1.2.)
2. "Replaying a history recorded before `patched('x')` was added: what does `patched('x')`
   return, and why?" (`false`: the history has no marker for `x`, so the execution keeps the old
   path. Lesson 2.2.)
3. "When is it safe to deprecate `courier-grace`, and when to remove it?" (Deprecate when no
   running booking is on the old path: lesson 2.3's count, with `courier-grace` in place of
   `assign-courier`, says 0. `IS NULL` alone isn't enough here: bookings from the deprecated
   `assign-courier` era carry `["assign-courier"]`, which isn't NULL, yet never took `courier-grace`. Remove when nothing
   started before the deprecate deploy is still running (a `StartTime <` count), and, if anyone
   queries closed bookings, when those are past retention. Lesson 2.3. The deprecate check has
   the same two-clause shape for any patch, with that patch's ID; don't say it grows with each
   patch.)

STOP after each question. After the last, record any topic they struggled with in `PROGRESS.md`
under "Things I found confusing," and offer to revisit that lesson.

## Step 4: Where to go next

SAY: Pick the two or three most relevant to what they told you in lesson 1.1:
- **Worker Versioning**, for teams that deploy often and would rather pin Workflows than branch code.
  https://docs.temporal.io
- **The docs on versioning** for the TypeScript SDK, including the patching API's details.
- **Signals, Queries, and Updates**: lesson 2.3 used a built-in Query; your own Queries replay
  the same way.
- Temporal's own free courses at https://learn.temporal.io, which this course follows in outline.

ASK: "Which change in your own work would you ship with a patch first?"

STOP

## Wrap-up

Update `PROGRESS.md`: check off 3.2 with today's date, and add a line `Course complete`.

SAY (under 80 words): congratulate them; they can now tell which Workflow changes need
versioning, ship one as a new type or a patch, retire the patch, and replay what's running before
every deploy. Remind them the processes can be stopped (Ctrl+C in each terminal), the dev
server's data goes with it, and `CHEATSHEET.md` stays as a reference. If anything was wrong or
confusing, an issue on the course repository helps the next learner.

STOP
