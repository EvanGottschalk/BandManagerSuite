import { FINANCE_IMPORT_COPY, FORM_COPY } from '@config/copy';
import { FINANCE_IMPORT_PRESET_IDS } from '@config/finance';
import { STAT_SOURCES } from '@config/music';
import { ImportHistory } from '@/components/music/ImportHistory';
import { ImportWizard } from '@/components/music/ImportWizard';
import { Notice } from '@/components/ui/Notice';
import { formatDateTime } from '@/lib/format';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { listImports, listTrackOptions } from '@/server/music/queries';

/** Costs & Revenue → Import: royalty and sales reports become revenue entries (shared with Music → Import). */
export default async function FinanceImportPage() {
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const [tracks, imports] = await Promise.all([listTrackOptions(band.id), listImports(band.id)]);

  return (
    <div className="flex flex-col gap-8">
      {readOnly ? (
        <Notice tone="info">{FORM_COPY.readOnly}</Notice>
      ) : (
        <ImportWizard
          key={band.id}
          bandId={band.id}
          tracks={tracks}
          defaultTargets={{ stats: false, ledger: true }}
          presetIds={FINANCE_IMPORT_PRESET_IDS}
          heading={FINANCE_IMPORT_COPY.heading}
          description={FINANCE_IMPORT_COPY.description}
        />
      )}
      <ImportHistory
        bandId={band.id}
        readOnly={readOnly}
        imports={imports.map((i) => ({
          id: i.id,
          source: STAT_SOURCES[i.source].label,
          fileName: i.fileName,
          rows: i.rowsImported,
          entries: i.transactionsImported,
          when: formatDateTime(i.createdAt),
          by: i.createdBy?.name ?? i.createdBy?.email ?? null,
        }))}
      />
    </div>
  );
}
