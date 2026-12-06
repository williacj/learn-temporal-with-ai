// Replay tests: can today's Workflow code still replay every saved booking?
// Save a history with: temporal workflow show --workflow-id <ID> --output json > histories/<ID>.json
// Histories of versions this code no longer supports go in histories/retired/, which this test skips.
import { Worker } from '@temporalio/worker';
import assert from 'node:assert';
import { readdir, readFile } from 'node:fs/promises';

describe('bookDelivery replay', function () {
  this.timeout(30_000);

  it('replays every saved history without a non-determinism error', async function () {
    const files = (await readdir('histories').catch(() => [])).filter((f) => f.endsWith('.json'));
    if (files.length === 0) {
      this.skip(); // nothing saved yet
    }
    // A history doesn't record its Workflow ID; bookDelivery reads its own, so pass it in.
    const histories = await Promise.all(
      files.map(async (file) => ({
        workflowId: file.replace(/\.json$/, ''),
        history: JSON.parse(await readFile(`histories/${file}`, 'utf8')),
      })),
    );
    // Replays them all (one replay Worker), with one result per history, instead of stopping at the first failure.
    const failures: string[] = [];
    for await (const result of Worker.runReplayHistories(
      { workflowsPath: require.resolve('./workflows') },
      histories,
    )) {
      if (result.error) {
        failures.push(`histories/${result.workflowId}.json: ${result.error.name}: ${firstLine(result.error.message)}`);
      }
    }
    assert.strictEqual(failures.length, 0, `\n${failures.join('\n')}\n`);
  });
});

// The SDK's message is long; the part after "Nondeterminism error:" (or its first line) says enough.
function firstLine(message: string): string {
  return message.match(/Nondeterminism error: ([^"]+)/)?.[1] ?? message.split('\n')[0];
}
