// npm run server: starts the Temporal dev server for this course.
// It is the usual `temporal server start-dev` plus two settings that make the server report a
// Worker Deployment Version as "drained" within seconds instead of after about 3 minutes.
// Everything else works the same without them. Stop it with Ctrl+C (its data is in memory, so
// stopping it forgets every Workflow and deployment).
import { spawn } from 'node:child_process';

const address = process.env.TEMPORAL_ADDRESS || 'localhost:7233';
const port = address.slice(address.lastIndexOf(':') + 1);
const uiPort = process.env.TEMPORAL_UI_PORT || String(Number(port) + 1000);

const args = [
  'server', 'start-dev',
  '--port', port,
  '--ui-port', uiPort,
  '--dynamic-config-value', 'matching.wv.VersionDrainageStatusVisibilityGracePeriod=10',
  '--dynamic-config-value', 'matching.wv.VersionDrainageStatusRefreshInterval=5',
  ...process.argv.slice(2),
];
console.log(`Starting: temporal ${args.join(' ')}`);

const child = spawn('temporal', args, { stdio: 'inherit' });
child.on('error', (err) => {
  console.error(`Could not start the Temporal CLI (${err.message}). Run npm run check for help.`);
  process.exit(1);
});
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 0 : 1)));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
