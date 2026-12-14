import type { SocialPlatformId } from '@config/social';
import { facebookConnector } from './facebook';
import { instagramConnector } from './instagram';
import { tiktokConnector } from './tiktok';
import type { SocialConnector } from './types';
import { youtubeConnector } from './youtube';

export type * from './types';

const CONNECTORS: Record<SocialPlatformId, SocialConnector> = {
  instagram: instagramConnector,
  facebook: facebookConnector,
  tiktok: tiktokConnector,
  youtube: youtubeConnector,
};

export function connectorFor(platform: string): SocialConnector | null {
  return (CONNECTORS as Record<string, SocialConnector | undefined>)[platform] ?? null;
}
