import { DefaultLogger, NativeConnection, Runtime, Worker } from '@temporalio/worker';
import * as activities from './activities';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { codeFingerprint } from './fingerprint';
import { DEPLOYMENT_NAME, TASK_QUEUE } from './shared';

// One line per log entry, instead of the SDK's default multi-line output (lesson 2.2).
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
  // npm run worker -- <build ID>. A new Build ID for every change to the code.
  const buildId = process.argv[2];
  if (!buildId) {
    console.error('Usage: npm run worker -- <build ID>   (for example: npm run worker -- v1)');
    process.exit(1);
  }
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
      // In production, load the prebuilt bundle (npm run build); in development, bundle on startup.
      ...(process.env.NODE_ENV === 'production'
        ? { workflowBundle: { codePath: require.resolve('./workflow-bundle.js') } }
        : { workflowsPath: require.resolve('./workflows') }),
      activities,
      // This Worker runs one version of the code: pigeon-booking:<build ID>.
      workerDeploymentOptions: {
        useWorkerVersioning: true,
        version: { deploymentName: DEPLOYMENT_NAME, buildId },
        defaultVersioningBehavior: 'PINNED',
      },
    });
    // Print where the Worker is actually polling, so a typo shows up here.
    console.log(
      `Worker polling task queue "${worker.options.taskQueue}" on ${TEMPORAL_ADDRESS} (Namespace "${TEMPORAL_NAMESPACE}") ` +
        `as version ${DEPLOYMENT_NAME}:${buildId} (code ${codeFingerprint()}). Ctrl+C to stop.`,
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
