import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { DEPLOYMENT_NAME, TASK_QUEUE } from './shared';
import { bookDelivery } from './workflows';

// npm run try -- <build ID> [zone]
// Starts a trial booking on one Worker Deployment Version, even one that is neither Current nor Ramping.
// It doesn't wait for the result: what a trial shows happens in its first seconds.
async function run() {
  const [buildId, zone = 'harbor'] = process.argv.slice(2);
  if (!buildId) {
    throw new Error('Usage: npm run try -- <build ID> [zone]');
  }
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE });

  const handle = await client.workflow.start(bookDelivery, {
    taskQueue: TASK_QUEUE,
    workflowId: `trial-${buildId}-${zone}-${Date.now()}`,
    args: [{ customer: 'Trial', zone }],
    // Pin this one booking to the version under test, whatever the Current Version is.
    versioningOverride: { pinnedTo: { deploymentName: DEPLOYMENT_NAME, buildId } },
  });
  console.log(`Started ${handle.workflowId} on ${DEPLOYMENT_NAME}:${buildId}. Watch Worker ${buildId}'s terminal.`);
  await connection.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
