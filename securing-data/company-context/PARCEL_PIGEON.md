# Parcel Pigeon (fictional), three months later

Parcel Pigeon is a made-up same-day courier startup that serves three zones of a made-up city:
**harbor**, **midtown**, and **uplands**. It exists so every exercise in this course is part of
one small, believable app.

## Where things stand

The booking Workflow from Temporal 102, `bookDelivery`, has been running for three months. It gets
a price from the courier pricing service, applies promo codes, writes a receipt with the
customer's delivery instructions, waits, and sends a follow-up message. It has tests, readable
logs, and a production build.

Then Parcel Pigeon signed its first big business customer: **Lantern & Vale**, a (fictional) law
firm that sends sealed documents across town every day. Before signing, the firm's security team
sent a questionnaire. Question 7 reads:

> Who can read our clients' names and delivery instructions?

Delivery instructions often hold building gate codes ("gate code 4417, ring twice"). The honest
answer today: anyone who can open the Temporal Web UI or run `temporal workflow show`, and anyone
who operates the Temporal Service, wherever it runs. The engineering lead is also weighing a hosted
Temporal Service, which makes the question sharper, not softer.

## The requests

- **Lantern & Vale's security team:** "Names, instructions and gate codes must be unreadable to
  anyone who operates the workflow platform, including your own platform team and any hosting
  provider."
- **Dispatch:** "Customers want to choose a pickup time." (It's a `Date`, which plain JSON doesn't
  keep.)
- **Operations:** "Business customers attach whole document manifests. Histories are getting big,
  and one booking was refused outright."
- **Support:** "Since the encryption change, we can't read a booking when a customer calls."
  Followed by the security team: "That decoding service is a skeleton key. Lock it down."
- **Lantern & Vale's auditors:** "We found a gate code in plain text in an error message. What
  else is readable?"
- **The security policy:** "Rotate encryption keys every quarter, without breaking bookings in
  flight."

## What you build in this course

| Lesson | Feature |
|---|---|
| 2.1 | A pickup time that survives the trip through Temporal as a real `Date` |
| 2.2 | Every payload encrypted with AES-256-GCM before it leaves the app |
| 2.3 | Compression for large manifests, in the right order |
| 3.1, 3.2 | A Codec Server so support can read bookings in the CLI and Web UI, locked down |
| 3.3 | Error messages and stack traces encrypted too, and an error that stops echoing customer text |
| 3.4 | A list of what the Temporal Service can always read, and what that means for naming |
| 4.1 | A key rotation, done wrong twice and then right |

## Keys

`npm run keygen` (in `app/`) creates your own keys in `app/.keys.env`, which git ignores. Nobody
else has them, the course doesn't ship one, and they should never be pasted anywhere, including
into a chat with your tutor. A real deployment keeps keys in a secrets manager or key management
service and sets the same two environment variables the app reads: `PARCEL_PIGEON_KEYS` and
`PARCEL_PIGEON_KEY_ID`.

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
