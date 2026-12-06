// Names and types shared by the Workflow, the Activities, the Worker, and the client.
// Keep this file free of Node APIs: Workflow code imports it, and Workflow code runs in a sandbox.

export const TASK_QUEUE = 'parcel-pigeon';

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

export interface FollowUpRequest {
  workflowId: string;
  customer: string;
}

// Sent with the parcelDelivered Signal (lesson 2.1).
export interface DeliveryReport {
  courier: string;
}

export interface BookingResult {
  confirmation: string;
  receiptPath: string;
  // Who handed the parcel over, from the parcelDelivered Signal (lesson 2.1).
  deliveredBy: string;
  // The instructions the booking ended with, after any updateInstructions Signals (lesson 2.2).
  instructions?: string;
}
