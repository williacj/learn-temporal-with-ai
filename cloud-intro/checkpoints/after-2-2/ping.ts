// npm run ping: which Temporal Service does this terminal point at, and does it let us in?
// It connects the same way the client and Worker do, then prints what it found. Never the API key.
import { Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';

async function run() {
  console.log(`Address:   ${TEMPORAL_ADDRESS}`);
  console.log(`Namespace: ${TEMPORAL_NAMESPACE}`);
  console.log(`Auth:      ${TEMPORAL_API_KEY ? 'API key (TLS on)' : 'none (TLS off)'}`);
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  try {
    const { serverVersion } = await connection.workflowService.getSystemInfo({});
    const { config } = await connection.workflowService.describeNamespace({ namespace: TEMPORAL_NAMESPACE });
    const retentionDays = Number(config?.workflowExecutionRetentionTtl?.seconds ?? 0) / 86_400;
    console.log(`Server:    ${serverVersion}`);
    console.log(`Retention: ${retentionDays} day${retentionDays === 1 ? '' : 's'} (how long closed Workflows are kept)`);
    console.log('OK: this terminal can reach that Namespace.');
  } finally {
    await connection.close();
  }
}

// One hint for each of the usual mistakes (lessons 2.1 and 2.2).
function hintFor(message: string): string {
  if (!/:\d+$/.test(TEMPORAL_ADDRESS)) return 'TEMPORAL_ADDRESS has no port: use the endpoint with its port, e.g. <namespace-id>.tmprl.cloud:7233';
  if (/^(localhost|127\.0\.0\.1):/.test(TEMPORAL_ADDRESS) && TEMPORAL_API_KEY) {
    return "An API key turns TLS on, and the local dev server doesn't use TLS. Run: unset TEMPORAL_API_KEY";
  }
  if (/deadline/i.test(message) && !TEMPORAL_API_KEY) return 'No API key is set, so TLS is off. Temporal Cloud needs both.';
  if (/unauthenticated|jwt/i.test(message)) return 'The API key was refused: check it, or wait a minute if it is brand new.';
  if (/unauthorized|not found|permission/i.test(message)) return 'Check the Namespace name (on Cloud: <namespace>.<account-id>) and your permissions on it; a brand-new key can take a minute.';
  return 'Compare the three lines above with what you meant to set.';
}

run().catch((err) => {
  const cause = err?.cause?.message ? ` (${err.cause.message})` : '';
  console.error(`Could not reach that Namespace: ${err?.message ?? err}${cause}`);
  console.error(`Hint: ${hintFor(`${err?.message} ${cause}`)}`);
  process.exit(1);
});
