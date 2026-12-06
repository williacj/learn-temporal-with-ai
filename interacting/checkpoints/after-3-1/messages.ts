// The messages a running booking understands (this course, from lesson 2.1).
// Defined once here, so the Workflow, the client scripts, and the tests all use the same names and types.
// Only @temporalio/workflow's define* functions are used, which are safe to import outside a Workflow too.
import { defineQuery, defineSignal } from '@temporalio/workflow';
import type { BookingStatus, Charge, DeliveryReport, TabState } from './shared';

// Signal: the courier handed the parcel over (lesson 2.1).
export const parcelDeliveredSignal = defineSignal<[DeliveryReport]>('parcelDelivered');

// Signal: the customer changed the delivery instructions (lesson 2.2).
export const updateInstructionsSignal = defineSignal<[string]>('updateInstructions');

// Signal: add a delivery to a business account's tab (lesson 2.3).
export const addChargeSignal = defineSignal<[Charge]>('addCharge');

// Query: where is this booking, and what are its instructions? (lesson 3.1)
export const getStatusQuery = defineQuery<BookingStatus>('getStatus');

// Query: what's on this account's tab right now? (lesson 3.1)
export const getTabQuery = defineQuery<TabState>('getTab');
