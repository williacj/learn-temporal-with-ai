// Connection settings for code that runs OUTSIDE the Workflow sandbox
// (the Worker, the client, and Activities). Workflow code must never import this file.

export const TEMPORAL_ADDRESS = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
export const COURIER_URL = process.env.COURIER_URL ?? 'http://localhost:4545';
