import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS } from './config';
import { TASK_QUEUE } from './shared';
import { bookDelivery } from './workflows';

async function run() {
  const [customer = 'Ada', zone = 'harbor'] = process.argv.slice(2);
  const connection = await Connection.connect({ address: TEMPORAL_ADDRESS });
  const client = new Client({ connection });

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
