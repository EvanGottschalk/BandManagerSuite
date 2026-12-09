import { Download, ExternalLink, FileText, Mail, MapPin } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { EPK_COPY, MEDIA_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { MadeByCredit } from '@/components/brand/MadeByCredit';
import { Wordmark } from '@/components/brand/Wordmark';
import { MediaPreview } from '@/components/media/MediaPreview';
import { buttonClasses } from '@/components/ui/Button';
import { formatBytes } from '@/lib/format';
import { orderedLinks } from '@/lib/profile/links';
import { getPublicEpk } from '@/server/profile/queries';

type Params = { params: Promise<{ slug: string }> };

const HERO_SIZES = '(min-width: 1024px) 1100px, 100vw';
const GALLERY_SIZES = '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw';

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const epk = await getPublicEpk((await params).slug);
  if (!epk) return {};
  return {
    title: { absolute: `${epk.band.name} · ${EPK_COPY.metaTitleSuffix}` },
    description: epk.profile.bioShort ?? epk.profile.tagline ?? undefined,
  };
}

function SectionHeading({ children }: { children: string }) {
  return <h2 className="mb-5 text-2xl font-semibold italic tracking-tight">{children}</h2>;
}

/** Public electronic press kit at /epk/<band slug>. Only renders when the band has published it. */
export default async function EpkPage({ params }: Params) {
  const epk = await getPublicEpk((await params).slug);
  if (!epk) notFound();

  const { band, profile, lineup, logo, photos, media } = epk;
  const links = orderedLinks(epk.links);
  const hero = photos[0];
  const pressAssets = media.filter((m) => m.kind !== 'photo' && m.kind !== 'logo');
  const facts = [
    profile.genres.length ? profile.genres.join(' · ') : null,
    profile.formedYear ? `${EPK_COPY.formedPrefix} ${profile.formedYear}` : null,
  ].filter(Boolean);
  const about = profile.bioLong || profile.bioShort;

  return (
    <div className="mx-auto flex min-h-dvh max-w-(--bms-content-max-width) flex-col px-5 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-col gap-8">
        {hero && (
          <MediaPreview
            item={hero}
            sizes={HERO_SIZES}
            className="aspect-[21/9] rounded-card border border-line max-sm:aspect-[4/3]"
          />
        )}
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
          {logo?.viewUrl && (
            <div className="relative size-24 shrink-0 overflow-hidden rounded-card border border-line bg-surface sm:size-28">
              <Image src={logo.viewUrl} alt={logo.caption ?? band.name} fill unoptimized sizes="112px" className="object-contain p-3" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-4xl font-semibold tracking-tight italic sm:text-6xl">{band.name}</h1>
            {profile.tagline && <p className="mt-2 text-lg text-fg-muted">{profile.tagline}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-fg-muted">
              {profile.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={ICON_SIZE.button} className="text-purple" />
                  {profile.location}
                </span>
              )}
              {facts.map((fact) => (
                <span key={fact}>{fact}</span>
              ))}
            </div>
          </div>
        </div>
        {links.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label={EPK_COPY.linksHeading}>
            {links.map((link) => (
              <li key={link.id}>
                <a href={link.url} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'sm')}>
                  {link.label}
                  <ExternalLink size={ICON_SIZE.menu} className="text-fg-subtle" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </header>

      <main className="mt-14 flex flex-col gap-14">
        {about && (
          <section>
            <SectionHeading>{EPK_COPY.aboutHeading}</SectionHeading>
            <div className="max-w-3xl text-lg leading-relaxed whitespace-pre-line text-fg-muted">{about}</div>
          </section>
        )}

        {lineup.length > 0 && (
          <section>
            <SectionHeading>{EPK_COPY.lineupHeading}</SectionHeading>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {lineup.map((member) => (
                <li key={member.id} className="rounded-card border border-line bg-surface p-5">
                  <p className="font-semibold">{member.name}</p>
                  {member.role && <p className="text-sm text-purple">{member.role}</p>}
                  {member.bio && <p className="mt-2 text-sm text-fg-muted">{member.bio}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {photos.length > 0 && (
          <section>
            <SectionHeading>{EPK_COPY.photosHeading}</SectionHeading>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {photos.map((photo) => (
                <li key={photo.id} className="overflow-hidden rounded-card border border-line bg-surface">
                  <MediaPreview item={photo} sizes={GALLERY_SIZES} />
                  <div className="flex items-center justify-between gap-3 p-3">
                    <span className="truncate text-sm text-fg-muted">{photo.caption ?? photo.fileName}</span>
                    {photo.downloadUrl && (
                      <a href={photo.downloadUrl} className={buttonClasses('ghost', 'sm')} aria-label={`${EPK_COPY.download} ${photo.fileName}`}>
                        <Download size={ICON_SIZE.button} />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(pressAssets.length > 0 || logo) && (
          <section>
            <SectionHeading>{EPK_COPY.pressAssetsHeading}</SectionHeading>
            <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
              {[...(logo ? [logo] : []), ...pressAssets].map((asset) => (
                <li key={asset.id} className="flex items-center gap-4 p-4">
                  <FileText size={ICON_SIZE.nav} className="shrink-0 text-purple" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{asset.caption ?? asset.fileName}</p>
                    <p className="text-xs text-fg-subtle">
                      {MEDIA_COPY.kindLabels[asset.kind]}
                      {' · '}
                      {formatBytes(asset.sizeBytes)}
                    </p>
                  </div>
                  {asset.downloadUrl && (
                    <a href={asset.downloadUrl} className={buttonClasses('secondary', 'sm')}>
                      <Download size={ICON_SIZE.button} />
                      {EPK_COPY.download}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {profile.contactEmail && (
          <section>
            <SectionHeading>{EPK_COPY.contactHeading}</SectionHeading>
            <a href={`mailto:${profile.contactEmail}`} className={buttonClasses('primary', 'lg')}>
              <Mail size={ICON_SIZE.button} />
              {profile.contactEmail}
            </a>
          </section>
        )}
      </main>

      <footer className="mt-20 flex flex-col items-center gap-3 border-t border-line pt-8 sm:flex-row sm:justify-between">
        <Wordmark className="text-sm" />
        <MadeByCredit />
      </footer>
    </div>
  );
}
