// Names and types shared by the Workflow, the Activities, the Worker, and the client.
// Keep this file free of Node APIs: Workflow code imports it, and Workflow code runs in a sandbox.

export const TASK_QUEUE = 'parcel-pigeon';

export interface DeliveryRequest {
  customer: string;
  zone: string;
  // Added in Temporal 102, lesson 2.1. Optional, so callers that don't send it keep working.
  instructions?: string;
  // Added in Temporal 102, lesson 4.3 (spring campaign): a code such as SPRING15.
  promoCode?: string;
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

// Added in Versioning Workflows lesson 2.1.
export interface CourierRequest {
  workflowId: string;
  zone: string;
}

export interface ReceiptRequest {
  workflowId: string;
  customer: string;
  confirmation: string;
  instructions?: string;
}

export interface FollowUpRequest {
  workflowId: string;
  customer: string;
}

export interface BookingResult {
  confirmation: string;
  receiptPath: string;
}
