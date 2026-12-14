import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  MEDIA_DOWNLOAD_URL_TTL_SECONDS,
  MEDIA_UPLOAD_URL_TTL_SECONDS,
  R2_ENDPOINT_TEMPLATE,
  R2_REGION,
} from '@config/media';
import { contentDisposition } from '@/lib/media';
import type { StorageDriver } from './types';

export type R2Settings = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
};

const HTTP_NOT_FOUND = 404;

/** Cloudflare R2 through its S3-compatible API. The bucket stays private; all access is presigned. */
export function createR2Driver(settings: R2Settings): StorageDriver {
  const client = new S3Client({
    region: R2_REGION,
    endpoint: R2_ENDPOINT_TEMPLATE.replace('{accountId}', settings.accountId),
    credentials: { accessKeyId: settings.accessKeyId, secretAccessKey: settings.secretAccessKey },
  });
  const Bucket = settings.bucket;

  return {
    id: 'r2',
    async createUploadTarget(key, contentType) {
      const url = await getSignedUrl(client, new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }), {
        expiresIn: MEDIA_UPLOAD_URL_TTL_SECONDS,
      });
      return { url, method: 'PUT', headers: { 'Content-Type': contentType } };
    },
    async getDownloadUrl(key, { contentType, downloadName }) {
      const command = new GetObjectCommand({
        Bucket,
        Key: key,
        ResponseContentType: contentType,
        ResponseContentDisposition: downloadName ? contentDisposition(downloadName) : undefined,
      });
      return getSignedUrl(client, command, { expiresIn: MEDIA_DOWNLOAD_URL_TTL_SECONDS });
    },
    async head(key) {
      try {
        const result = await client.send(new HeadObjectCommand({ Bucket, Key: key }));
        return { sizeBytes: result.ContentLength ?? 0 };
      } catch (error) {
        const notFound =
          error instanceof NotFound ||
          (error instanceof S3ServiceException && error.$metadata.httpStatusCode === HTTP_NOT_FOUND);
        if (notFound) return null;
        throw error;
      }
    },
    async delete(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
    async openRead(key) {
      try {
        const result = await client.send(new GetObjectCommand({ Bucket, Key: key }));
        if (!result.Body) return null;
        return { stream: result.Body.transformToWebStream() as ReadableStream<Uint8Array>, sizeBytes: result.ContentLength ?? 0 };
      } catch (error) {
        const notFound =
          error instanceof NoSuchKey ||
          (error instanceof S3ServiceException && error.$metadata.httpStatusCode === HTTP_NOT_FOUND);
        if (notFound) return null;
        throw error;
      }
    },
  };
}
