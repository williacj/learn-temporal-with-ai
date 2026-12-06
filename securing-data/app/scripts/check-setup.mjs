// Setup check: npm run check (in app/). Uses only Node's built-in modules, so it works before
// npm install. It only reads: it starts nothing, stops nothing, and changes no files.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIN_NODE = [20, 3];
const temporalAddress = process.env.TEMPORAL_ADDRESS || 'localhost:7233';
const courierPort = Number(process.env.COURIER_PORT || 4545);
const codecPort = Number(process.env.CODEC_PORT || 4546);

let failures = 0;
const report = (status, what, detail) => {
  if (status === 'FAIL') failures += 1;
  console.log(`${status.padEnd(4)}  ${what}`);
  if (detail) console.log(`      ${detail}`);
};

// Can something be reached on host:port? Resolves true or false within about a second.
function isListening(host, port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port });
    const done = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(1000, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

async function main() {
  console.log('Checking your setup for this course...\n');

  // 1. Node.js
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1])) {
    report('OK', `Node.js ${process.versions.node}`);
  } else {
    report('FAIL', `Node.js ${process.versions.node} is too old`,
      `The course needs ${MIN_NODE.join('.')} or newer. Install the current LTS from https://nodejs.org`);
  }

  // 2. Temporal CLI
  const cli = spawnSync('temporal', ['--version'], { encoding: 'utf8' });
  if (cli.status === 0) {
    report('OK', `Temporal CLI: ${cli.stdout.trim()}`);
  } else {
    const how = process.platform === 'darwin'
      ? 'Install it with: brew install temporal'
      : 'Install it from https://docs.temporal.io/cli#install';
    report('FAIL', 'Temporal CLI not found (the "temporal" command)',
      `${how}. Then open a new terminal so it's on your PATH.`);
  }

  // 3. The app's packages
  if (existsSync(join(appDir, 'node_modules', '@temporalio', 'worker'))) {
    report('OK', "The app's packages are installed");
  } else {
    report('INFO', "The app's packages aren't installed yet",
      'Lesson 1.1 has you run npm install in app/.');
  }

  // 4. A Temporal Service
  const sep = temporalAddress.lastIndexOf(':');
  const host = temporalAddress.slice(0, sep);
  const port = Number(temporalAddress.slice(sep + 1));
  if (await isListening(host, port)) {
    report('OK', `Something is listening at ${temporalAddress}, probably a Temporal dev server`,
      'If it is one, you can use it; the lessons will say when to start one.');
  } else {
    report('INFO', `No Temporal Service at ${temporalAddress} yet`,
      'That is fine: the lessons have you start one with: temporal server start-dev');
  }

  // 5. The courier service's port
  if (await isListening('localhost', courierPort)) {
    let ours = false;
    try {
      const response = await fetch(`http://localhost:${courierPort}/quote?zone=harbor`);
      ours = response.ok && 'price' in (await response.json());
    } catch {
      ours = false;
    }
    if (ours) {
      report('OK', `The course's courier service is already running on port ${courierPort}`);
    } else {
      report('WARN', `Port ${courierPort} is in use by another program`,
        `The course's courier service needs it. Either stop that program, or pick a free port: set ` +
        `COURIER_PORT=<port> where you run the courier and COURIER_URL=http://localhost:<port> ` +
        `where you run the Worker.`);
    }
  } else {
    report('OK', `Port ${courierPort} is free for the courier service`);
  }

  // 6. The Codec Server's port (lesson 3.1 starts it)
  if (await isListening('localhost', codecPort)) {
    let answer = 'other';
    try {
      const response = await fetch(`http://localhost:${codecPort}/decode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payloads: [] }),
      });
      if (response.status === 401) answer = 'token';
      else if (response.ok && Array.isArray((await response.json()).payloads)) answer = 'codec';
    } catch {
      answer = 'other';
    }
    if (answer === 'codec') {
      report('OK', `A Codec Server is already running on port ${codecPort}`);
    } else if (answer === 'token') {
      report('OK', `A Codec Server that requires a token is running on port ${codecPort}`);
    } else {
      report('WARN', `Port ${codecPort} is in use by another program`,
        `Lesson 3.1's Codec Server needs it. It may be another course's helper service; stop it, or ` +
        `set CODEC_PORT=<port> where you run the Codec Server and use that port in its URL.`);
    }
  } else {
    report('OK', `Port ${codecPort} is free for the Codec Server (lesson 3.1)`);
  }

  // 7. Encryption keys (lesson 2.2 creates them). Prints key IDs only, never values.
  const keysFile = join(appDir, '.keys.env');
  if (!existsSync(keysFile)) {
    report('INFO', 'No encryption keys yet', 'That is fine: lesson 2.2 creates them with npm run keygen.');
  } else {
    const vars = Object.fromEntries(readFileSync(keysFile, 'utf8').split('\n')
      .map((line) => /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)).filter(Boolean).map((m) => [m[1], m[2]]));
    const ids = (vars.PARCEL_PIGEON_KEYS ?? '').split(',').filter(Boolean).map((entry) => entry.split(':')[0]);
    report(ids.includes(vars.PARCEL_PIGEON_KEY_ID) ? 'OK' : 'WARN',
      `Encryption keys: ${ids.join(', ') || 'none'}; current: ${vars.PARCEL_PIGEON_KEY_ID ?? 'not set'}`,
      ids.includes(vars.PARCEL_PIGEON_KEY_ID) ? '' : 'The current key is missing from the list; see npm run keygen -- --list');
    const ignored = spawnSync('git', ['check-ignore', '-q', '.keys.env'], { cwd: appDir });
    if (ignored.status === 1) {
      report('WARN', '.keys.env is NOT ignored by git',
        'Add .keys.env and .keys.retired.env to app/.gitignore before you commit anything.');
    }
  }

  console.log(failures === 0
    ? '\nYour setup is ready for the course.'
    : `\n${failures} thing(s) to fix first; see above. Then run npm run check again.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main();
