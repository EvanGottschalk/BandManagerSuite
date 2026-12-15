import { PWA_ICON_SIZES, PWA_MASKABLE_SUFFIX } from '@config/pwa';
import { iconResponse } from '@/lib/pwa/iconMark';

const NOT_FOUND = 404;

/** App icons for the manifest: /pwa-icon/192, /pwa-icon/512, and their "-maskable" versions. */
export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size: raw } = await params;
  const maskable = raw.endsWith(PWA_MASKABLE_SUFFIX);
  const size = Number(maskable ? raw.slice(0, -PWA_MASKABLE_SUFFIX.length) : raw);
  if (!(PWA_ICON_SIZES as readonly number[]).includes(size)) return new Response(null, { status: NOT_FOUND });
  return iconResponse(size, maskable);
}
