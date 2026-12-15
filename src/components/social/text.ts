import { SOCIAL_ERROR_COPY, SOCIAL_PROBLEM_COPY } from '@config/copy';
import { SOCIAL_FORMATS } from '@config/social';
import type { PostProblem, PublishProblem } from '@/lib/social/posts';

// Text for post checks and publishing errors, shared by the Social components.

const BYTES_PER_MB = 1024 * 1024;

export function problemText(p: PostProblem | PublishProblem): string {
  switch (p.code) {
    case 'format':
      return SOCIAL_PROBLEM_COPY.format(SOCIAL_FORMATS.find((f) => f.id === p.format)?.label ?? p.format);
    case 'tooManyFiles':
      return SOCIAL_PROBLEM_COPY.tooManyFiles(p.max);
    case 'captionTooLong':
      return SOCIAL_PROBLEM_COPY.captionTooLong(p.max);
    case 'tooManyHashtags':
      return SOCIAL_PROBLEM_COPY.tooManyHashtags(p.max);
    case 'titleTooLong':
      return SOCIAL_PROBLEM_COPY.titleTooLong(p.max);
    case 'videoTooBig':
      return SOCIAL_PROBLEM_COPY.videoTooBig(Math.round(p.maxBytes / BYTES_PER_MB));
    default:
      return SOCIAL_PROBLEM_COPY[p.code];
  }
}

/** A stored publishing error ("code" or "code: detail") as text. */
export function publishErrorText(error: string | null): string | null {
  if (!error) return null;
  const at = error.indexOf(': ');
  const code = at === -1 ? error : error.slice(0, at);
  const detail = at === -1 ? null : error.slice(at + 2);
  const base = code in SOCIAL_ERROR_COPY ? SOCIAL_ERROR_COPY[code as keyof typeof SOCIAL_ERROR_COPY] : SOCIAL_ERROR_COPY.generic;
  return detail ? `${base} (${detail})` : base;
}

/** The first non-empty line of a post (its title, or its caption). */
export function postLabel(p: { title: string | null; body: string }): string {
  return (p.title || p.body.split('\n').find((l) => l.trim()) || '').trim();
}
