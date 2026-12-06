# Lesson 3.1: Choosing a Strategy (Wrap-up)

**Covers (Worker Versioning):** Choosing a versioning behavior per Workflow type, child Workflows
and Continue-As-New under versioning, tooling around Worker Versioning, review and self-check,
next steps
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-2-3/`. Processes can be running or not; nothing here needs
them. **Ends with:** the course complete in `PROGRESS.md`.

## Learning goals

By the end the learner can:
- Choose PINNED or AUTO_UPGRADE for a Workflow type from how long it runs and how it changes.
- Say what happens to a pinned Workflow's children and Continue-As-New runs.
- Explain, in their own words, the handful of ideas this course turned on.

---

## Step 0: State check (instructor)

Read `PROGRESS.md`, including the IDs of lesson 2.2's PINNED and AUTO_UPGRADE bookings (Step 3
asks about them). No processes are needed. Report this in one line in your first message.

## Step 1: Two more Workflows

SAY: Parcel Pigeon is growing, and two new Workflow types are on the way. For each, ask, then STOP
and wait for the answer before the next. Any reasoned answer can be right; confirm what's sound
in theirs before adding anything.

1. ASK: "A courier-contract Workflow runs for the whole length of a courier's contract, months,
   and the team changes it every few weeks. PINNED or AUTO_UPGRADE?"

STOP

(AUTO_UPGRADE, with every change made patch-safe, because keeping a Worker for each old version
alive for months is costly. A PINNED version of it would need a way to move to newer code from
time to time; Step 2 mentions one.)

2. ASK: "A price-lock Workflow holds a quoted price for two minutes, then expires. PINNED or
   AUTO_UPGRADE?"

STOP

(PINNED: old versions drain within minutes, and no change ever has to be replay-safe.)

## Step 2: Children and Continue-As-New

This turn runs long easily: confirm their Step 1 answer in a few words at most, and skip any
framing about how this was checked.

SAY (instructor note: checked against the docs, not run in this course): a child Workflow started by a pinned
Workflow, or the new run after a pinned Workflow continues as new, stays on the parent's version
only if its Task Queue belongs to that version's deployment; otherwise it starts on the Current
Version of its own Task Queue. One sentence more: SDK 1.27.0 has an experimental option for a
Continue-As-New run to move to a newer version; the docs cover it.

(Instructor note, only if asked: `workflowInfo().targetWorkerDeploymentVersionChanged` tells the
Workflow a new version exists, and `continueAsNew`'s `initialVersioningBehavior: 'AUTO_UPGRADE'`
option moves the next run.)

ASK: "Any questions on that, before the self-check?"

STOP

## Step 3: Self-check

SAY: Three questions, one at a time. It's not graded; it's to find anything worth revisiting.
Follow rule 8 strictly: before correcting anything, quote their words that are wrong. If an
answer is right but incomplete, add the missing part without calling it a mistake.

Ask each, then STOP and wait for the answer before the next:

1. "A versioned Worker is running, but no version is Current. What happens to a new booking?"
   (It goes to unversioned Workers on the Task Queue; with none, it waits until a version is
   made Current. Lesson 2.1.)
2. "In lesson 2.2, why did <PINNED booking> finish fine and <AUTO_UPGRADE booking> get stuck,
   when both started on v1 at the same moment?" Use the IDs recorded in `PROGRESS.md` (2202 and
   2203 unless rule 16 changed them); if none are recorded, say "the PINNED booking and the
   AUTO_UPGRADE booking" instead of numbers. (The PINNED one stayed on v1; the AUTO_UPGRADE
   override moved the other to v2, whose Workflow code didn't match its history. Lesson 2.2.)
3. "A ramped version is misbehaving. What two things do you do, in which order?" (Delete the ramp
   so no new Workflows go there; then move the Workflows already on it, with
   `temporal workflow update-options --query ...`, if their Workflow code is compatible with the
   target version. Lesson 2.3.) Confirm only; add nothing about non-determinism here.

STOP after each question. After the last answer, confirm or correct it, record any topic they
struggled with in `PROGRESS.md` under "Things I found confusing," offer to revisit that lesson,
and STOP. Step 4 starts in a new turn.

## Step 4: Where next

(Process cleanup is in the wrap-up only; don't mention it here.)

Pick the one or two most relevant next steps:
- The Worker Versioning pages on https://docs.temporal.io, for the full rules, and the Temporal
  Worker Controller, which automates this kind of rainbow rollout on Kubernetes.
- **Patching** (the alternative from lesson 1.2), which AUTO_UPGRADE Workflows need for changes
  that alter their steps.
- Temporal's own free courses at https://learn.temporal.io, which this course follows in outline.

Always add one sentence: guides built on Task Queue "compatible sets" of Build IDs describe an
older, deprecated form of Worker Versioning (the SDK's types mark its options so); skip them.

ASK: "Which of the two behaviors would you start with for the Workflows in your own work, and
why?"

STOP

## Wrap-up

Update `PROGRESS.md`: check off 3.1 with today's date, and add a line `Course complete`.

SAY (under 80 words): congratulate them; they can now run several versions of a Worker side by
side, roll out, ramp, roll back, and rescue bookings without breaking any in flight. The processes
can be stopped now (Ctrl+C in each); the dev server's data goes with them. `CHEATSHEET.md` stays
as a reference. If anything was wrong or confusing, an issue on the course repository helps the
next learner.

STOP
