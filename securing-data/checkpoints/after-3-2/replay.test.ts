// Replay tests (102 lesson 4.2): can today's Workflow code still replay real bookings?
// Save a history with: temporal workflow show --workflow-id <ID> --output json > histories/<ID>.json
import { Worker } from '@temporalio/worker';
import { readdir, readFile } from 'node:fs/promises';
import { dataConverter } from './data-converter';

describe('bookDelivery replay', function () {
  this.timeout(30_000);

  it('replays every saved history without a non-determinism error', async function () {
    const files = (await readdir('histories').catch(() => [])).filter((f) => f.endsWith('.json'));
    if (files.length === 0) {
      this.skip(); // nothing saved yet
    }
    for (const file of files) {
      const history = JSON.parse(await readFile(`histories/${file}`, 'utf8'));
      // A history doesn't record its Workflow ID; bookDelivery reads its own, so pass it in.
      await Worker.runReplayHistory(
        // The app's data converter, so encoded histories can be read (lesson 3.1).
        { workflowsPath: require.resolve('./workflows'), dataConverter },
        history,
        file.replace(/\.json$/, ''),
      );
    }
  });
});
