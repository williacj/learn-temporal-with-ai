import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import { addChargeSignal } from './messages';
import { TASK_QUEUE } from './shared';
import { accountTab } from './workflows';

// Finance's tool: put deliveries on a business account's tab, opening the tab if it isn't open yet (lesson 2.3).
// npm run charge -- <account> <order number> <price> [<order number> <price> ...]
// Give prices without the dollar sign, which the shell would swallow: npm run charge -- harbor-bakery 62301 8.00
async function run() {
  const [account, ...rest] = process.argv.slice(2);
  if (!account || rest.length === 0 || rest.length % 2 !== 0) {
    throw new Error('Usage: npm run charge -- <account> <order number> <price> [<order number> <price> ...]');
  }
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE, identity: 'parcel-pigeon-finance' });

  for (let i = 0; i < rest.length; i += 2) {
    const charge = { orderNumber: rest[i], price: `$${Number(rest[i + 1].replace('$', '')).toFixed(2)}` };
    // Signal-With-Start: signal the tab if it's running; otherwise start it and signal it. One atomic call.
    const handle = await client.workflow.signalWithStart(accountTab, {
      workflowId: `account-${account}`,
      taskQueue: TASK_QUEUE,
      args: [{ account, totalCents: 0, charges: 0, pending: [] }],
      signal: addChargeSignal,
      signalArgs: [charge],
    });
    console.log(`Charged ${charge.price} for order ${charge.orderNumber} to ${handle.workflowId}`);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
