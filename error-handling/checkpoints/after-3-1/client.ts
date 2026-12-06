import { ActivityFailure, Client, Connection, WorkflowFailedError } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { TASK_QUEUE } from './shared';
import { bookDelivery } from './workflows';

async function run() {
  // npm run client -- <customer> <zone> [order number] [instructions]
  // The card on file comes from CARD, for example: CARD=card-0002 npm run client -- Bo harbor 2102
  const [customer = 'Ada', zone = 'harbor', orderNumber = String(Date.now()), instructions] =
    process.argv.slice(2);
  const card = process.env.CARD ?? 'card-1111';
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  // identity: how this client appears in Event Histories (Temporal 102, lesson 5.1). The default is <process ID>@<hostname>.
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE, identity: 'parcel-pigeon-website' });

  const handle = await client.workflow.start(bookDelivery, {
    taskQueue: TASK_QUEUE,
    // One booking per order number, ever (Temporal 102, lesson 2.1).
    workflowId: `delivery-order-${orderNumber}`,
    workflowIdReusePolicy: 'REJECT_DUPLICATE',
    args: [{ customer, zone, card, instructions }],
  });
  console.log(`Started Workflow ${handle.workflowId}`);
  try {
    const result = await handle.result();
    console.log(`Result: ${result.confirmation}`);
    console.log(`Receipt: ${result.receiptPath}`);
  } catch (err) {
    // The booking ran and failed: print why, in one line. Its full story is in the Event History.
    if (err instanceof WorkflowFailedError) {
      // An Activity's failure arrives wrapped in an ActivityFailure; its cause says what went wrong.
      const reason = err.cause instanceof ActivityFailure ? err.cause.cause : err.cause;
      console.log(`Booking failed: ${reason?.message ?? err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
