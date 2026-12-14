import type { SocialFormat, SocialPlatformId } from '@config/social';
import type { MediaKind } from '@/generated/prisma/enums';
import type { MetricValues } from '@/lib/social/analytics';

// The connector every social platform implements (src/server/social/platforms/<platform>.ts):
// sign in (OAuth), refresh tokens, read the account and followers, publish a post, and read
// post numbers. The rest of the app only talks to platforms through this.

export type TokenSet = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  scopes: string[];
};

export type AccountInfo = {
  accountId: string;
  accountName: string;
  accountUrl: string | null;
  imageUrl: string | null;
  followers: number | null;
};

/** A signed-in account: one to save, or (Facebook) Pages to choose from. */
export type ConnectResult =
  | { kind: 'account'; tokens: TokenSet; account: AccountInfo }
  | { kind: 'choose'; options: { tokens: TokenSet; account: AccountInfo }[] };

/** What a connector gets to work with: the saved account and a fresh access token. */
export type LiveConnection = {
  accountId: string;
  accountName: string;
  accountUrl: string | null;
  accessToken: string;
  refreshToken: string | null;
  tokenExpiresAt: Date | null;
};

export type PublishMedia = {
  id: string;
  kind: MediaKind;
  contentType: string;
  sizeBytes: number;
  fileName: string;
  /** A short-lived public link for platforms that download the file. */
  url: string;
  /** Opens the file for platforms the app uploads it to. */
  open: () => Promise<{ stream: ReadableStream<Uint8Array>; sizeBytes: number } | null>;
};

export type PublishInput = {
  postId: string;
  title: string | null;
  body: string;
  format: SocialFormat;
  media: PublishMedia[];
};

/** Saved between runs while a platform processes an upload. */
export type PublishState = Record<string, string | number | boolean | null | string[]>;

export type PublishErrorCode = 'auth' | 'rateLimited' | 'rejected' | 'unavailable' | 'mediaMissing' | 'mediaNotPublic' | 'processing';

export type PublishOutcome =
  | { kind: 'done'; externalId: string; url: string | null }
  | { kind: 'pending'; state: PublishState }
  /** `retryable`: nothing reached the audience, so trying again can't post twice. */
  | { kind: 'error'; code: PublishErrorCode; detail?: string; retryable: boolean; state?: PublishState };

export interface SocialConnector {
  id: SocialPlatformId;
  /** The app's credentials for this platform are in .env. */
  isConfigured(): boolean;
  authorizeUrl(state: string, redirectUri: string): string;
  connect(code: string, redirectUri: string): Promise<ConnectResult>;
  /** New tokens when the current ones expire soon (null: nothing to do). */
  refresh(conn: LiveConnection, now: Date): Promise<TokenSet | null>;
  account(conn: LiveConnection): Promise<AccountInfo>;
  publish(conn: LiveConnection, input: PublishInput, state: PublishState | null): Promise<PublishOutcome>;
  /** Numbers for published posts, by the platform's post id (missing ids are left out). */
  metrics(conn: LiveConnection, externalIds: string[]): Promise<Map<string, MetricValues>>;
  /** Tells the platform the app no longer has access (best effort). */
  revoke(conn: LiveConnection): Promise<void>;
}
