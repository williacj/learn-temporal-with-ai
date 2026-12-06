// Names and types shared by the Workflow, the Activities, the Worker, and the client.
// Keep this file free of Node APIs: Workflow code imports it, and Workflow code runs in a sandbox.

export const TASK_QUEUE = 'parcel-pigeon';

export interface DeliveryRequest {
  customer: string;
  zone: string;
  // A reference to a card on file, such as card-1111 (never a real card number: Workflow inputs
  // are stored in the Event History). Optional, so bookings from older callers still start.
  card?: string;
  // Added in Temporal 102 (lesson 2.1). Optional, so callers that don't send it keep working.
  instructions?: string;
  // Added in Temporal 102 (lesson 4.3, the spring campaign): a code such as SPRING15.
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

// What the Workflow asks the card processor to do: charge this card for this order.
export interface ChargeRequest {
  reference: string; // the order's Workflow ID, so the processor can tell orders apart
  customer: string;
  card: string;
  price: string; // as quoted, such as '$8.00'
}

// What the card processor sends back for a charge.
export interface Charge {
  id: string;
  reference: string;
  amountCents: number;
  replayed: boolean; // true when the processor recognized a repeated request
}

// Find a courier for this order in this zone.
export interface DispatchRequest {
  reference: string; // the order's Workflow ID
  zone: string;
}

// The courier who took the order.
export interface Dispatch {
  courier: number;
}

// Undo one step of an order: refund its charges, or release its courier.
export interface UndoRequest {
  reference: string; // the order's Workflow ID
}

export interface BookingResult {
  confirmation: string;
  receiptPath: string;
}
