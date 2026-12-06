import { ActivityNotFoundError, Client, Connection } from '@temporalio/client';
import { ApplicationFailure } from '@temporalio/common';
import { DISPATCH_URL, TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';

// The courier's app (lesson 6.1): take a job from the dispatch board, or turn it down,
// and tell Temporal directly by completing (or failing) the booking's requestCourier Activity.
// npm run accept -- <order number> <courier> [--decline]
async function run() {
  const [orderNumber, courier, flag] = process.argv.slice(2);
  if (!orderNumber || !courier || (flag && flag !== '--decline')) {
    throw new Error('Usage: npm run accept -- <order number> <courier> [--decline]');
  }
  const decline = flag === '--decline';
  const jobId = `delivery-order-${orderNumber}`;

  // 1. Tell the board. It answers with the job, including the task token the booking posted.
  const action = decline ? 'decline' : 'accept';
  const response = await fetch(
    `${DISPATCH_URL}/jobs/${encodeURIComponent(jobId)}/${action}?courier=${encodeURIComponent(courier)}`,
    { method: 'POST' },
  );
  const job = (await response.json()) as { error?: string; taskToken?: string };
  if (!response.ok || !job.taskToken) {
    console.error(`The dispatch board said no: ${job.error ?? 'this job has no task token'}`);
    process.exit(1);
  }
  const taskToken = Buffer.from(job.taskToken, 'base64');

  // 2. Tell Temporal, using the token: no Workflow ID needed.
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE, identity: 'parcel-pigeon-courier-app' });
  try {
    if (decline) {
      await client.activity.fail(taskToken, ApplicationFailure.nonRetryable(`${courier} declined the job`, 'CourierDeclined'));
      console.log(`${courier} declined ${jobId}`);
    } else {
      await client.activity.complete(taskToken, { courier });
      console.log(`${courier} accepted ${jobId}`);
    }
  } catch (err) {
    if (err instanceof ActivityNotFoundError) {
      console.error(`Temporal has no Activity waiting for this token (${err.message}). The booking may be finished or canceled.`);
      process.exit(1);
    }
    throw err;
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
