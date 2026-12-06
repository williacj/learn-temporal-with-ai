// Loaded by `npm test` before any test file (see package.json).
// Shows only errors from the SDK during tests, so test results stay readable. (Some tests in this
// course fail a booking on purpose, and the SDK reports every failure as a warning.)
import { DefaultLogger, Runtime } from '@temporalio/worker';

Runtime.install({
  logger: new DefaultLogger('ERROR'),
  telemetryOptions: { logging: { filter: { core: 'ERROR', other: 'ERROR' } } },
});
