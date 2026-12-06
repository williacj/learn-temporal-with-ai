# Parcel Pigeon (fictional), three months later

Parcel Pigeon is a made-up same-day courier startup that serves three zones of a made-up city:
**harbor**, **midtown**, and **uplands**. It exists so every exercise in this course is part of
one small, believable app.

## Where things stand

In Temporal 101 the team replaced a fragile booking script with a Temporal Workflow,
`bookDelivery`. In Temporal 102 they gave it order-number IDs that can't be booked twice, readable
logs, a follow-up message that waits durably after each booking, tests (including a replay test),
and a production build. One bad deploy taught them that changing Workflow code can strand
bookings that are already running.

The follow-up wait is a day in real life (30 seconds in the app), so at any moment there are
bookings in flight. Every change to `bookDelivery` now lands on top of them. The new requests:

- **Marketing:** "The how-did-we-do message arrives before most parcels do. Send it later."
- **Customers, through support:** "Who is bringing my parcel?" Operations wants a courier
  assigned to every booking and named on the receipt.
- **The partner team:** a florist's website books deliveries through Parcel Pigeon. Their code
  starts `bookDelivery` by name, and they can't change it for weeks.
- **The engineering lead:** "Every patch gets cleaned up, and nobody deploys without replaying
  what's in flight first."
- **Operations, again:** "Give the courier app five seconds to catch up before assigning."

## What you build in this course

| Lesson | Feature |
|---|---|
| 1.2 | A later follow-up (1 minute instead of 30 seconds, standing in for two days instead of one); a first saved history |
| 2.1 | An `assignCourier` Activity; a trial `bookDeliveryV2` Workflow Type, then retired |
| 2.2 | The courier named on the receipt, shipped with `patched()` while bookings are in flight |
| 2.3 | That patch deprecated, then removed |
| 3.1 | A replay test that reports each history; `npm run replay-check`, which replays what's running before a deploy; the five-second courier grace period, shipped behind a second patch |

## The courier roster

`assignCourier` (added in lesson 2.1) picks a courier from a fixed roster for the booking's zone.
It picks from the Workflow ID, not at random, so a retry of the same booking gets the same
courier.

| Zone | Couriers |
|---|---|
| harbor | Wren, Pip |
| midtown | Sparrow, Kit |
| uplands | Robin |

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
