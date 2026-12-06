# Lesson 2.1: API Keys, and the CLI on Cloud

**Covers (Introduction to Temporal Cloud):** How programs authenticate to Cloud (API keys, and
certificates as the alternative), how that differs from signing in to the UI; beyond the class
course: pointing the `temporal` CLI at a Cloud Namespace with environment variables, flags, and a
profile
**Time:** about 30 minutes
**Starts from:** `app/src/` as shipped (no code changes in this lesson). The local processes can
be running or not.
**Ends with:** a "Cloud terminal" whose `temporal` commands reach their Cloud Namespace; a `cloud`
profile in their CLI config file (optional).

Needs Cloud access for Steps 2 to 7. Without it, teach Step 1, say the rest waits until they have
a Namespace and a key, and offer lesson 2.3's Search Attributes part or Part 3 instead.

## Learning goals

By the end the learner can:
- Explain how an API key and an mTLS certificate each prove who a program is.
- Load an API key into a terminal without it landing in a file, the chat, or shell history.
- Point the CLI at Cloud three ways (environment variables, flags, a profile) and say which wins.
- Read the two most common connection errors and say what each means.

---

## Step 0: State check (instructor)

Read `PROGRESS.md` for the Namespace ID and endpoint. If they're missing (lesson 1.2's Cloud part
was skipped), ask for them now, as 1.2 Step 5a does. Follow `AGENTS.md` rules 17 and 18 for the
whole lesson: you never see the key, and the learner runs every Cloud command.

## Step 1: Proving who you are

SAY, in this turn only the API key (keep mTLS for the next turn): signing in to the Cloud UI
(with email or single sign-on) is for people in a browser. Programs, like their Worker, the
client, and the CLI, prove who they are another way, set per Namespace. With an **API key**, a
long secret string is sent with every request over an encrypted (TLS) connection. It belongs to a
user or a service account (a non-human identity, lesson 3.1), carries that identity's permissions,
and expires.

ASK: "A contractor's laptop is stolen. With API keys, what would you want to be able to do
quickly, and to what?"

STOP

