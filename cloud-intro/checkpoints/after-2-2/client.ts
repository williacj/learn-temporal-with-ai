import { Client, Connection } from '@temporalio/client';
import { BOOKING_TASK_QUEUE, TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE, WORKFLOW_ID_PREFIX } from './config';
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
  // identity: how this client appears in Event Histories (Temporal 102, lesson 5.1). The default is <process ID>@<hostname>.
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE, identity: 'parcel-pigeon-website' });

  const handle = await client.workflow.start(bookDelivery, {
    taskQueue: BOOKING_TASK_QUEUE,
    // One booking per order number, ever (Temporal 102, lesson 2.1).
    workflowId: `${WORKFLOW_ID_PREFIX}delivery-order-${orderNumber}`,
    workflowIdReusePolicy: 'REJECT_DUPLICATE',
    args: [{ customer, zone, instructions }],
  });
  console.log(`Started Workflow ${handle.workflowId}`);
  const result = await handle.result();
  console.log(`Result: ${result.confirmation}`);
  console.log(`Receipt: ${result.receiptPath}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
