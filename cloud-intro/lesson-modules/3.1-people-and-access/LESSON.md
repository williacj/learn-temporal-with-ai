# Lesson 3.1: The Account: People and Access

**Covers (Introduction to Temporal Cloud):** Navigating the Cloud UI, getting help, creating and
managing Namespaces, account roles, adding, editing, and removing users; beyond the class course:
service accounts, API key and certificate lifecycles
**Time:** about 25 minutes
**Starts from:** `checkpoints/after-2-2/`. No processes needed; no Cloud access needed.
**Ends with:** nothing changed anywhere. This lesson is a guided tour from the docs.

## Note to the instructor

Everything here changes a Cloud account, so the course teaches it from the docs and never has the
learner do it. Don't ask them to create, invite, edit, or delete anything. If they have access,
they may *look* at their own Cloud UI and tell you what they see; screens and role names change,
so believe their UI over this script, and point to the docs page named in each step. One idea and
one scenario question per step.

Each SAY here is reference material. Give at most four or five lines of it per message, and leave
the rest for follow-ups or `CHEATSHEET.md` (its "The account, from the docs" section has the full
lists and links). Most steps open with the scenario question first, so the learner reasons before
you give the facts.

Facts below come from docs.temporal.io as of December 2026. The class course this one follows
predates API keys and today's roles; this script teaches the current docs.

## Learning goals

By the end the learner can:
- Find their way around the Cloud UI by purpose, and say where to get help.
- Match people and programs to account roles and Namespace permissions.
- Say what creating a Namespace commits them to, and what deleting one means.
- Plan an API key rotation and a CA certificate rotation without downtime.

---

## Step 1: A map, and where to get help

SAY (two lines, one per level; labels vary, describe by purpose): the Cloud UI has an **account
level** (Namespaces, people and service accounts, API keys, usage and billing, settings, support)
and a **Namespace level** (an overview with its ID and settings, the Workflows list with its
search box, Schedules, batch jobs, Workers).

ASK: "If you have the UI open: what areas do you see? Otherwise: at which level would you look to
find out who has access to a Namespace?"

STOP

NO BROWSER: the two lines above and https://docs.temporal.io/cloud.

(Confirm in a line. Details only if they ask: the account level may also show Projects, a
grouping of Namespaces; audit logs sit under settings.) Then, in the same message, one line on
help: support tickets, the community forum and Slack, and the status page, all linked from
https://docs.temporal.io/cloud/support and in `CHEATSHEET.md`. What support includes depends on
the plan; don't describe plans (rule 20).

ASK (same message): "Bookings stopped starting and you suspect Cloud itself. Which of those would
you check first?"

STOP

(The status page.)

## Step 2: Roles

ASK first, before any role names: "Who at Parcel Pigeon should be able to terminate a stuck
production booking, and who should see the bill?"

STOP

SAY (at most six lines): access has two layers (https://docs.temporal.io/cloud/users). Each
identity has one **account role**: Account Owner, Global Admin, Developer, Read-Only, or Finance
Admin. On top of that, **Namespace permissions** per Namespace: Namespace Admin, Write (start,
change, terminate Workflows), or Read. Don't say yet which role or permission terminating or
billing needs; that is the next question. Give the one-line meaning of a role only when it comes up (the
full list is in `CHEATSHEET.md`).

ASK: "Which role and permissions would you give Parcel Pigeon's support agent (looks bookings up,
sometimes terminates a stuck one), a contractor building the Worker, and the finance lead?"

STOP

(A reasonable answer: support, Read-Only account role with Write on production; the contractor,
Developer with Write on dev and staging only; finance, Finance Admin. Accept reasoned variations;
correct only a real mistake, quoting it. Role meanings if needed: Account Owner, everything
including billing; Global Admin, users, usage, and every Namespace but not billing; Developer, can
create Namespaces and administers the ones they create; Read-Only, reads and can be given
Namespace permissions; Finance Admin, Read-Only plus billing.)

## Step 3: Users

SAY (three lines): Account Owners and Global Admins invite people from the account's settings in
the UI, or with Cloud's command-line tools (`temporal cloud user invite` in the CLI's Cloud
extension, or `tcld`) or the Cloud Ops API. An invite sets the account role and Namespace
permissions; both can be edited later, and an Account Owner or Global Admin can remove a user.

ASK: "The contractor's engagement ends on Friday. What do you do, and what about the API keys
they created?"

