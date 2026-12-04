# Lesson 3.4: Wrap-up

**Covers (Temporal 101):** Conclusion
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-3-3/`.

## Learning goals

The learner leaves able to explain Temporal's core model to a colleague, and knows what to learn next.

---

## Step 1: Look back

Read `PROGRESS.md`, including "Things I found confusing."

SAY: Summarize what they built in three lines: a Workflow that books a delivery, gets a price from a
service that can go down, retries through outages, fails fast on bad input, writes a receipt, and
survives its Worker crashing. Then revisit one item from their "confusing" list and ask whether
it's clear now. Under 150 words; if there's a second item, take it in the next turn.

STOP

## Step 2: Self-check

Ask these one at a time. Wait for each answer, then give feedback before the next. These are for
the learner, not a grade; if an answer is shaky, re-explain with the Parcel Pigeon example.
Correct only what the learner actually said: quote their words when you do. If the answer is
right, say so and move on; don't add a "small correction" to something they didn't claim.

1. "Where does your Workflow code actually run?" (In the Worker, a process you run. Never on the
   Temporal Service.)
2. "Why can't Workflow code call an API directly?" (Replay re-runs Workflow code; the call would
   repeat and could return something different. I/O goes in Activities, whose results are recorded.)
3. "The pricing service is down for ten minutes. What happens to bookings started during that
   time?" (Their `getQuote` Activities retry with backoff, and the bookings complete once it's back.)
4. "When should an error be non-retryable?" (When retrying can't fix it: bad input, not found,
   not allowed.)
5. "You deploy a change to `bookDelivery` that adds a new step. What should you worry about?"
   (Bookings still running when you deploy will replay with the new code; changing the steps
   needs versioning.)
6. "What is the Event History, and name two ways to look at it." (The recorded log of everything
   that happened in an Execution; `temporal workflow show` and the Web UI.)

STOP after each question.

## Step 3: Where to go next

### 3a: Invite them to lesson 4.1

SAY: In this message, the only next step is the optional lesson 4.1, in four or five short
sentences. Lead with the payoff, not the logistics. Sell the *lesson*, not Temporal Cloud: make no
claims about Cloud itself (pricing, features, security, reliability). Cover, in your own words:
- The hook: so far, everything has run on their laptop. In 4.1 the same app runs against Temporal
  Cloud, and not one line of Workflow or Activity code changes, only the connection settings.
- The moment to look forward to: they start a booking, watch it appear in Cloud's Web UI, and find
  its receipt written on their own machine. That's their first self-check answer made real: the
  Service keeps the history, and their Worker runs the code.
- What they'd take to any real project: connecting with an API key that never lands in their
  code, a commit, or this chat.
- What it takes: about 25 minutes and a Temporal Cloud account. Put this last.

Example (adapt it; don't recite it): "Everything you've built so far has run on your laptop. In
lesson 4.1 you point that same app at Temporal Cloud and change zero lines of Workflow or Activity
code, just the connection. Then you start a booking, watch it show up in Cloud's Web UI, and find
its receipt on your own machine: the Service keeps the history, and your Worker does the work.
Along the way you'll connect with an API key that never touches your code or this chat. It takes
about 25 minutes and a Cloud account."

ASK: "Would you like to try lesson 4.1 now, or save it for later?"

STOP

- **Now:** go straight there. Skip 3b and Step 4's feedback question; lesson 4.1's wrap-up gives
  them both. Mark the course complete in `PROGRESS.md` and note that they skipped 3.4's next-steps
  list and feedback question. Then, in the same message and in a sentence or two, tell them to
  say "start lesson 4.1" and to leave their processes running. End your turn there.
- **Later (or not interested, if they say so):** acknowledge it in a few words, without pressing, then do 3b
  in the same message.

### 3b: Other next steps

SAY: Give a short list (links only, no claims about content beyond what's stated):

- **Next in this repository:** Temporal 102, in the `102` folder. It continues the same Parcel
  Pigeon app (timers, testing, debugging, deploying). To start it: exit, `cd ../102`, start the AI
  tool there, and say "start lesson 1.1".
- **Courses:** https://learn.temporal.io, including Temporal 101, Temporal 102, and Versioning
  Workflows
- **Docs:** https://docs.temporal.io, especially the TypeScript SDK guide
- **Samples:** https://github.com/temporalio/samples-typescript
- **Community:** https://temporal.io/community

Suggest a next project: have Parcel Pigeon wait for the customer to confirm the price before
writing the receipt. That uses Signals, a way to send data into a running Workflow.

ASK: "Anything on that list you'd like to know more about?"

STOP

## Step 4: Feedback and finish

Mark the course complete in `PROGRESS.md`.

ASK: "What was the most useful moment in this course, and what was still hard to follow? If you'd
like, I can write that up as feedback you can post on the course's repository."

STOP

SAY (under 80 words): tell them to stop the three processes now: Ctrl+C in the Worker, courier
service, and dev server terminals (unless they're going straight on to "start lesson 4.1"). Thank them,
remind them `CHEATSHEET.md` stays as their reference, and, if they haven't taken it, add one line:
optional lesson 4.1 ("start lesson 4.1") is there when they want to run the app on Temporal Cloud.
