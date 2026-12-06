# Parcel Pigeon (fictional), three months later

Parcel Pigeon is a made-up same-day courier startup that serves three zones of a made-up city:
**harbor**, **midtown**, and **uplands**. It exists so every exercise in this course is part of
one small, believable app.

## Where things stand

In Temporal 101 and 102 the team built `bookDelivery`, a Workflow that gets a price from the
courier pricing service, optionally applies a promo code, writes a receipt, waits a while, and
sends a "how did we do?" follow-up. Bookings are named `delivery-order-<number>` and can never be
made twice. It has tests, one-line logs, and a production build.

But a booking is fire-and-forget. Once it starts, nobody can tell it anything or ask it anything:
it runs from start to finish on its own. Every new request on the board needs to talk to a booking
while it runs:

- **Couriers:** "Let us mark a parcel delivered. Right now the 'how did we do?' message goes out
  before the parcel has even arrived."
- **Customers:** "I booked, then remembered the door code. Let me change the instructions."
- **Finance:** "Business customers like Harbor Bakery want one running tab per account, not a card
  charge per parcel."
- **Support:** "When a customer calls, tell me where their parcel is right now and what the
  instructions say."
- **Operations:** "Show me every harbor booking still waiting for delivery."
- **Customers, again:** "I need to cancel." And operations: "When the harbor closes for a storm,
  we cancel every harbor booking at once."
- **The dispatch team:** "We run a dispatch board where couriers pick up jobs. Bookings should
  post a job, wait for a courier to take it, and give up if nobody does."

## What you build in this course

| Lesson | Feature |
|---|---|
| 2.1 | Couriers mark a parcel delivered; the follow-up waits for it |
| 2.2 | Customers change their instructions while a booking runs |
| 2.3 | One long-running tab per business account |
| 2.4 | Each delivered account booking puts itself on the tab |
| 3.1 | Support asks a booking (or a tab) where it stands |
| 4.1, 4.2 | Operations finds bookings by zone and stage |
| 5.1 | Customers cancel; operations cancel a whole zone |
| 5.2, 5.3 | Bookings find a courier on the dispatch board, and give up in time |
| 6.1 | The courier's own app accepts or declines the job |

## The courier pricing service

`app/courier-service/server.mjs` stands in for another team's API. It runs on port 4545.

```
GET http://localhost:4545/quote?zone=harbor
-> {"zone":"harbor","price":"$8.00","eta":"30 minutes"}
```

| Zone | Price | ETA |
|---|---|---|
| harbor | $8.00 | 30 minutes |
| midtown | $11.50 | 45 minutes |
| uplands | $16.25 | 70 minutes |

## The dispatch board

`app/dispatch-service/server.mjs` stands in for the dispatch team's service. You start it in
lesson 5.2 with `npm run dispatch`; it runs on port 4546 and keeps jobs in memory. Like the
pricing service, it has no Temporal code in it.

```
POST /jobs                          post a job {id, zone, instructions?, taskToken?}; posting the same id again is harmless
GET  /jobs                          the open jobs
GET  /jobs/<id>                     one job: open, accepted, declined, or withdrawn
POST /jobs/<id>/accept?courier=Rosa a courier takes the job
POST /jobs/<id>/decline?courier=Rosa a courier turns it down
DELETE /jobs/<id>                   withdraw the job
```

It never shows a job's task token in `GET` answers; only the courier who accepts or declines gets
it back (lesson 6.1 explains why that matters). Couriers on the board include Rosa and Sam.
