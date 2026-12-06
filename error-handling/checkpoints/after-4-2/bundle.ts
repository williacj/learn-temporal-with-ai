// From Temporal 102 (lesson 5.1): package all Workflow code into one file ahead of time, so a
// production Worker starts without bundling it on every launch. Run by `npm run build`, after `tsc`.
import { bundleWorkflowCode } from '@temporalio/worker';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

async function run() {
  const { code } = await bundleWorkflowCode({ workflowsPath: require.resolve('./workflows') });
  const bundlePath = path.join(__dirname, 'workflow-bundle.js');
  await writeFile(bundlePath, code);
  console.log(`Wrote ${path.relative(process.cwd(), bundlePath)} (${Math.round(code.length / 1024)} KB)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
