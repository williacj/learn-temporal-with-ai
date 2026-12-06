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
  // Added in lesson 2.4: a business account (such as harbor-bakery) whose tab this delivery goes on.
  account?: string;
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

// Lesson 5.2: a job posted on the dispatch board, and who took it.
export interface CourierRequest {
  workflowId: string;
  zone: string;
  instructions?: string;
}

export interface CourierAssignment {
  courier: string;
}

// Lesson 5.1: who to tell that their booking was canceled.
export interface CancellationNoticeRequest {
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
  // Who took the job on the dispatch board (lesson 5.2).
  assignedCourier: string;
  // Who handed the parcel over, from the parcelDelivered Signal (lesson 2.1).
  deliveredBy: string;
  // The instructions the booking ended with, after any updateInstructions Signals (lesson 2.2).
  instructions?: string;
  // For account bookings only: whether the charge reached the account's tab (lesson 2.4).
  billing?: 'recorded' | 'not recorded';
}

// Where a booking has got to (lesson 3.1).
export type Stage =
  | 'booked'
  | 'quoted'
  | 'receipt-written'
  | 'awaiting-courier' // lesson 5.2
  | 'out-for-delivery'
  | 'delivered'
  | 'follow-up-sent'
  | 'canceled'; // lesson 5.1

// What the getStatus Query returns (lesson 3.1).
export interface BookingStatus {
  stage: Stage;
  instructions?: string;
  deliveredBy?: string;
  // Lesson 5.2: the courier who accepted the job on the dispatch board.
  assignedCourier?: string;
}

// One charge on a business account's tab (lesson 2.3). price looks like "$8.00".
export interface Charge {
  orderNumber: string;
  price: string;
}

// Everything an account tab needs to carry into its next run (lesson 2.3).
export interface TabState {
  account: string;
  totalCents: number;
  charges: number;
  // Charges received but not yet added up.
  pending: Charge[];
}
