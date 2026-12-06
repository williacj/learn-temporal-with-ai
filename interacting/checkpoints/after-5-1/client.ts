import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { ZONE_KEY } from './searchAttributes';
import { TASK_QUEUE } from './shared';
import { bookDelivery } from './workflows';

async function run() {
  // npm run client -- <customer> <zone> [order number] [instructions]
  const [customer = 'Ada', zone = 'harbor', orderNumber = String(Date.now()), instructions] =
    process.argv.slice(2);
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  // identity: how this client appears in Event Histories (lesson 5.1). The default is <process ID>@<hostname>.
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE, identity: 'parcel-pigeon-website' });

  const handle = await client.workflow.start(bookDelivery, {
    taskQueue: TASK_QUEUE,
    // One booking per order number, ever: see lesson 2.1.
    workflowId: `delivery-order-${orderNumber}`,
    workflowIdReusePolicy: 'REJECT_DUPLICATE',
    args: [{ customer, zone, instructions }],
    // Lesson 4.1: label the booking with its zone, so operations can filter by it.
    typedSearchAttributes: [{ key: ZONE_KEY, value: zone }],
  });
  console.log(`Started Workflow ${handle.workflowId}`);
  console.log('Waiting for the result. The booking waits for a parcelDelivered Signal: send one from another terminal.');
  const result = await handle.result();
  console.log(`Result: ${result.confirmation}`);
  console.log(`Receipt: ${result.receiptPath}`);
  console.log(`Delivered by: ${result.deliveredBy}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
