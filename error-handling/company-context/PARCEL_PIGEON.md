# Parcel Pigeon (fictional), three months later

Parcel Pigeon is a made-up same-day courier startup that serves three zones of a made-up city:
**harbor**, **midtown**, and **uplands**. It exists so every exercise in this course is part of
one small, believable app.

## Where things stand

The booking Workflow, `bookDelivery`, has been running in production since Temporal 102. It gets
a price from the courier service, applies a promo code if there is one, writes a receipt, waits,
and sends a follow-up. Bookings are named by order number and can never be made twice, and every
change ships with tests.

Parcel Pigeon delivers first and sends an invoice later, and too many invoices never get paid. So
the company is about to start taking money, and money is where failures stop being an
inconvenience. The requests:

- **Finance:** "Charge the customer's card when they book." The card processor is another
  company's API. It has bad minutes, it rate-limits callers that hammer it, and it declines cards.
- **Support:** "A customer with a declined card got a confusing error. And a customer with no card
  on file was booked anyway."
- **Finance, again:** "When the processor is down for a long time, stop trying and tell us.
  Don't leave a customer waiting forever." (The fix has a side effect, which the next request is
  about.)
- **Finance, a week later:** "A customer was charged four times for one parcel."
- **Operations:** "Stop making dispatchers phone couriers by hand. Find a free courier
  automatically." Asking couriers takes a while, and the Worker doing it can crash.
- **Operations, again:** "A booking failed after we'd charged the card, and we kept the money."
  And: "A customer canceled, and we kept their money and their courier."
- **The engineering lead:** "Every failure should end in a decision we made on purpose, not an
  accident."

## What you build in this course

| Lesson | Feature |
|---|---|
| 2.1 | Charging the card; a declined card stops at once, an outage is retried |
| 2.2 | No card, no booking; a declined card fails the booking with a clear reason |
| 3.1 | Gentler retries for the card processor; the booking flow decides what not to retry |
| 3.2 | A time limit on charging |
| 3.3 | Each charge happens once, however many times it's tried |
| 3.4 | Automatic courier dispatch that survives a Worker crash |
| 4.1 | A failed booking refunds the card and releases the courier |
| 4.2 | A canceled booking does the same |

## The card processor (the payment service)

`app/payment-service/server.mjs` stands in for the outside card processor. It runs on port 4546
(`npm run payments`). There are no real cards and no real money: a "card" is a reference to a card
on file. A Workflow input holds only that reference, because inputs are stored in the Event
History.

| Card | What the processor does |
|---|---|
| `card-1111` | approves the charge |
| `card-0002` | declines it (HTTP 402) |
| anything else | doesn't know it (HTTP 404) |

```
POST /charges   {"reference","customer","card","amountCents"}   charge a card (optional Idempotency-Key header)
POST /refunds   {"reference"}                                  refund every charge for that order (safe to repeat)
GET  /charges   (or /charges?reference=<order>)                the ledger
GET  /health                                                   is it running, and in which mode
POST /mode?set=<mode>                                          make it misbehave on purpose
```

| Mode | What happens |
|---|---|
| `normal` | every request is handled |
| `hiccup` | the next 2 requests get HTTP 503, then it's back to normal by itself |
| `busy` | HTTP 429 ("too many requests", with a Retry-After header) for 20 seconds, then normal |
| `down` | HTTP 503 until you set another mode |
| `slow` | does the work, then takes 8 seconds to reply |

## The courier service

`app/courier-service/server.mjs` runs on port 4545 (`npm run courier`). It quotes prices, as
before, and now also finds couriers.

| Zone | Price | ETA | Free courier today |
|---|---|---|---|
| harbor | $8.00 | 30 minutes | courier 5 |
| midtown | $11.50 | 45 minutes | courier 3 |
| uplands | $16.25 | 70 minutes | nobody |

```
GET  /quote?zone=harbor                          the price
GET  /dispatch?zone=Z&courier=K&order=ID         ask courier K (1 to 5) to take an order; answers after 2 seconds
POST /release?order=ID                           free the courier holding an order (safe to repeat)
GET  /assignments                                which courier holds which order
```

Neither service has any Temporal code in it.
