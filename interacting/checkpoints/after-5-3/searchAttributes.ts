// Custom Search Attributes: fields you can filter bookings by in List Filters (lesson 4.1).
// Free of Node APIs, so the Workflow, the client scripts, and the tests can all import it.
// Each one must also exist on the Temporal Service: temporal operator search-attribute create.
import { defineSearchAttributeKey, SearchAttributeType } from '@temporalio/common';

// Which zone a booking goes to, set when the booking starts (lesson 4.1).
export const ZONE_KEY = defineSearchAttributeKey('DeliveryZone', SearchAttributeType.KEYWORD);

// Where a booking has got to, kept up to date by the Workflow itself (lesson 4.2).
export const STAGE_KEY = defineSearchAttributeKey('DeliveryStage', SearchAttributeType.KEYWORD);
