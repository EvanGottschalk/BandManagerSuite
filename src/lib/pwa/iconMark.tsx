import { ImageResponse } from 'next/og';
import { PWA_ICON_STYLE as S } from '@config/pwa';
import { WORDMARK } from '@config/site_metadata';

const DOTS = [0, 1, 2];

/**
 * The app icon as a PNG: the monogram in a rounded outline with the three dots above it (the
 * dots over the "i" in the Night Delay logo). `maskable` keeps everything inside the safe zone.
 */
export function iconResponse(size: number, maskable = false): ImageResponse {
  const inset = size * (maskable ? S.maskableInset : S.outlineInset);
  const dot = Math.max(2, Math.round(size * S.dotSize));
  const gap = Math.max(1, Math.round(size * S.dotGap));
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: S.background, padding: inset }}>
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: gap * 2,
            border: `${Math.max(1, Math.round(size * S.outlineWidth))}px solid ${S.outline}`,
            borderRadius: size * S.radius,
          }}
        >
          <div style={{ display: 'flex', gap }}>
            {DOTS.map((i) => (
              <div key={i} style={{ width: dot, height: dot, borderRadius: dot, background: S.dots }} />
            ))}
          </div>
          <div style={{ display: 'flex', color: S.text, fontSize: size * S.fontSize, fontWeight: 700, fontStyle: 'italic', letterSpacing: -1 }}>
            {WORDMARK.monogram}
          </div>
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
