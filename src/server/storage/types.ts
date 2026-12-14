import type { StorageDriverId } from '@config/media';

export type UploadTarget = {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
};

export type DownloadOptions = {
  contentType: string;
  /** When set, the browser downloads the file under this name instead of showing it. */
  downloadName?: string;
};

/**
 * Object storage. Browsers upload and download directly with short-lived signed URLs,
 * so large files (audio, video) never pass through our server functions.
 */
export interface StorageDriver {
  id: StorageDriverId;
  createUploadTarget(key: string, contentType: string): Promise<UploadTarget>;
  getDownloadUrl(key: string, options: DownloadOptions): Promise<string>;
  /** Size of a stored object, or null if it doesn't exist. */
  head(key: string): Promise<{ sizeBytes: number } | null>;
  /**
   * Reads an object on the server, as a stream (or null if it doesn't exist). Used to upload
   * videos to platforms and to serve media to platforms that download it (Phase 7).
   */
  openRead(key: string): Promise<{ stream: ReadableStream<Uint8Array>; sizeBytes: number } | null>;
  delete(key: string): Promise<void>;
}
