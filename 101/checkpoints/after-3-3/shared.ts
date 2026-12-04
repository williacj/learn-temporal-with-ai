// Names and types shared by the Workflow, the Activities, the Worker, and the client.
// Keep this file free of Node APIs: Workflow code imports it, and Workflow code runs in a sandbox.

export const TASK_QUEUE = 'parcel-pigeon';

export interface DeliveryRequest {
  customer: string;
  zone: string;
}

export interface Quote {
  zone: string;
  price: string;
  eta: string;
}