(Delete that contractor's keys; every other identity's keys keep working.) Confirm in a line, then
in the same message, two sentences: the alternative is an **mTLS certificate**: the program
presents a client certificate signed by a certificate authority (CA) whose certificate the team
uploaded to the Namespace, common where a company already runs its own certificate
infrastructure (3.1 covers it; this course doesn't run it). A Namespace normally uses one or
the other, chosen when it's created; switching later is a request to Temporal's support.

ASK (same message): "Next you'll need a key. Do you already have one, or will you make one?"

STOP

## Step 2: Get a key

DO (learner, in the Cloud UI; the course doesn't watch this): if they don't have one, create an
API key for themselves, with an expiry that covers the course (a few days is plenty), or use one
they were given. The key is shown only once; keep it in a password manager.

NO BROWSER: ask whoever administers the account for a key of their own (or one for a service
account), handed over through a password manager, never chat or email.

SAY, firmly: the key is a password. Never paste it into this chat (if they do, rule 17), into a
file in this repository, or into a command line. EXPECT: a brand-new key may be refused for about
a minute (the docs say a new key usually works within a minute, and don't name the error);
waiting and retrying is the fix.

ASK: "Tell me when you have it, without pasting it."

STOP

## Step 3: A Cloud terminal

SAY: Open a new terminal window or tab and call it the **Cloud terminal**. They'll set three
variables there; every `temporal` and `npm` command in it then goes to Cloud. The other terminals
stay local.

DO (learner), in the Cloud terminal, in this course folder, with their own values:

```bash
export TEMPORAL_ADDRESS=<namespace>.<account-id>.tmprl.cloud:7233
export TEMPORAL_NAMESPACE=<namespace>.<account-id>
```

Then the key, on its own line, so it's typed at a hidden prompt and never appears on screen or in
shell history. In zsh (the macOS default):

```bash
read -s "TEMPORAL_API_KEY?API key: " && export TEMPORAL_API_KEY
```

In bash: `read -rsp "API key: " TEMPORAL_API_KEY && export TEMPORAL_API_KEY`. They paste the key
and press Enter; nothing shows while they paste. That's on purpose.

Then: `npm run check --prefix app`

ASK: "What does the check say about this terminal?"

STOP

Expected: `OK This terminal points at <their endpoint>, not the local dev server` (it only tested a
network connection, as its note says) and `INFO Temporal settings in this terminal` with
`TEMPORAL_API_KEY is set (value not shown)`. A `WARN` about no port or no account ID means a typo
in the exports: help them fix it.

## Step 4: The CLI on Cloud

ASK: "Predict: what will `temporal workflow list --limit 5` show in the Cloud terminal, and what
will the same command show in one of your local terminals?"

STOP

DO (learner): run it in both.

The Cloud terminal lists up to five Workflows from their Cloud Namespace: perhaps none, perhaps
other people's if the Namespace is shared. The local terminal lists dev server bookings
(`delivery-order-1101`...).

If they predicted the Cloud list would be empty and it shows other people's Workflows, quote
their word "empty" when you explain the shared Namespace; don't correct a remark that was right.

SAY: Same command, two Services. The CLI picks its target from the terminal's environment. With a
key set, it also turns TLS on by itself.

## Step 5: Two broken settings, on purpose

One at a time, predicting each first (rule 3). Both are in the Cloud terminal and change nothing.
Each case runs as: ASK the prediction (no command in that message), STOP, give the command, ASK
what it printed, STOP, then SAY.

5a. ASK: "What happens if you list Workflows with only your Namespace's short name, without the
account ID?"

STOP

DO (learner), with their short name:

```bash
temporal workflow list --namespace <namespace>
```

ASK: "What did it print?"

STOP

(It fails fast: `Error: failed listing workflows: Request unauthorized.`) SAY: Cloud doesn't say
"no such Namespace", only that this key may not use it. Full ID, always. Then, in the same message,
go straight into 5b's prediction ASK (don't invent a separate check here).

5b. ASK: "Now the address and Namespace are right but there's no key. Predict the error."

STOP

EXPECT: a long block: `the server requires TLS but the CLI is connecting without it`, `TLS: false`,
a "Connection checks" list (DNS resolved, TCP connection established, server expects TLS), and a
last line suggesting `--tls`. Warn them as you give the command, before they run it.

DO (learner):

```bash
env -u TEMPORAL_API_KEY temporal workflow list
```

(`env -u` runs one command with that variable removed; the terminal keeps it.)

ASK: "What does the last line suggest, and what does the 'Connection checks' list say?"

STOP

SAY: Read it bottom-up: the network is fine; the CLI spoke plain text to a server that only
speaks TLS. The `--tls` hint is misleading here: on Cloud the real fix is the key, which turns TLS
on *and* says who they are. An empty key (`TEMPORAL_API_KEY=`) behaves exactly like no key.

ASK: "Which of the two errors would you expect if a teammate's Worker had the right key but a
typo in the Namespace?"

STOP

(The first: `Request unauthorized`.)

## Step 6: Read the Namespace from the CLI

DO (learner), in the Cloud terminal:

```bash
temporal operator namespace describe --namespace "$TEMPORAL_NAMESPACE"
```

It prints `NamespaceInfo.State Registered`, the retention as `Config.WorkflowExecutionRetentionTtl`
(for example `720h0m0s`, which is 30 days; theirs may differ), and other fields they can ignore.

ASK: "What retention does it show, in days?"

STOP

Record it in `PROGRESS.md` (or confirm what 1.2 recorded). This is the period during which a used
Workflow ID can't be booked again (rule 16).

SAY: The same settings also work as flags, which beat environment variables:
`temporal workflow list --address <endpoint> --namespace <namespace-id> --api-key "$TEMPORAL_API_KEY"`.
Never type the key itself after `--api-key`: it would land in shell history.

ASK: "If this terminal has `TEMPORAL_NAMESPACE` set and you also pass `--namespace` with another
value, which one does the command use?"

STOP

(The flag.)

## Step 7: A saved profile

SAY: Exporting variables in every new terminal gets old. The CLI can save settings in a named
**profile** in its config file. The key stays out of it: the file is plain text, and
`temporal config get` prints whatever is stored.

DO (learner): in a *fresh* terminal (no Cloud variables), with their values:

```bash
temporal config set --profile cloud --prop address --value <namespace>.<account-id>.tmprl.cloud:7233
temporal config set --profile cloud --prop namespace --value <namespace>.<account-id>
temporal config get --profile cloud
```

`config set` prints nothing; `config get` shows a two-row table of `address` and `namespace`.
EXPECT: `temporal config --help` labels these commands EXPERIMENTAL; they work.

ASK: "Predict: in this fresh terminal, will `TEMPORAL_PROFILE=cloud temporal workflow list --limit 5`
reach Cloud?"

STOP

DO (learner): run it. It fails with the same TLS block as 5b: the profile has no key. Then load the
key here with the `read -s` line from Step 3, and run it again: it lists their Cloud Workflows.

SAY: When several are given, each setting is taken from the first of: flag, environment
variable, profile. They're mixed field by field, so a leftover `TEMPORAL_ADDRESS` can quietly
override the profile's address. And never put Cloud settings in the profile named `default`: then
*every* `temporal` command in every terminal goes to Cloud (the setup check warns about it).

ASK: "The app (`npm run client`, `npm run worker`) doesn't read profiles at all, only the three
variables. Which way would you set up a terminal to run the Cloud Worker in, then?"

STOP

(The three variables, as in the Cloud terminal. A profile helps only the CLI. The SDK can read
profiles through a separate package, `@temporalio/envconfig`, which this app doesn't use.) Give the
takeaway, ending with the rule 15 line: the key comes from the environment, the rest from wherever
is handy, and the terminal decides the target.

STOP

## Wrap-up

They can close the fresh terminal from Step 7; keep the Cloud terminal open for lesson 2.2 (a new
terminal needs the three variables again). Update `PROGRESS.md` (check off 2.1 with today's date).
Don't mention this in the wrap-up message.

SAY (under 80 words): an API key proves who they are and turns TLS on; the terminal's variables,
flags, or a profile pick the Namespace. Next, lesson 2.2: Parcel Pigeon's own client and Worker
on Cloud, and a booking that runs there. Tell them to say "start lesson 2.2".

STOP
