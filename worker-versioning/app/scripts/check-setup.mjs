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

// This course was tested with Temporal CLI 1.10.1 (Server 1.32.2). Older CLIs bundle an older
// dev server, which may lack the drainage settings that npm run server uses.
const TESTED_CLI = [1, 10, 1];

function checkCliVersion(versionText) {
  const match = versionText.match(/(\d+)\.(\d+)\.(\d+)/);
  if (!match) return;
  const version = match.slice(1, 4).map(Number);
  const first = version.findIndex((part, i) => part !== TESTED_CLI[i]);
  if (first !== -1 && version[first] < TESTED_CLI[first]) {
    report('WARN', `Temporal CLI ${version.join('.')} is older than the one this course was tested with`,
      `It was tested with CLI ${TESTED_CLI.join('.')} (Server 1.32.2). If a lesson's command fails, ` +
      'update the CLI (brew upgrade temporal, or https://docs.temporal.io/cli#install).');
  }
}

// The lessons use the current Worker Deployment commands. Older CLIs had commands with these
// names but different flags, so check the flags, not just that the command exists.
function checkDeploymentCommands() {
  const helpMentions = (args, flag) => {
    const result = spawnSync('temporal', [...args, '--help'], { encoding: 'utf8' });
    return result.status === 0 && result.stdout.includes(flag);
  };
  const ok =
    helpMentions(['worker', 'deployment', 'set-current-version'], '--build-id') &&
    helpMentions(['workflow', 'update-options'], '--versioning-override-build-id');
  if (ok) {
    report('OK', 'The Temporal CLI has the Worker Deployment commands this course uses');
  } else {
    report('FAIL', "The Temporal CLI doesn't have the Worker Deployment commands this course uses",
      'This course needs a Temporal CLI with the current "temporal worker deployment" commands; ' +
      `it was tested with ${TESTED_CLI.join('.')}. Update it (brew upgrade temporal, or ` +
      'https://docs.temporal.io/cli#install), then open a new terminal.');
  }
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
    checkCliVersion(cli.stdout);
    checkDeploymentCommands();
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
      'That is fine: lesson 1.1 has you start one with: npm run server');
  }

  // 5. The courier service's port
  if (await isListening('localhost', courierPort)) {
    let ours = false;
    let hasZones = false;
    try {
      const response = await fetch(`http://localhost:${courierPort}/quote?zone=harbor`);
      ours = response.ok && 'price' in (await response.json());
      const zones = await fetch(`http://localhost:${courierPort}/zones`);
      hasZones = zones.ok && Array.isArray((await zones.json()).zones);
    } catch {
      // keep what was found so far
    }
    if (ours && hasZones) {
      report('OK', `The course's courier service is already running on port ${courierPort}`);
    } else if (ours) {
      report('WARN', `An older courier service is running on port ${courierPort} (from another course)`,
        "It doesn't answer GET /zones, which lesson 2.3's test uses. Stop it (Ctrl+C in its " +
        "terminal) and start this course's with npm run courier.");
    } else {
      report('WARN', `Port ${courierPort} is in use by another program`,
        `The course's courier service needs it. Either stop that program, or pick a free port: set ` +
        `COURIER_PORT=<port> where you run the courier and COURIER_URL=http://localhost:<port> ` +
        `where you run the Worker.`);
    }
  } else {
    report('OK', `Port ${courierPort} is free for the courier service`);
  }

  console.log(failures === 0
    ? '\nYour setup is ready for the course.'
    : `\n${failures} thing(s) to fix first; see above. Then run npm run check again.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main();
