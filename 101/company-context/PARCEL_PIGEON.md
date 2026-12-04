# Parcel Pigeon (fictional)

Parcel Pigeon is a made-up same-day courier startup that serves three zones of a made-up city:
**harbor**, **midtown**, and **uplands**. It exists so every exercise in this course is part of
one small, believable app instead of a string of disconnected "hello world" programs.

## The problem you are hired to fix

Booking a delivery takes several steps: get a price from the courier pricing service, confirm
the booking with the customer, and write a receipt. Today a script does those steps one after
another. When the pricing service hiccups, or the server running the script restarts halfway
through, the booking is lost or half-done, and someone on the support team fixes it by hand.

The engineering lead wants to try Temporal so that a booking, once started, always finishes:
it waits out outages, retries what failed, and picks up where it left off after a crash.

## What you build in this course

| Lesson | Feature |
|---|---|
| 2.1 to 2.4 | `greetCustomer`: a first Workflow that greets a customer by name |
| 3.1 | `bookDelivery`: gets a real price from the courier service through an Activity |
| 3.2 | Makes booking survive outages, and fail fast on bad input |
| 3.3 | Writes a receipt file for every completed booking |

## The courier pricing service

`app/courier-service/server.mjs` stands in for another team's API. It runs on port 4545.

```
GET http://localhost:4545/quote?zone=harbor
-> {"zone":"harbor","price":"$8.00","eta":"30 minutes"}
```

An unknown zone returns HTTP 400. The service has no Temporal code in it at all, which is the
point: Temporal apps call ordinary services through Activities.
