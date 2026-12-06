// Setup check: npm run check (in app/). Uses only Node's built-in modules, so it works before
// npm install. It only reads: it starts nothing, stops nothing, and changes no files.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIN_NODE = [20, 3];
const temporalAddress = process.env.TEMPORAL_ADDRESS || 'localhost:7233';
const courierPort = Number(process.env.COURIER_PORT || 4545);
const dispatchPort = Number(process.env.DISPATCH_PORT || 4546);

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
  const serviceUp = await isListening(host, port);
  if (serviceUp) {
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

  // 6. The dispatch board's port (the board is started in lesson 5.2)
  if (await isListening('localhost', dispatchPort)) {
    let ours = false;
    try {
      const response = await fetch(`http://localhost:${dispatchPort}/jobs`);
      ours = response.ok && Array.isArray(await response.json());
    } catch {
      ours = false;
    }
    if (ours) {
      report('OK', `The course's dispatch board is already running on port ${dispatchPort}`);
    } else {
      report('WARN', `Port ${dispatchPort} is in use by another program`,
        `The course's dispatch board (lesson 5.2) needs it. Either stop that program, or pick a free port: set ` +
        `DISPATCH_PORT=<port> where you run the board and DISPATCH_URL=http://localhost:<port> ` +
        `where you run the Worker and the scripts.`);
    }
  } else {
    report('OK', `Port ${dispatchPort} is free for the dispatch board (you start it in lesson 5.2)`);
  }

  // 7. The course's custom Search Attributes (read-only check, only if a Temporal Service answered)
  if (serviceUp && cli.status === 0) {
    const list = spawnSync('temporal', ['operator', 'search-attribute', 'list', '--address', temporalAddress],
      { encoding: 'utf8', timeout: 10000 });
    if (list.status !== 0) {
      report('INFO', `Couldn't list Search Attributes at ${temporalAddress}`,
        'Fine if that is not a Temporal Service. Lessons 4.1 and 4.2 create the ones this course uses.');
    } else {
      const missing = ['DeliveryZone', 'DeliveryStage'].filter((name) => !new RegExp(`\\b${name}\\b`).test(list.stdout));
      if (missing.length === 0) {
        report('OK', 'Search Attributes DeliveryZone and DeliveryStage exist');
      } else {
        report('INFO', `Search Attribute(s) not created yet: ${missing.join(', ')}`,
          'Lessons 4.1 and 4.2 create them. After a dev server restart, recreate them (see CHEATSHEET.md).');
      }
    }
  }

  console.log(failures === 0
    ? '\nYour setup is ready for the course.'
    : `\n${failures} thing(s) to fix first; see above. Then run npm run check again.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main();
