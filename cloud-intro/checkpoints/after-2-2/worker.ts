import { DefaultLogger, NativeConnection, Runtime, Worker } from '@temporalio/worker';
import * as activities from './activities';
import { BOOKING_TASK_QUEUE, TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';

// One line per log entry, instead of the SDK's default multi-line output (Temporal 102, lesson 2.2).
// The SDK adds these attributes to every entry; print only the Workflow ID and your own attributes.
const SDK_ATTRIBUTES = new Set([
  'sdkComponent', 'taskQueue', 'namespace', 'runId', 'workflowRunId', 'workflowType',
  'activityId', 'activityType', 'taskToken', 'isLocal', 'attempt', 'workflowId',
]);
const format = (value: unknown) =>
  typeof value === 'string' ? value : value instanceof Error ? value.message : JSON.stringify(value);
Runtime.install({
  logger: new DefaultLogger('INFO', ({ level, message, meta, timestampNanos }) => {
    const time = new Date(Number(timestampNanos / 1_000_000n)).toISOString().slice(11, 19);
    const id = meta?.workflowId ? ` [${meta.workflowId}]` : '';
    const attrs = Object.entries(meta ?? {})
      .filter(([key]) => !SDK_ATTRIBUTES.has(key))
      .map(([key, value]) => `${key}=${format(value)}`)
      .join(' ');
    console.log(`${time} ${level}${id} ${message}${attrs ? ` (${attrs})` : ''}`);
  }),
});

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
      taskQueue: BOOKING_TASK_QUEUE,
      // In production, load the prebuilt bundle (npm run build); in development, bundle on startup.
      ...(process.env.NODE_ENV === 'production'
        ? { workflowBundle: { codePath: require.resolve('./workflow-bundle.js') } }
        : { workflowsPath: require.resolve('./workflows') }),
      activities,
    });
    // Print where the Worker is actually polling, so a typo shows up here.
    console.log(
      `Worker polling task queue "${worker.options.taskQueue}" on ${TEMPORAL_ADDRESS} (Namespace "${TEMPORAL_NAMESPACE}"). Ctrl+C to stop.`,
    );
    // How this Worker appears in Event Histories (lesson 2.2), and whether it uses an API key.
    console.log(`Worker identity: ${worker.options.identity} (auth: ${TEMPORAL_API_KEY ? 'API key, TLS on' : 'none, TLS off'})`);
    await worker.run();
  } finally {
    await connection.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