STOP

(Remove the user, or at least take away their Namespace permissions. Keys belong to an identity:
check which ones they owned, make sure nothing in production uses one, then delete those keys as
an explicit step. If they ask whether a removed user's keys keep working: the docs page doesn't
say. Tell them so plainly, and that this is exactly why you delete the keys on purpose rather
than relying on either answer.)

## Step 4: Service accounts

ASK first: "Parcel Pigeon's production Worker needs a key. Should it be the lead developer's
personal key, or something else? Why?"

STOP

SAY (four lines): a **service account** is an identity for a program, not a person: no human
sign-in, and it authenticates with API keys (https://docs.temporal.io/cloud/service-accounts).
Account Owners and Global Admins manage them. A **Namespace-scoped** one is limited to one
Namespace with a single permission there, and a Namespace Admin can create those for their own
Namespace. Deleting a service account deletes its keys. Connect it to their answer, quoting it.

ASK: "So what would you set up for the production Worker, and with which permission?"

STOP

(A Namespace-scoped service account with Write on production only: it doesn't leave with a person,
and it can't touch other Namespaces.)

## Step 5: A Namespace's life

SAY (three one-line bullets; https://docs.temporal.io/cloud/namespaces): creating a Namespace
(Developers, Global Admins, Account Owners) means choices, some hard to undo:
- **Fixed**: the name (part of the Namespace ID).
- **Chosen at creation**: the cloud provider and region, and the authentication method, API keys
  or certificates.
- **Editable later**: retention (1 to 90 days), a Codec Server endpoint, an mTLS Namespace's CA
  certificates.

ASK: "Security wants production moved from API keys to certificates. What's involved?"

STOP

(It isn't a setting they can flip: changing the method is a request to Temporal's support. An
API-key Namespace can't run both methods side by side, so the move is a single cutover: API-key
clients stop working the moment it happens, and certificate clients must be ready first. Don't
say support can "allow both" for it. So plan it ahead, or create a new Namespace with
certificates and move Workers over. Only if they ask: an
account starts with a limit of 10 Namespaces, which rises with use or by asking support; deleting
a Namespace is permanent, Workflows and histories included, and deletion protection can be
switched on to prevent accidents.)

## Step 6: Keys over time

SAY (four lines; https://docs.temporal.io/cloud/api-keys): keys expire, so plan their
replacement. An API key lasts up to 2 years. A user can have 10 active keys and a service account
20, so a new key can exist alongside the old one. Changes usually take effect within a minute.
Don't describe the rotation order here: the next question asks for it.

ASK: "The production Worker's key expires next Thursday. Put these in order: delete the old key,
restart Workers with the new key, create a new key, check the new key works."

STOP

(Create, check, switch, delete.) Confirm or correct, then in the same message, one line: the SDK
can even swap a key without a restart, `await connection.setApiKey(newKey)` on the Worker's
`NativeConnection` (on a client's `Connection`, the same call without `await`); type-checked only,
not run in this course.

ASK (same message): "Why does it matter that old and new keys can both be active for a while?"

STOP

(So every Worker and client can move over before the old key stops working: no downtime.)

## Step 7: Certificates over time

SAY (three lines; https://docs.temporal.io/cloud/certificates): on an mTLS Namespace, the team
issues its own client certificates and uploads its CA certificate to the Namespace. The Worker
would connect like this (shown only; not run):

```typescript
const connection = await NativeConnection.connect({
  address: '<namespace>.<account-id>.tmprl.cloud:7233',
  tls: { clientCertPair: { crt: await readFile('certs/client.pem'), key: await readFile('certs/client.key') } },
});
```

ASK: "The CA certificate is about to expire. Using what you just did for keys, how would you
replace it without downtime?"

STOP

(Add the new CA alongside the old, move Workers to certificates from the new one, then remove the
old CA.) Give the takeaway, ending with the rule 15 line: give people and programs only the access
they need, and plan every key and certificate's replacement before it expires.

STOP

## Wrap-up

Update `PROGRESS.md` (check off 3.1 with today's date). Don't mention this in the wrap-up message.

SAY (under 80 words, one sentence on what they learned, not a list): who can do what on the
account, and how keys and certificates get replaced without downtime. Then: last lesson next,
3.2, on watching a Namespace, audit logs, and what one booking costs in Actions; tell them to say
"start lesson 3.2".

STOP
