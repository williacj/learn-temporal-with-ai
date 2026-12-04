import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { TASK_QUEUE } from './shared';
import { bookDelivery } from './workflows';

async function run() {
  const [customer = 'Ada', zone = 'harbor'] = process.argv.slice(2);
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE });

  const handle = await client.workflow.start(bookDelivery, {
    taskQueue: TASK_QUEUE,
    workflowId: `delivery-${customer.toLowerCase()}-${Date.now()}`,
    args: [{ customer, zone }],
  });
  console.log(`Started Workflow ${handle.workflowId}`);
  console.log(`Result: ${await handle.result()}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
