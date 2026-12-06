import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { STAGE_KEY, ZONE_KEY } from './searchAttributes';

// Operations' search tool (lesson 4.1): list Workflow Executions that match a List Filter.
// npm run find -- '<List Filter>'    for example: npm run find -- 'DeliveryZone = "harbor"'
async function run() {
  const [query] = process.argv.slice(2);
  if (!query) {
    throw new Error(`Usage: npm run find -- '<List Filter>'`);
  }
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE });

  let count = 0;
  for await (const execution of client.workflow.list({ query })) {
    const zone = execution.typedSearchAttributes.get(ZONE_KEY) ?? '-';
    const stage = execution.typedSearchAttributes.get(STAGE_KEY) ?? '-';
    console.log(`${execution.workflowId.padEnd(26)} ${execution.status.name.padEnd(10)} zone=${zone} stage=${stage}`);
    count += 1;
  }
  console.log(`${count} found`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
