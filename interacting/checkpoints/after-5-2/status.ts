import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { getStatusQuery } from './messages';
import { STAGE_KEY, ZONE_KEY } from './searchAttributes';
import type { bookDelivery } from './workflows';

// npm run status -- <workflow ID>
// Looks up a booking that some other process started, possibly long ago.
async function run() {
  const [workflowId] = process.argv.slice(2);
  if (!workflowId) {
    throw new Error('Usage: npm run status -- <workflow ID>');
  }
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE });

  const handle = client.workflow.getHandle<typeof bookDelivery>(workflowId);
  const description = await handle.describe();
  console.log(`Status: ${description.status.name}`);
  // What the Temporal Service has indexed for this booking (lesson 4.2). No Worker needed for this part.
  const zone = description.typedSearchAttributes.get(ZONE_KEY) ?? '(not set)';
  const indexedStage = description.typedSearchAttributes.get(STAGE_KEY) ?? '(not set)';
  console.log(`Search Attributes: DeliveryZone=${zone} DeliveryStage=${indexedStage}`);
  // Ask the booking itself (lesson 3.1). A Worker answers, even for a booking that has finished.
  const status = await handle.query(getStatusQuery);
  console.log(`Stage: ${status.stage}`);
  console.log(`Instructions: ${status.instructions ?? '(none)'}`);
  if (status.deliveredBy) {
    console.log(`Delivered by: ${status.deliveredBy}`);
  }
  if (description.status.name === 'COMPLETED') {
    const result = await handle.result();
    console.log(`Result: ${result.confirmation}`);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
