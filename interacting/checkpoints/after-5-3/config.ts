// Connection settings for code that runs OUTSIDE the Workflow sandbox
// (the Worker, the client, and Activities). Workflow code must never import this file.
//
// With none of these set, the app talks to the local dev server (all of Temporal 102 does).
// For Temporal Cloud (Temporal 101, lesson 4.1), set TEMPORAL_ADDRESS, TEMPORAL_NAMESPACE, and TEMPORAL_API_KEY.

export const TEMPORAL_ADDRESS = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
export const TEMPORAL_NAMESPACE = process.env.TEMPORAL_NAMESPACE ?? 'default';
// Set only when connecting with an API key. Never commit it or paste it into a chat.
export const TEMPORAL_API_KEY = process.env.TEMPORAL_API_KEY;
export const COURIER_URL = process.env.COURIER_URL ?? 'http://localhost:4545';
// The dispatch board, where bookings post jobs for couriers (lesson 5.2).
export const DISPATCH_URL = process.env.DISPATCH_URL ?? 'http://localhost:4546';
