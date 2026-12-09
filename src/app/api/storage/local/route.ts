import { createReadStream, createWriteStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import type { NextRequest } from 'next/server';
import { MEDIA_MAX_BYTES } from '@config/media';
import { contentDisposition, kindForMimeType } from '@/lib/media';
import { isLocalStorageEnabled } from '@/server/storage';
import { ensureLocalDir, localPathForKey } from '@/server/storage/local';
import { LOCAL_URL_PARAMS, verifyLocalUrl, type LocalUrlParams } from '@/server/storage/signing';

// Development-only file server for the local storage driver (STORAGE_DRIVER=local).
// Every request must carry a valid signature from src/server/storage/local.ts.

const STATUS = { ok: 200, created: 201, badRequest: 400, forbidden: 403, notFound: 404, tooLarge: 413 } as const;

function readParams(request: NextRequest, op: LocalUrlParams['op']) {
  const q = request.nextUrl.searchParams;
  const params: LocalUrlParams = {
    op,
    key: q.get(LOCAL_URL_PARAMS.key) ?? '',
    contentType: q.get(LOCAL_URL_PARAMS.contentType) ?? '',
    expiresAt: Number(q.get(LOCAL_URL_PARAMS.expiresAt)),
    downloadName: q.get(LOCAL_URL_PARAMS.downloadName) ?? undefined,
  };
  const valid =
    q.get(LOCAL_URL_PARAMS.op) === op &&
    Boolean(process.env.AUTH_SECRET) &&
    verifyLocalUrl(params, q.get(LOCAL_URL_PARAMS.signature) ?? '', process.env.AUTH_SECRET ?? '');
  return valid ? params : null;
}

export async function GET(request: NextRequest) {
  if (!isLocalStorageEnabled()) return new Response(null, { status: STATUS.notFound });
  const params = readParams(request, 'get');
  if (!params) return new Response(null, { status: STATUS.forbidden });

  const file = localPathForKey(params.key);
  const info = file ? await stat(file).catch(() => null) : null;
  if (!file || !info?.isFile()) return new Response(null, { status: STATUS.notFound });

  const headers = new Headers({ 'Content-Type': params.contentType, 'Content-Length': String(info.size) });
  if (params.downloadName) headers.set('Content-Disposition', contentDisposition(params.downloadName));
  const body = Readable.toWeb(createReadStream(file)) as ReadableStream;
  return new Response(body, { status: STATUS.ok, headers });
}

export async function PUT(request: NextRequest) {
  if (!isLocalStorageEnabled()) return new Response(null, { status: STATUS.notFound });
  const params = readParams(request, 'put');
  if (!params || request.headers.get('content-type') !== params.contentType) {
    return new Response(null, { status: STATUS.forbidden });
  }

  const kind = kindForMimeType(params.contentType);
  const declaredSize = Number(request.headers.get('content-length'));
  if (!kind) return new Response(null, { status: STATUS.badRequest });
  if (declaredSize > MEDIA_MAX_BYTES[kind]) return new Response(null, { status: STATUS.tooLarge });

  const file = localPathForKey(params.key);
  if (!file || !request.body) return new Response(null, { status: STATUS.badRequest });

  await ensureLocalDir(file);
  await pipeline(Readable.fromWeb(request.body as NodeWebReadableStream), createWriteStream(file));
  return new Response(null, { status: STATUS.created });
}
