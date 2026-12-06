// Pre-deploy check (lesson 3.1): replay the bookings that are running right now against the
// Workflow code in this folder. Run it after changing workflows.ts and before restarting the Worker.
//   npm run replay-check                 (every running bookDelivery)
//   npm run replay-check -- '<List Filter>'
import { Client, Connection } from '@temporalio/client';
import { DefaultLogger, Runtime, Worker } from '@temporalio/worker';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';

// Print only this script's own lines: no SDK warnings for each replay that fails.
Runtime.install({
  logger: new DefaultLogger('ERROR'),
  telemetryOptions: { logging: { filter: { core: 'ERROR', other: 'ERROR' } } },
});

const DEFAULT_QUERY = 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"';

async function run() {
  const query = process.argv[2] ?? DEFAULT_QUERY;
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE });
  console.log(`Replaying Workflows that match: ${query}`);

  // Fetches each matching Workflow's Event History and replays it on a replay-only Worker.
  const histories = client.workflow.list({ query }).intoHistories();
  let passed = 0;
  let failed = 0;
  for await (const result of Worker.runReplayHistories(
    { workflowsPath: require.resolve('./workflows') },
    histories,
  )) {
    if (result.error) {
      failed += 1;
      const reason = result.error.message.match(/Nondeterminism error: ([^"]+)/)?.[1] ?? result.error.message.split('\n')[0];
      console.log(`FAIL  ${result.workflowId}  ${result.error.name}: ${reason}`);
    } else {
      passed += 1;
      console.log(`ok    ${result.workflowId}`);
    }
  }
  await connection.close();

  if (passed + failed === 0) {
    console.log('Nothing matched, so there was nothing to replay. (A deploy would replay nothing either.)');
  } else {
    console.log(`${passed} ok, ${failed} failed`);
  }
  if (failed > 0) {
    console.log('Do not deploy this code: the Workflows above would fail when the new Worker replays them.');
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
