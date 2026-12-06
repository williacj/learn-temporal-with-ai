// 102 lesson 5.1: package all Workflow code into one file ahead of time, so a production Worker
// starts without bundling it on every launch. Run by `npm run build`, after `tsc`.
import { bundleWorkflowCode } from '@temporalio/worker';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dataConverter } from './data-converter';

async function run() {
  const { code } = await bundleWorkflowCode({
    workflowsPath: require.resolve('./workflows'),
    // Converters that run inside the Workflow sandbox must be in the bundle too (lessons 2.1 and 3.3).
    payloadConverterPath: dataConverter.payloadConverterPath,
    failureConverterPath: dataConverter.failureConverterPath,
  });
  const bundlePath = path.join(__dirname, 'workflow-bundle.js');
  await writeFile(bundlePath, code);
  console.log(`Wrote ${path.relative(process.cwd(), bundlePath)} (${Math.round(code.length / 1024)} KB)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
