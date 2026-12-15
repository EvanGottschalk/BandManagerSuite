import { serviceWorkerSource } from '@/lib/pwa/serviceWorker';

// The service worker, at /sw.js so it controls the whole site. Built once per deployment.
export const dynamic = 'force-static';

export function GET() {
  return new Response(serviceWorkerSource(), {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      // Browsers must always check for a new version of the worker itself.
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}
