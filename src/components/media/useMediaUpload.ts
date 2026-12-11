'use client';

import { useCallback, useState } from 'react';
import { MEDIA_COPY } from '@config/copy';
import { MEDIA_MAX_BYTES, MEDIA_MAX_FILES_PER_UPLOAD } from '@config/media';
import { formatBytes } from '@/lib/format';
import { checkFileForKind, kindForMimeType } from '@/lib/media';
import { cancelMediaUploadAction, finishMediaUploadAction, startMediaUploadAction } from '@/server/media/actions';
import type { UploadTarget } from '@/server/storage/types';

export type UploadItem = {
  key: string;
  name: string;
  progress: number; // 0–1
};

const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 299;

/** PUTs a file to a signed URL. Uses XHR (not fetch) so upload progress can be shown. */
function putFile(target: UploadTarget, file: File, onProgress: (fraction: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(target.method, target.url);
    for (const [name, value] of Object.entries(target.headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => resolve(xhr.status >= HTTP_OK_MIN && xhr.status <= HTTP_OK_MAX);
    xhr.onerror = () => resolve(false);
    xhr.onabort = () => resolve(false);
    xhr.send(file);
  });
}

/** Validation done in the browser before asking the server, so obvious problems show instantly. */
function precheck(file: File): string | null {
  const kind = kindForMimeType(file.type);
  if (!kind) return MEDIA_COPY.unsupported(file.name);
  const result = checkFileForKind(kind, file.type, file.size);
  if (result === 'unsupported') return MEDIA_COPY.unsupported(file.name);
  if (result === 'tooLarge') return MEDIA_COPY.tooLarge(file.name, formatBytes(MEDIA_MAX_BYTES[kind]));
  return null;
}

/**
 * Uploads files one at a time: ask the server for a signed URL, PUT the file straight
 * to storage, then confirm. The server action that confirms refreshes the page data.
 */
export function useMediaUpload(bandId: string) {
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  /** Uploads the files; resolves with the ids of the assets that finished. */
  const upload = useCallback(
    async (files: File[]): Promise<string[]> => {
      setErrors([]);
      const done: string[] = [];
      if (files.length > MEDIA_MAX_FILES_PER_UPLOAD) {
        setErrors([MEDIA_COPY.tooManyFiles(MEDIA_MAX_FILES_PER_UPLOAD)]);
        return done;
      }

      const failures: string[] = [];
      const accepted = files.filter((file) => {
        const problem = precheck(file);
        if (problem) failures.push(problem);
        return !problem;
      });

      const items = accepted.map((file, i) => ({ key: `${Date.now()}-${i}-${file.name}`, name: file.name, progress: 0 }));
      setUploads((current) => [...current, ...items]);
      const setProgress = (key: string, progress: number) =>
        setUploads((current) => current.map((u) => (u.key === key ? { ...u, progress } : u)));
      const remove = (key: string) => setUploads((current) => current.filter((u) => u.key !== key));

      for (const [i, file] of accepted.entries()) {
        const item = items[i]!;
        const start = await startMediaUploadAction(bandId, {
          fileName: file.name,
          contentType: file.type,
          sizeBytes: file.size,
        });
        if (!start.ok) {
          failures.push(start.error);
          remove(item.key);
          continue;
        }
        const uploaded = await putFile(start.upload, file, (p) => setProgress(item.key, p));
        if (!uploaded) {
          await cancelMediaUploadAction(bandId, start.assetId);
          failures.push(MEDIA_COPY.uploadFailed(file.name));
          remove(item.key);
          continue;
        }
        const finish = await finishMediaUploadAction(bandId, start.assetId);
        if (finish.ok) done.push(start.assetId);
        else failures.push(finish.error);
        remove(item.key);
      }

      setErrors(failures);
      return done;
    },
    [bandId],
  );

  return { upload, uploads, errors, clearErrors: () => setErrors([]) };
}
