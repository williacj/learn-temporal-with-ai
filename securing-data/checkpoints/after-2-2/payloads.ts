// npm run payloads -- <workflow ID>
// Prints every payload in a Workflow's Event History exactly as the Temporal Service stores it:
// one line per payload with its event, field, encoding, key ID (if encrypted), and size, plus the
// start of the data when it's readable JSON. It uses a client WITHOUT the app's data converter on
// purpose, so it shows what anyone with access to the Service would see. It only reads.
import { Client, Connection } from '@temporalio/client';
import { temporal } from '@temporalio/proto';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';

interface RawPayload {
  metadata?: Record<string, Uint8Array> | null;
  data?: Uint8Array | null;
}

const text = (bytes?: Uint8Array | null) => (bytes ? Buffer.from(bytes).toString('utf8') : '');

function isPayload(value: unknown): value is RawPayload {
  if (!value || typeof value !== 'object') return false;
  const metadata = (value as RawPayload).metadata;
  return Boolean(metadata && metadata.encoding instanceof Uint8Array);
}

// Walks an event's attributes and collects every payload, with the path to it (e.g. input[0]).
function findPayloads(value: unknown, path: string, found: [string, RawPayload][]) {
  if (isPayload(value)) {
    found.push([path, value]);
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => findPayloads(item, `${path}[${i}]`, found));
  } else if (value && typeof value === 'object' && !(value instanceof Uint8Array)) {
    for (const [key, child] of Object.entries(value)) {
      if (key === 'payloads' && Array.isArray(child)) {
        findPayloads(child, path, found); // Payloads { payloads: [...] } reads better as input[0]
      } else {
        findPayloads(child, path ? `${path}.${key}` : key, found);
      }
    }
  }
}

async function run() {
  const [workflowId] = process.argv.slice(2);
  if (!workflowId) {
    throw new Error('Usage: npm run payloads -- <workflow ID>');
  }
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE }); // no dataConverter: raw view
  const history = await client.workflow.getHandle(workflowId).fetchHistory();

  console.log(`Payloads in ${workflowId}, as stored by the Temporal Service:`);
  console.log(`${'event'.padStart(5)}  ${'type'.padEnd(28)}  ${'field'.padEnd(24)}  ${'encoding'.padEnd(16)}  ${'key'.padEnd(5)}  ${'bytes'.padStart(6)}  data`);
  for (const event of history.events ?? []) {
    // EVENT_TYPE_WORKFLOW_EXECUTION_STARTED -> WorkflowExecutionStarted, as the CLI shows it
    const type = temporal.api.enums.v1.EventType[event.eventType ?? 0]
      .replace(/^EVENT_TYPE_/, '')
      .toLowerCase()
      .replace(/(^|_)([a-z])/g, (_, __, c: string) => c.toUpperCase());
    const name = type[0].toLowerCase() + type.slice(1) + 'EventAttributes';
    const attributes = (event as Record<string, unknown>)[name];
    const found: [string, RawPayload][] = [];
    findPayloads(attributes, '', found);
    for (const [field, payload] of found) {
      const encoding = text(payload.metadata?.encoding);
      const keyId = text(payload.metadata?.['encryption-key-id']) || '-';
      const size = payload.data?.length ?? 0;
      const preview = encoding === 'json/plain' ? text(payload.data).slice(0, 40) : '';
      console.log(
        `${String(event.eventId).padStart(5)}  ${type.padEnd(28)}  ${field.padEnd(24)}  ${encoding.padEnd(16)}  ` +
          `${keyId.padEnd(5)}  ${String(size).padStart(6)}  ${preview}`,
      );
    }
  }
  await connection.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
