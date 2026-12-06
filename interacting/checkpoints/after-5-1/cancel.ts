import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';

// The website's "Cancel my booking" button (lesson 5.1).
// npm run cancel -- <order number>
async function run() {
  const [orderNumber] = process.argv.slice(2);
  if (!orderNumber) {
    throw new Error('Usage: npm run cancel -- <order number>');
  }
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE, identity: 'parcel-pigeon-website' });

  const handle = client.workflow.getHandle(`delivery-order-${orderNumber}`);
  // A request, not an order: the Workflow hears about it and decides how to clean up.
  await handle.cancel();
  console.log(`Asked ${handle.workflowId} to cancel`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
