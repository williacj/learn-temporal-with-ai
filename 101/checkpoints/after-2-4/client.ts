import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS } from './config';
import { TASK_QUEUE } from './shared';
import { greetCustomer } from './workflows';

async function run() {
  const [name = 'Ada'] = process.argv.slice(2);
  const connection = await Connection.connect({ address: TEMPORAL_ADDRESS });
  const client = new Client({ connection });

  const handle = await client.workflow.start(greetCustomer, {
    taskQueue: TASK_QUEUE,
    workflowId: `greet-${name.toLowerCase()}-${Date.now()}`,
    args: [name],
  });
  console.log(`Started Workflow ${handle.workflowId}`);
  console.log(`Result: ${await handle.result()}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
