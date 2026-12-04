import { NativeConnection, Worker } from '@temporalio/worker';
import { TEMPORAL_ADDRESS } from './config';
import { TASK_QUEUE } from './shared';

async function run() {
  const connection = await NativeConnection.connect({ address: TEMPORAL_ADDRESS });
  try {
    const worker = await Worker.create({
      connection,
      namespace: 'default',
      // TODO (lesson 2.1): tell the Worker which Task Queue to poll. Use the TASK_QUEUE constant.
      // TODO (lesson 2.1): tell the Worker where your Workflow code lives:
      //                    workflowsPath: require.resolve('./workflows'),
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
