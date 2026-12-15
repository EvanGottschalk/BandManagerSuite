import { Download } from 'lucide-react';
import { DATA_COPY } from '@config/copy';
import { EXPORT_FILES, EXPORT_ROUTE } from '@config/settings';
import { ICON_SIZE } from '@config/ui_config';
import { SettingsCard } from '@/components/settings/SettingsCard';
import { buttonClasses } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';

/** Settings → Data: download the band's data. */
export default async function SettingsDataPage() {
  const { band, activeMembership } = await getBandContext();
  const allowed = roleAtLeast(activeMembership.role, 'member');
  return (
    <SettingsCard title={DATA_COPY.exportTitle} description={DATA_COPY.exportBody}>
      {!allowed && <Notice tone="info">{DATA_COPY.viewerNote}</Notice>}
      <ul className="flex flex-col divide-y divide-line">
        {EXPORT_FILES.map((file) => {
          const copy = DATA_COPY.files[file.id]!;
          const href = `${EXPORT_ROUTE}?${new URLSearchParams({ bandId: band.id, file: file.id })}`;
          return (
            <li key={file.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-medium">{copy.label}</p>
                <p className="text-sm text-fg-muted">{copy.hint}</p>
              </div>
              {allowed && (
                <a href={href} download className={buttonClasses('secondary', 'sm')} aria-label={`${DATA_COPY.download} ${copy.label}`}>
                  <Download size={ICON_SIZE.button} aria-hidden />
                  {DATA_COPY.download}
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-fg-subtle">{DATA_COPY.mediaNote}</p>
      <p className="text-sm text-fg-subtle">{DATA_COPY.secretsNote}</p>
    </SettingsCard>
  );
}
