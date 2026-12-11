import { serve } from 'inngest/next';
import { inngest } from '@/server/jobs/client';
import { JOB_FUNCTIONS } from '@/server/jobs/functions';

// Inngest calls this route to run background jobs (INNGEST_ROUTE in config/integrations.ts).
// Requests are verified with INNGEST_SIGNING_KEY in production.
export const maxDuration = 300; // Seconds; a band's Spotify sync can make a few hundred requests.

export const { GET, POST, PUT } = serve({ client: inngest, functions: JOB_FUNCTIONS });
