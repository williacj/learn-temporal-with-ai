# Parcel Pigeon (fictional), six weeks later

Parcel Pigeon is a made-up same-day courier startup that serves three zones of a made-up city:
**harbor**, **midtown**, and **uplands**. It exists so every exercise in this course is part of
one small, believable app.

## Where things stand

In Temporal 101 the team replaced a fragile booking script with a Temporal Workflow,
`bookDelivery`. It gets a price from the courier pricing service, writes a receipt, and finishes
even when the pricing service goes down or the Worker crashes. Bookings no longer get lost.

It is now running for real, and the requests are piling up:

- **Support:** "A customer was double-booked because the website retried a request. And when a
  customer calls, we can't find their booking: the IDs are random."
- **Couriers:** "Customers want to leave instructions, like 'ring twice'."
- **Operations:** "When something is slow, we can't see what the app is doing. We need logs."
- **Marketing:** "We'd like to ask each customer how it went, a little while after booking."
- **The engineering lead:** "No more 'works on my machine.' Every change gets tests, and nobody
  deploys a change that breaks bookings already in flight."

## What you build in this course

| Lesson | Feature |
|---|---|
| 2.1 | Delivery instructions; bookings named by order number, never booked twice |
| 2.2 | Readable logs; a status lookup for support |
| 2.3 | A follow-up message 30 seconds after each booking (it would be a day in real life) |
| 3.3 | A deploy that goes wrong, and the recovery |
| 4.1, 4.2 | Tests for every Activity and for the Workflow, including a replay test |
| 4.3 | A teammate's spring promo code feature, and the bug it shipped with |
| 5.1 | A production-style build |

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

An unknown zone returns HTTP 400. The service has no Temporal code in it at all.
