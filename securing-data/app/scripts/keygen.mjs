// Manages Parcel Pigeon's encryption keys in app/.keys.env (lessons 2.2 and 4.1).
// Uses only Node's built-in modules. Prints key IDs only, never key values.
//
//   npm run keygen                      create .keys.env with key-1 as the current key
//   npm run keygen -- --add             add the next key (key-2, ...); the current key doesn't change
//   npm run keygen -- --use <id>        make an existing key the current one (used for new data)
//   npm run keygen -- --retire <id>     move a key to .keys.retired.env (the app stops loading it)
//   npm run keygen -- --restore <id>    move a retired key back
//   npm run keygen -- --list            show key IDs, which one is current, and which are retired
//
// A real deployment keeps keys in a secrets manager or key management service, not in a file.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const KEYS_FILE = join(appDir, '.keys.env');
const RETIRED_FILE = join(appDir, '.keys.retired.env');
const RESTART = 'Restart the Worker (and the Codec Server, if it is running) so they load the change.';

function fail(message) {
  console.error(message);
  process.exit(1);
}

// Reads NAME=value lines into an object.
function readVars(file) {
  const vars = {};
  if (!existsSync(file)) return vars;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) vars[match[1]] = match[2];
  }
  return vars;
}

// "key-1:abc,key-2:def" <-> [["key-1", "abc"], ["key-2", "def"]]
const parseList = (value = '') => value.split(',').filter(Boolean).map((entry) => entry.split(':'));
const formatList = (entries) => entries.map(([id, value]) => `${id}:${value}`).join(',');

function load() {
  const active = readVars(KEYS_FILE);
  return {
    current: active.PARCEL_PIGEON_KEY_ID,
    keys: parseList(active.PARCEL_PIGEON_KEYS),
    retired: parseList(readVars(RETIRED_FILE).PARCEL_PIGEON_RETIRED_KEYS),
  };
}

function save({ current, keys, retired }) {
  writeFileSync(
    KEYS_FILE,
    '# Parcel Pigeon encryption keys, written by npm run keygen.\n' +
      '# SECRET: never commit, paste, or share this file. Anyone with these keys can read your bookings.\n' +
      `PARCEL_PIGEON_KEY_ID=${current}\n` +
      `PARCEL_PIGEON_KEYS=${formatList(keys)}\n`,
    { mode: 0o600 },
  );
  if (retired.length > 0 || existsSync(RETIRED_FILE)) {
    writeFileSync(
      RETIRED_FILE,
      '# Retired Parcel Pigeon keys, written by npm run keygen -- --retire. The app does not load this file.\n' +
        '# SECRET: same rules as .keys.env.\n' +
        `PARCEL_PIGEON_RETIRED_KEYS=${formatList(retired)}\n`,
      { mode: 0o600 },
    );
  }
}

const newKey = () => randomBytes(32).toString('base64'); // 256 bits, for AES-256-GCM
const ids = (entries) => entries.map(([id]) => id);

const [flag, id] = process.argv.slice(2);
const state = load();
const exists = existsSync(KEYS_FILE);
if (flag && !exists) {
  fail('There is no .keys.env yet. Create it first with: npm run keygen');
}

switch (flag) {
  case undefined: {
    if (exists) {
      fail('.keys.env already exists, so nothing was changed. To add a key: npm run keygen -- --add');
    }
    save({ current: 'key-1', keys: [['key-1', newKey()]], retired: [] });
    console.log('Created key-1 (current) in .keys.env. Keep this file secret; it is git-ignored.');
    break;
  }
  case '--add': {
    const highest = Math.max(0, ...[...ids(state.keys), ...ids(state.retired)].map((k) => Number(k.split('-')[1]) || 0));
    const added = `key-${highest + 1}`;
    state.keys.push([added, newKey()]);
    save(state);
    console.log(`Added ${added} to .keys.env. The current key is still ${state.current}.`);
    console.log(RESTART);
    break;
  }
  case '--use': {
    if (!id) fail('Usage: npm run keygen -- --use <key ID>');
    if (!ids(state.keys).includes(id)) fail(`No key "${id}" in .keys.env. Keys: ${ids(state.keys).join(', ')}`);
    state.current = id;
    save(state);
    console.log(`${id} is now the current key: new data is encrypted with it.`);
    console.log(RESTART);
    break;
  }
  case '--retire': {
    if (!id) fail('Usage: npm run keygen -- --retire <key ID>');
    if (id === state.current) fail(`${id} is the current key; make another key current first (--use).`);
    const entry = state.keys.find(([k]) => k === id);
    if (!entry) fail(`No key "${id}" in .keys.env. Keys: ${ids(state.keys).join(', ')}`);
    state.keys = state.keys.filter(([k]) => k !== id);
    state.retired.push(entry);
    save(state);
    console.log(`Retired ${id}: moved to .keys.retired.env. The app can no longer decrypt data encrypted with it.`);
    console.log(RESTART);
    break;
  }
  case '--restore': {
    if (!id) fail('Usage: npm run keygen -- --restore <key ID>');
    const entry = state.retired.find(([k]) => k === id);
    if (!entry) fail(`No retired key "${id}". Retired: ${ids(state.retired).join(', ') || 'none'}`);
    state.retired = state.retired.filter(([k]) => k !== id);
    state.keys.push(entry);
    save(state);
    console.log(`Restored ${id} to .keys.env. The current key is still ${state.current}.`);
    console.log(RESTART);
    break;
  }
  case '--list': {
    for (const k of ids(state.keys)) console.log(`${k}${k === state.current ? '  (current)' : ''}`);
    console.log(`Retired: ${ids(state.retired).join(', ') || 'none'}`);
    break;
  }
  default:
    fail(`Unknown option "${flag}". Options: --add, --use <id>, --retire <id>, --restore <id>, --list`);
}
