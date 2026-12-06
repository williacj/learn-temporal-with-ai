// Connection settings for code that runs OUTSIDE the Workflow sandbox
// (the Worker, the client, and Activities). Workflow code must never import this file.
//
// With none of these set, the app talks to the local dev server.
// For Temporal Cloud (lessons 2.1 and 2.2), set TEMPORAL_ADDRESS, TEMPORAL_NAMESPACE, and TEMPORAL_API_KEY.

import { TASK_QUEUE } from './shared';

export const TEMPORAL_ADDRESS = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
export const TEMPORAL_NAMESPACE = process.env.TEMPORAL_NAMESPACE ?? 'default';
// Set only when connecting with an API key. Never commit it or paste it into a chat.
export const TEMPORAL_API_KEY = process.env.TEMPORAL_API_KEY;
export const COURIER_URL = process.env.COURIER_URL ?? 'http://localhost:4545';
// Added in front of every booking's Workflow ID and the Task Queue (lesson 2.2), e.g. course-test-ada-. Empty by default.
export const WORKFLOW_ID_PREFIX = process.env.WORKFLOW_ID_PREFIX ?? '';
// The Task Queue this terminal's client books on and its Worker polls: parcel-pigeon locally,
// course-test-ada-parcel-pigeon with a prefix, so only your own Worker picks up your bookings.
export const BOOKING_TASK_QUEUE = `${WORKFLOW_ID_PREFIX}${TASK_QUEUE}`;
