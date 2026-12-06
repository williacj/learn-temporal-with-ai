import { Client, Connection } from '@temporalio/client';
import { readFileSync } from 'node:fs';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { dataConverter } from './data-converter';
import { TASK_QUEUE } from './shared';
import { bookDelivery } from './workflows';

async function run() {
  // npm run client -- <customer> <zone> [order number] [instructions] [manifest file]
  const [customer = 'Ada', zone = 'harbor', orderNumber = String(Date.now()), instructions, manifestFile] =
    process.argv.slice(2);
  const manifest = manifestFile ? readFileSync(manifestFile, 'utf8') : undefined; // lesson 2.3
  // Pickup: an hour from now, rounded up to the next quarter hour (lesson 2.1).
  const QUARTER_HOUR = 15 * 60 * 1000;
  const pickupAt = new Date(Math.ceil((Date.now() + 60 * 60 * 1000) / QUARTER_HOUR) * QUARTER_HOUR);
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  // identity: how this client appears in Event Histories (102 lesson 5.1). The default is <process ID>@<hostname>.
  const client = new Client({
    connection,
    namespace: TEMPORAL_NAMESPACE,
    identity: 'parcel-pigeon-website',
    dataConverter,
  });

  const handle = await client.workflow.start(bookDelivery, {
    taskQueue: TASK_QUEUE,
    // One booking per order number, ever: see 102 lesson 2.1.
    workflowId: `delivery-order-${orderNumber}`,
    workflowIdReusePolicy: 'REJECT_DUPLICATE',
    args: [{ customer, zone, instructions, pickupAt, manifest }],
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
