import { describe, expect, it } from 'vitest';
import { MEDIA_MAX_BYTES } from '@config/media';
import { formatBytes } from '@/lib/format';
import {
  buildStorageKey,
  checkFileForKind,
  contentDisposition,
  kindForMimeType,
  kindOptionsFor,
  safeFileName,
  storageKeyBelongsToBand,
} from '@/lib/media';
import { mediaEditSchema } from '@/server/media/schema';
import { signLocalUrl, verifyLocalUrl, type LocalUrlParams } from '@/server/storage/signing';

describe('media kinds', () => {
  it('maps MIME types to the default kind', () => {
    expect(kindForMimeType('image/jpeg')).toBe('photo');
    expect(kindForMimeType('IMAGE/PNG')).toBe('photo');
    expect(kindForMimeType('image/svg+xml')).toBe('logo');
    expect(kindForMimeType('audio/mpeg')).toBe('audio');
    expect(kindForMimeType('video/mp4')).toBe('video');
    expect(kindForMimeType('application/pdf')).toBe('document');
    expect(kindForMimeType('application/x-msdownload')).toBeNull();
    expect(kindForMimeType('')).toBeNull();
  });

  it('checks type and size per kind', () => {
    expect(checkFileForKind('photo', 'image/png', 1000)).toBe('ok');
    expect(checkFileForKind('photo', 'application/pdf', 1000)).toBe('unsupported');
    expect(checkFileForKind('photo', 'image/png', MEDIA_MAX_BYTES.photo + 1)).toBe('tooLarge');
    expect(checkFileForKind('photo', 'image/png', 0)).toBe('tooLarge');
  });

  it('lets images switch between photo and logo only when the type allows it', () => {
    expect(kindOptionsFor('photo', 'image/png')).toEqual(['photo', 'logo']);
    expect(kindOptionsFor('photo', 'image/gif')).toEqual(['photo']);
    expect(kindOptionsFor('logo', 'image/svg+xml')).toEqual(['logo']);
    expect(kindOptionsFor('audio', 'audio/mpeg')).toEqual(['audio']);
  });
});

describe('storage keys and file names', () => {
  it('makes file names safe and keeps the extension', () => {
    expect(safeFileName('Band Photo (Final).JPG')).toBe('band-photo-final.jpg');
    expect(safeFileName('Café Démo.mp3')).toBe('cafe-demo.mp3');
    expect(safeFileName('../../etc/passwd')).toBe('passwd');
    expect(safeFileName('C:\\Users\\me\\.hidden')).toBe('hidden');
    expect(safeFileName('★★★.png')).toBe('file.png');
  });

  it('scopes keys to the band', () => {
    const key = buildStorageKey('band1', 'asset1', 'Photo.png');
    expect(key).toBe('bands/band1/asset1/photo.png');
    expect(storageKeyBelongsToBand(key, 'band1')).toBe(true);
    expect(storageKeyBelongsToBand(key, 'band')).toBe(false);
  });

  it('builds a download header with an ASCII fallback', () => {
    expect(contentDisposition('Démo "1".mp3')).toBe(
      `attachment; filename="D_mo _1_.mp3"; filename*=UTF-8''D%C3%A9mo%20%221%22.mp3`,
    );
  });
});

describe('formatBytes', () => {
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(25 * 1024 * 1024)).toBe('25 MB');
    expect(formatBytes(1024 * 1024 * 1024)).toBe('1 GB');
  });
});

describe('mediaEditSchema', () => {
  it('parses tags and the EPK checkbox', () => {
    expect(mediaEditSchema.parse({ kind: 'logo', caption: ' ', tags: 'live, Press, live', inEpk: 'on' })).toEqual({
      kind: 'logo',
      caption: null,
      tags: ['live', 'Press'],
      inEpk: true,
    });
    expect(mediaEditSchema.parse({ kind: 'photo', caption: 'x', tags: '', inEpk: '' }).inEpk).toBe(false);
  });

  it('rejects unknown kinds', () => {
    expect(mediaEditSchema.safeParse({ kind: 'exe', caption: '', tags: '', inEpk: '' }).success).toBe(false);
  });
});

describe('local storage URL signing', () => {
  const secret = 'test-secret';
  const params: LocalUrlParams = {
    op: 'get',
    key: 'bands/b/a/photo.png',
    contentType: 'image/png',
    expiresAt: 2_000,
  };

  it('verifies an untampered, unexpired signature', () => {
    expect(verifyLocalUrl(params, signLocalUrl(params, secret), secret, 1_000)).toBe(true);
  });

  it('rejects tampering, wrong secrets, and expiry', () => {
    const sig = signLocalUrl(params, secret);
    expect(verifyLocalUrl({ ...params, key: 'bands/other/a/photo.png' }, sig, secret, 1_000)).toBe(false);
    expect(verifyLocalUrl({ ...params, op: 'put' }, sig, secret, 1_000)).toBe(false);
    expect(verifyLocalUrl(params, sig, 'other-secret', 1_000)).toBe(false);
    expect(verifyLocalUrl(params, sig, secret, 3_000)).toBe(false);
    expect(verifyLocalUrl(params, 'garbage', secret, 1_000)).toBe(false);
  });
});
