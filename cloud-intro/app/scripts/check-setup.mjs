// Setup check: npm run check (in app/). Uses only Node's built-in modules, so it works before
// npm install. It only reads: it starts nothing, stops nothing, and changes no files.
// It never prints the value of an API key, not even part of it.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIN_NODE = [20, 3];
const env = (name) => (process.env[name] ?? '').trim();
const temporalAddress = env('TEMPORAL_ADDRESS') || 'localhost:7233';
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

// "host:port" -> { host, port }, or null when there is no usable port.
function splitAddress(address) {
  const sep = address.lastIndexOf(':');
  const port = Number(address.slice(sep + 1));
  if (sep <= 0 || !Number.isInteger(port) || port <= 0) return null;
  return { host: address.slice(0, sep), port };
}

const isLocalHost = (host) => ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host.toLowerCase());

// Where the Temporal CLI looks for its config file (see: temporal config --help).
function cliConfigPath() {
  if (env('TEMPORAL_CONFIG_FILE')) return env('TEMPORAL_CONFIG_FILE');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'temporalio', 'temporal.toml');
  if (process.platform === 'win32') return join(process.env.APPDATA ?? homedir(), 'temporalio', 'temporal.toml');
  return join(homedir(), '.config', 'temporalio', 'temporal.toml');
}

// A small reader for the CLI's config file: profile name -> { key: value } for the keys this
// course cares about. Good enough for files written by `temporal config set`.
function readProfiles(text) {
  const profiles = {};
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const header = line.match(/^\[\s*profile\.("?)([^".\]]+)\1(\.[^\]]*)?\s*\]$/);
    if (header) {
      profiles[header[2]] ??= {};
      current = header[3] ? null : profiles[header[2]]; // ignore nested tables such as [profile.x.tls]
      continue;
    }
    if (line.startsWith('[')) {
      current = null;
      continue;
    }
    const pair = line.match(/^([A-Za-z_]+)\s*=\s*"?([^"]*)"?/);
    if (current && pair) current[pair[1]] = pair[2];
  }
  return profiles;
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

  // 4. The Temporal Service this terminal points at
  const target = splitAddress(temporalAddress);
  if (!target) {
    report('WARN', `TEMPORAL_ADDRESS has no port: "${temporalAddress}"`,
      'An address is host:port. If that is your Namespace ID, the endpoint is usually ' +
      '<namespace-id>.tmprl.cloud:7233 (lesson 1.2 shows where to find it).');
  } else if (!isLocalHost(target.host)) {
    if (await isListening(target.host, target.port)) {
      report('OK', `This terminal points at ${temporalAddress}, not the local dev server`,
        'It answered a network connection; that alone does not prove your credentials work. ' +
        'npm run ping (from lesson 2.2) does.');
    } else {
      report('WARN', `This terminal points at ${temporalAddress}, but nothing answered there`,
        'Check the endpoint for typos and that your network allows outbound connections to port 7233.');
    }
  } else if (await isListening(target.host, target.port)) {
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

  // 6. Temporal Cloud settings in this terminal (names and shapes only; never the key)
  const address = env('TEMPORAL_ADDRESS');
  const namespace = env('TEMPORAL_NAMESPACE');
  const hasKey = env('TEMPORAL_API_KEY') !== '';
  const pointsAway = address !== '' && !(target && isLocalHost(target.host));
  if (!pointsAway && !hasKey && !namespace) {
    report('INFO', 'No Temporal Cloud settings in this terminal',
      'Normal in a fresh terminal. Lesson 2.1 sets TEMPORAL_ADDRESS, TEMPORAL_NAMESPACE and ' +
      'TEMPORAL_API_KEY in one "Cloud terminal".');
  } else {
    const parts = [
      `TEMPORAL_ADDRESS ${address ? `= ${address}` : 'not set (localhost:7233)'}`,
      `TEMPORAL_NAMESPACE ${namespace ? `= ${namespace}` : 'not set (default)'}`,
      `TEMPORAL_API_KEY ${hasKey ? 'is set (value not shown)' : 'not set'}`,
    ];
    report('INFO', 'Temporal settings in this terminal', parts.join('; '));
    const onCloud = target !== null && /\.tmprl\.cloud$/i.test(target.host);
    if (hasKey && !pointsAway) {
      report('WARN', 'An API key is set, but the address is the local dev server',
        "The app turns TLS on when a key is set, and the dev server doesn't use TLS, so connections " +
        'will fail. In a terminal meant for local work, run: unset TEMPORAL_API_KEY');
    }
    if (pointsAway && !hasKey) {
      report('WARN', 'This terminal points away from localhost but has no API key',
        'Temporal Cloud refuses connections without credentials. Lesson 2.1 shows how to load the key.');
    }
    if (onCloud && namespace && !namespace.includes('.')) {
      report('WARN', `TEMPORAL_NAMESPACE "${namespace}" has no account ID`,
        'On Temporal Cloud the Namespace ID has two parts: <namespace>.<account-id>.');
    }
    if (onCloud && !namespace) {
      report('WARN', 'TEMPORAL_NAMESPACE is not set',
        'Without it, everything uses the Namespace "default", which your Cloud account does not have.');
    }
  }
  if (env('TEMPORAL_PROFILE')) {
    report('INFO', `TEMPORAL_PROFILE = ${env('TEMPORAL_PROFILE')}`,
      'temporal commands in this terminal use that CLI profile (the app ignores profiles).');
  }

  // 7. The Temporal CLI's config file (key names only)
  const configPath = cliConfigPath();
  const profileName = env('TEMPORAL_PROFILE') || 'default';
  if (!existsSync(configPath)) {
    report('INFO', 'No Temporal CLI config file', `Lesson 2.1 can create one at ${configPath}`);
  } else {
    let profiles = {};
    try {
      profiles = readProfiles(readFileSync(configPath, 'utf8'));
    } catch {
      report('WARN', `Couldn't read the CLI config file at ${configPath}`);
    }
    const names = Object.keys(profiles);
    report('INFO', `Temporal CLI config file found: ${configPath}`,
      `Profiles: ${names.length ? names.join(', ') : 'none'}. Active profile: ${profileName}.`);
    const active = profiles[profileName];
    if (active) {
      const keys = ['address', 'namespace', 'api_key'].filter((key) => active[key]);
      if (keys.length) {
        report('INFO', `The active profile "${profileName}" sets: ${keys.join(', ')}`,
          'Environment variables such as TEMPORAL_ADDRESS override what a profile says.');
      }
      const profileTarget = active.address ? splitAddress(active.address) : null;
      if (active.address && !(profileTarget && isLocalHost(profileTarget.host))) {
        report('WARN', `The active profile "${profileName}" points away from localhost`,
          'Your temporal commands will go there, not to the dev server, unless TEMPORAL_ADDRESS or ' +
          '--address says otherwise.');
      }
      if (active.api_key) {
        report('WARN', `The profile "${profileName}" stores an API key in plain text`,
          'This course keeps keys out of files. Consider: temporal config delete --profile ' +
          `${profileName} --prop api_key`);
      }
    }
  }

  console.log(failures === 0
    ? '\nYour setup is ready for the course.'
    : `\n${failures} thing(s) to fix first; see above. Then run npm run check again.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main();
