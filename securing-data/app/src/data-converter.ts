// The app's data converter: how every value that crosses into Temporal (Workflow input and result,
// Activity input and result, memos, ...) becomes a payload, and back. Every process that reads or
// writes those payloads must use the same one, so the client, the Worker, the status tool, the
// tests, and the production bundle all import it from here.
//
// Empty for now, which means "use the SDK's defaults". You fill it in from lesson 2.1 on.
import type { DataConverter } from '@temporalio/common';

export const dataConverter: DataConverter = {};
