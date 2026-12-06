// Provided with the course: you don't need to edit this file (used from lesson 2.1).
// A short fingerprint of the code a Worker loaded when it started: the first 7 hex digits of a
// SHA-256 over the Workflow, Activity and shared files. Two Workers print the same fingerprint
// only if they started from the same code, so you can check that a Build ID matches its code.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const FILES = ['workflows', 'activities', 'shared'];

export function codeFingerprint(): string {
  // .ts when run with ts-node (npm run worker), .js after npm run build.
  const extension = path.extname(__filename);
  const hash = createHash('sha256');
  for (const name of FILES) {
    hash.update(readFileSync(path.join(__dirname, name + extension)));
  }
  return hash.digest('hex').slice(0, 7);
}
