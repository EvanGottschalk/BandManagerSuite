import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    serverActions: {
      // The stats import sends trimmed CSV text to a server action (IMPORT_LIMITS.maxRequestChars
      // in config/music.ts). Kept under Vercel's 4.5 MB request limit.
      bodySizeLimit: '4.4mb',
    },
  },
};

export default nextConfig;
