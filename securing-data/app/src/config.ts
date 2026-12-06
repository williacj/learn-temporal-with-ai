// Connection settings for code that runs OUTSIDE the Workflow sandbox
// (the Worker, the client, Activities, and the Codec Server). Workflow code must never import this file.
//
// With none of these set, the app talks to the local dev server (the whole course does).
// For Temporal Cloud, set TEMPORAL_ADDRESS, TEMPORAL_NAMESPACE, and TEMPORAL_API_KEY.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

// Encryption keys (lesson 2.2). `npm run keygen` writes them to app/.keys.env, and this loads that
// file into process.env, so you don't have to export them in every terminal. A variable that is
// already set wins over the file: in production, set PARCEL_PIGEON_KEYS and PARCEL_PIGEON_KEY_ID
// from a secrets manager instead and ship no file. Never commit the file or paste a key anywhere.
const KEYS_FILE = path.join(__dirname, '..', '.keys.env');
if (existsSync(KEYS_FILE)) {
  for (const line of readFileSync(KEYS_FILE, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2];
    }
  }
}

export const TEMPORAL_ADDRESS = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
export const TEMPORAL_NAMESPACE = process.env.TEMPORAL_NAMESPACE ?? 'default';
// Set only when connecting with an API key. Never commit it or paste it into a chat.
export const TEMPORAL_API_KEY = process.env.TEMPORAL_API_KEY;
export const COURIER_URL = process.env.COURIER_URL ?? 'http://localhost:4545';
