# Parcel Pigeon (fictional), three months later

Parcel Pigeon is a made-up same-day courier startup that serves three zones of a made-up city:
**harbor**, **midtown**, and **uplands**. It exists so every exercise in this course is part of
one small, believable app.

## Where things stand

In Temporal 101 and 102 the team built `bookDelivery`, a Temporal Workflow that gets a price from
the courier pricing service, applies a promo code if there is one, writes a receipt, waits, and
then asks the customer how it went. Bookings are named by order number (`delivery-order-<n>`) and
can never be made twice. There are tests, including a replay test, and a production build.

In real life the wait before the follow-up is a day, so at any moment there are bookings in the
middle of it. That is what makes the next requests hard:

- **Support:** "Half our calls are 'where is my parcel?'. Text every customer a tracking link the
  moment they book."
- **The engineering lead** (still): "Nobody deploys a change that breaks bookings in flight."
- **Operations:** "And no more all-or-nothing deploys. We want to try a change on a few bookings
  first, and undo it with one command if it goes wrong."
- **A teammate**, later: "Tracking links should open the page of the dispatch hub the parcel
  leaves from. I've written that already."

The team's answer is Worker Versioning: every build of the booking Worker gets a version, each
booking stays on the version it started on, and the team decides which version new bookings go to.

## What you build in this course

| Lesson | Build | Feature |
|---|---|---|
| 2.1 | `v1` | The same bookings, now from a versioned Worker; the follow-up after 1 minute |
| 2.2 | `v2` | A tracking-link text before the receipt, rolled out without breaking bookings in flight |
| 2.3 | `v3`, then `v4` | Hub tracking links (the teammate's change, with a bug), tried on a few bookings and rolled back; then fixed and promoted |

The follow-up wait moves from 30 seconds to 1 minute in lesson 2.1, so there's time to change
versions while bookings wait. It still stands in for a day.

All versioned Workers belong to one Worker Deployment, **`pigeon-booking`**, and poll the same
Task Queue, `parcel-pigeon`. Real teams usually use a commit hash or a CI build number as the
Build ID; this course uses `v1` to `v4` so they're easy to say.

## The courier pricing service

`app/courier-service/server.mjs` stands in for another team's API. It runs on port 4545.

```
GET http://localhost:4545/quote?zone=harbor
-> {"zone":"harbor","price":"$8.00","eta":"30 minutes"}

GET http://localhost:4545/zones
-> {"zones":["harbor","midtown","uplands"]}
```

| Zone | Price | ETA |
|---|---|---|
| harbor | $8.00 | 30 minutes |
| midtown | $11.50 | 45 minutes |
| uplands | $16.25 | 70 minutes |

An unknown zone returns HTTP 400. The service has no Temporal code in it at all.
