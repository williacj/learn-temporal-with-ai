import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { dataConverter } from './data-converter';
import type { bookDelivery } from './workflows';

// npm run status -- <workflow ID>
// Looks up a booking that some other process started, possibly long ago.
async function run() {
  const [workflowId] = process.argv.slice(2);
  if (!workflowId) {
    throw new Error('Usage: npm run status -- <workflow ID>');
  }
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE, dataConverter });

  const handle = client.workflow.getHandle<typeof bookDelivery>(workflowId);
  const description = await handle.describe();
  console.log(`Status: ${description.status.name}`);
  if (description.status.name === 'COMPLETED') {
    const result = await handle.result();
    console.log(`Result: ${result.confirmation}`);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
