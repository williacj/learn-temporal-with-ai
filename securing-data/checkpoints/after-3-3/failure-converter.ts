// A failure converter that moves error messages and stack traces into an encoded payload
// (lesson 3.3), so the payload codecs (compression, encryption) process them like any other data.
// Like the payload converter, it's also used inside the Workflow sandbox, so data-converter.ts
// gives its path.
import { DefaultFailureConverter } from '@temporalio/common';

export const failureConverter = new DefaultFailureConverter({ encodeCommonAttributes: true });
