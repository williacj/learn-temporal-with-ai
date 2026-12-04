import { NativeConnection, Worker } from '@temporalio/worker';
import * as activities from './activities';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { TASK_QUEUE } from './shared';

async function run() {
  const connection = await NativeConnection.connect({
    address: TEMPORAL_ADDRESS,
    // Temporal Cloud requires TLS; the local dev server doesn't use it.
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  try {
    const worker = await Worker.create({
      connection,
      namespace: TEMPORAL_NAMESPACE,
      taskQueue: TASK_QUEUE,
      workflowsPath: require.resolve('./workflows'),
      activities,
    });
    // Print where the Worker is actually polling, so a typo shows up here.
    console.log(
      `Worker polling task queue "${worker.options.taskQueue}" on ${TEMPORAL_ADDRESS} (Namespace "${TEMPORAL_NAMESPACE}"). Ctrl+C to stop.`,
    );
    await worker.run();
  } finally {
    await connection.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
