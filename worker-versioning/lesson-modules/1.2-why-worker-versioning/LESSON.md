# Lesson 1.2: Why Worker Versioning?

**Covers (Worker Versioning):** The deployment problem for long-running Workflows, the ways teams
cope without Worker Versioning, rolling, blue-green and rainbow deployments, Worker Deployments,
Versions, Build IDs, the Current Version, and the PINNED and AUTO_UPGRADE behaviors
**Time:** about 10 minutes
**Starts from:** `app/src/` as shipped; dev server, courier service, and unversioned Worker
running. **Ends at:** the same code (this lesson changes nothing).

## Learning goals

By the end the learner can:
- Explain why an ordinary deploy can break Workflows that are in flight.
- Name the alternatives (patching, a new Workflow Type or Task Queue, waiting for old work to
  finish) and what each costs.
- Tell rolling, blue-green and rainbow deployments apart, and say which one Worker Versioning
  supports.
- Use the four terms Worker Deployment, Worker Deployment Version, Build ID and Current Version.
- Say what PINNED and AUTO_UPGRADE mean for a running Workflow.

---

## Step 0: State check (instructor)

Compare `app/src/` with the shipped start state (no `DEPLOYMENT_NAME` in `shared.ts`). Check that
`temporal workflow list` works. Report this in one line in your first message. This lesson is
mostly conversation; there is one read-only command, in Step 5.

## Step 1: The request

SAY: Read Support's request from `company-context/PARCEL_PIGEON.md`: text every customer a
tracking link the moment they book. In code, that's a new Activity call in `bookDelivery`, right
after the quote and before `writeReceipt`. Remind them that in real life the wait before the
follow-up is a day, so there are always bookings in the middle of it.

ASK: "Picture the usual deploy: stop the Worker, start one with the new code. What happens to a
booking that was already in its wait when the new Worker picks it up?"

STOP

(It breaks. When the Timer fires, the new Worker replays the booking from the start; its code asks
for a tracking-link Activity where the history recorded `writeReceipt`, a non-determinism error,
and the booking is stuck Running. Only if `PROGRESS.md` says they took 102 here: it's the same
failure as 102's lesson 3.3, "A bad deploy".)

## Step 2: Why every Worker gets every task

SAY: The root of the problem: every Worker polling `parcel-pigeon` competes for every task on it,
and the Temporal Service has no idea which code each Worker runs. A Worker with new code can pick
up an old booking at any moment. Ways teams cope without Worker Versioning, one sentence each:
- **Patching:** the code keeps old and new steps behind a check, and old bookings take the old
  path.
- **A new Workflow Type or Task Queue per version:** every caller has to learn the new name.
- **Wait for old work to finish:** impossible when every booking waits a day.

ASK: "For Parcel Pigeon, which of those three hurts most, and why?"

STOP

(Any reasoned answer is fine. Waiting is out with a one-day wait. Then confirm their reasoning in
a sentence.)

## Step 3: Three ways to deploy

SAY: How the new Workers replace the old ones, one line each:
- **Rolling:** a few Workers at a time; old and new mix, and either can pick up any booking.
- **Blue-green:** all traffic switches to the new set at once, in-flight work included.
- **Rainbow:** each version runs until its own work is done; new work goes to the newest.

ASK: "Which of the three lets a booking that started on the old code finish on the old code?"

STOP

(Rainbow. Worker Versioning is the Temporal Service's support for it: it knows which version each
Worker runs, and routes each Workflow accordingly.)

## Step 4: Four words

SAY: The vocabulary for the rest of the course; only these four for now. Show the diagram:

```
Worker Deployment  pigeon-booking          (all versions of the booking Worker)
  Version  pigeon-booking:v1    Build ID v1    <- Current Version: new bookings go here
  Version  pigeon-booking:v2    Build ID v2
```

- A **Worker Deployment** is a name for one service's Workers across all its builds:
  `pigeon-booking` here. (It is deliberately not the Task Queue's name.)
- A **Build ID** names one build of the code. This course uses `v1` to `v4`; real pipelines
  usually use a commit hash or a CI build number.
- A **Worker Deployment Version** is a deployment name plus a Build ID, such as
  `pigeon-booking:v1`. Every Worker that runs that build reports that version.
- The **Current Version** is where the Temporal Service sends new Workflows.

ASK: "In your own words: what's the difference between a Worker Deployment and a Worker
Deployment Version?"

STOP

## Step 5: See for yourself

ASK: "There's a command that lists Worker Deployments: `temporal worker deployment list`. Before
you run it: what will it show right now?"

STOP

DO (learner; read-only):

```bash
temporal worker deployment list
```

It prints only a header row: nothing is versioned yet, because the running Worker never said it
belongs to a deployment. Lesson 2.1 changes that. Compare with their prediction in one
sentence, then go on to Step 6 in the same message.

## Step 6: Two behaviors

SAY: The last idea: when a new version becomes Current, what happens to Workflows already running
on the old one? Each Workflow has a **versioning behavior**:
- **PINNED:** the Workflow stays on the version it started on, from start to finish (unless
  someone deliberately moves it). Its code never changes under it, so no patching is needed.
- **AUTO_UPGRADE:** at its next Workflow Task, the Workflow moves to whatever version is Current.
  It gets fixes right away, but every change must be safe to replay its existing history, so it
  needs patching (Step 2) whenever the steps change.

ASK: "Parcel Pigeon's bookings wait a day, and Support's change adds a step. Which behavior would
you choose for `bookDelivery`?"

STOP

(PINNED: a day is short enough to let old versions finish, and no patching is needed. AUTO_UPGRADE
suits Workflows that run for weeks or months, where keeping old versions alive that long would
cost more. They'll see both in lesson 2.2.)

## Wrap-up

Update `PROGRESS.md` (check off 1.2 with today's date).

SAY (under 80 words): Worker Versioning lets the Temporal Service route each Workflow to Workers
running the right build, so old bookings can finish on old code. Next, lesson 2.1: they make the
Worker versioned and set its first Current Version. Leave everything running. Tell them to say
"start lesson 2.1".

STOP
