import { Inngest } from 'inngest';
import { INNGEST_APP_ID } from '@config/integrations';

// Background jobs (Inngest). Keys come from INNGEST_EVENT_KEY / INNGEST_SIGNING_KEY in production;
// locally, INNGEST_DEV points at the Inngest dev server (see .env.example).
export const inngest = new Inngest({ id: INNGEST_APP_ID });
