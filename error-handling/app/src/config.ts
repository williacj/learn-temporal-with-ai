// Connection settings for code that runs OUTSIDE the Workflow sandbox
// (the Worker, the client, and Activities). Workflow code must never import this file.
//
// With none of these set, the app talks to the local dev server and the local helper services
// (this whole course does). For Temporal Cloud, set TEMPORAL_ADDRESS, TEMPORAL_NAMESPACE, and TEMPORAL_API_KEY.

export const TEMPORAL_ADDRESS = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
export const TEMPORAL_NAMESPACE = process.env.TEMPORAL_NAMESPACE ?? 'default';
// Set only when connecting with an API key. Never commit it or paste it into a chat.
export const TEMPORAL_API_KEY = process.env.TEMPORAL_API_KEY;
export const COURIER_URL = process.env.COURIER_URL ?? 'http://localhost:4545';
// The card processor (npm run payments). Its port is PAYMENT_PORT where you run it.
export const PAYMENT_URL = process.env.PAYMENT_URL ?? 'http://localhost:4546';
