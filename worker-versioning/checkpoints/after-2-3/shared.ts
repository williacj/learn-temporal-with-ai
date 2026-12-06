// Names and types shared by the Workflow, the Activities, the Worker, and the client.
// Keep this file free of Node APIs: Workflow code imports it, and Workflow code runs in a sandbox.

export const TASK_QUEUE = 'parcel-pigeon';

// The Worker Deployment that every versioned booking Worker belongs to (Worker Versioning, lesson 2.1).
// Each Worker adds a Build ID, so its version reads pigeon-booking:<build ID>.
export const DEPLOYMENT_NAME = 'pigeon-booking';

export interface DeliveryRequest {
  customer: string;
  zone: string;
  // Added in 102 lesson 2.1. Optional, so callers that don't send it keep working.
  instructions?: string;
  // Added in lesson 4.3 (spring campaign): a code such as SPRING15.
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

export interface ReceiptRequest {
  workflowId: string;
  customer: string;
  confirmation: string;
  instructions?: string;
}

// Added in Worker Versioning lesson 2.2 (Support's request).
export interface TrackingRequest {
  workflowId: string;
  customer: string;
  zone: string;
}

export interface FollowUpRequest {
  workflowId: string;
  customer: string;
}

export interface BookingResult {
  confirmation: string;
  receiptPath: string;
}
