import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { parcelDeliveredSignal } from './messages';

// The courier app's "Delivered" button (lesson 2.1).
// npm run deliver -- <order number> <courier>
async function run() {
  const [orderNumber, courier] = process.argv.slice(2);
  if (!orderNumber || !courier) {
    throw new Error('Usage: npm run deliver -- <order number> <courier>');
  }
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE, identity: 'parcel-pigeon-courier-app' });

  // getHandle makes no network call: it only names the Workflow. The signal call is what reaches the Service.
  const handle = client.workflow.getHandle(`delivery-order-${orderNumber}`);
  await handle.signal(parcelDeliveredSignal, { courier });
  console.log(`Sent parcelDelivered (courier ${courier}) to ${handle.workflowId}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
