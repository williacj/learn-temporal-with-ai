# Parcel Pigeon (fictional), a few months later

Parcel Pigeon is a made-up same-day courier startup that serves three zones of a made-up city:
**harbor**, **midtown**, and **uplands**. It exists so every exercise in this course is part of
one small, believable app.

## Where things stand

In Temporal 101 and 102 the team built `bookDelivery`, a Workflow that prices a delivery with the
courier service, writes a receipt, waits a while, and sends a "how did we do?" follow-up. Each
booking is named after its order number and can never be made twice. It has tests, readable logs,
and a production build.

All of that runs on a Temporal Service the team operates themselves. That has become a chore:
someone has to upgrade it, look after its database, and answer the pager when it misbehaves. The
engineering lead has a Temporal Cloud account for a trial, with one Namespace the team shares,
and the requests are in:

- **The engineering lead:** "Move bookings to Cloud without touching the booking code. Local
  development keeps using the dev server."
- **Security:** "What does Temporal Cloud actually see and keep? Where does our code run? How do
  our programs prove who they are, and how do we keep keys out of the repository?"
- **Support:** "When a customer calls, we need to find their booking on Cloud as quickly as we
  can on the dev server."
- **Operations and finance:** "Who gets access, what do we watch, and what makes the bill go up?"

**House rule for the trial:** the Namespace is shared, so every test booking's Workflow ID starts
with `course-test-` plus your initials, for example `course-test-ada-delivery-order-2201`, and
goes on a Task Queue with the same prefix (`course-test-ada-parcel-pigeon`). Anyone can then tell
whose bookings are whose, each person can clean up only their own, and each person's Worker runs
only their own bookings.

## What you do in this course

| Lesson | What changes |
|---|---|
| 1.2 | A second Namespace on the dev server, for staging; finding your Cloud Namespace's address |
| 2.1 | The `temporal` CLI talking to Cloud with an API key (no code) |
| 2.2 | A personal prefix (Workflow IDs and Task Queue), a connection check (`npm run ping`), bookings running on Cloud |
| 2.3 | Finding bookings on Cloud, and cleaning up |
| 3.1, 3.2 | A tour of what the account's administrators look after (no changes) |

## The courier pricing service

`app/courier-service/server.mjs` stands in for another team's API. It runs on port 4545, on your
machine. It stays there when bookings move to Cloud: the Worker calls it, and the Worker runs on
your machine too.

```
GET http://localhost:4545/quote?zone=harbor
-> {"zone":"harbor","price":"$8.00","eta":"30 minutes"}
```

| Zone | Price | ETA |
|---|---|---|
| harbor | $8.00 | 30 minutes |
| midtown | $11.50 | 45 minutes |
| uplands | $16.25 | 70 minutes |

An unknown zone returns HTTP 400. The service has no Temporal code in it at all.
