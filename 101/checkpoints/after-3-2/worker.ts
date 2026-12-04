import { NativeConnection, Worker } from '@temporalio/worker';
import * as activities from './activities';
import { TEMPORAL_ADDRESS } from './config';
import { TASK_QUEUE } from './shared';

async function run() {
  const connection = await NativeConnection.connect({ address: TEMPORAL_ADDRESS });
  try {
    const worker = await Worker.create({
      connection,
      namespace: 'default',
      taskQueue: TASK_QUEUE,
      workflowsPath: require.resolve('./workflows'),
      activities,
    });
    // Print the queue the Worker was actually given, so a typo shows up here.
    console.log(`Worker polling task queue "${worker.options.taskQueue}" on ${TEMPORAL_ADDRESS}. Ctrl+C to stop.`);
    await worker.run();
  } finally {
    await connection.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
