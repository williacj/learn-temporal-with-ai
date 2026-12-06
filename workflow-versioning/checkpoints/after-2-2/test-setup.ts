// Loaded by `npm test` before any test file (see package.json).
// Shows only warnings and errors from the SDK during tests, so test results stay readable.
import { DefaultLogger, Runtime } from '@temporalio/worker';

Runtime.install({ logger: new DefaultLogger('WARN') });
