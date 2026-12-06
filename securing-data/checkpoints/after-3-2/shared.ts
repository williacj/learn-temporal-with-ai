// Names and types shared by the Workflow, the Activities, the Worker, and the client.
// Keep this file free of Node APIs: Workflow code imports it, and Workflow code runs in a sandbox.

export const TASK_QUEUE = 'parcel-pigeon';

export interface DeliveryRequest {
  customer: string;
  zone: string;
  // Added in 102 lesson 2.1. Optional, so callers that don't send it keep working.
  instructions?: string;
  // Added in 102 lesson 4.3 (spring campaign): a code such as SPRING15.
  promoCode?: string;
  // Added in lesson 2.1 (dispatch): when the courier should collect the parcel.
  pickupAt?: Date;
  // Added in lesson 2.3 (operations): the full text of a document manifest. Can be large.
  manifest?: string;
}

export interface Quote {
  zone: string;
  price: string;
  eta: string;
}

export interface QuoteRequest {
  zone: string;
}

export interface PromoRequest {
  quote: Quote;
  promoCode: string;
}

export interface ReceiptRequest {
  workflowId: string;
  customer: string;
  confirmation: string;
  instructions?: string;
  // Lesson 2.3: just the line count, so the Activity's input stays small.
  manifestLines?: number;
}

export interface FollowUpRequest {
  workflowId: string;
  customer: string;
}

export interface BookingResult {
  confirmation: string;
  receiptPath: string;
}
