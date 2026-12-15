'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { AI_MONTHLY_TOKEN_BUDGET_PER_BAND } from '@config/ai';
import { AI_SETTINGS_COPY as C, SETTINGS_COPY } from '@config/copy';
import { AI_PREFERENCE_LIMITS, AI_TONES } from '@config/settings';
import type { MembershipRole } from '@/generated/prisma/enums';
import { UsageMeter } from '@/components/manager/UsageMeter';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { cn } from '@/lib/cn';
import { formatCompact, formatMonth, formatNumber } from '@/lib/format';
import { saveAiVoiceAction, setBudgetAction } from '@/server/settings/actions';
import type { AiSettings } from '@/server/settings/queries';
import { SettingsCard } from './SettingsCard';

type Status = { tone: 'success' | 'danger'; text: string } | null;
const PERCENT = 100;

/** Settings → AI: the band's writing voice, the monthly allowance (owners), and where it went. */
export function AiSettingsView({ bandId, role, settings }: { bandId: string; role: MembershipRole; settings: AiSettings }) {
  const canEdit = role !== 'viewer';
  const owner = role === 'owner';
  return (
    <>
      <VoiceCard bandId={bandId} canEdit={canEdit} tone={settings.tone} notes={settings.voiceNotes ?? ''} />
      <BudgetCard bandId={bandId} owner={owner} settings={settings} />
      <UsageCard settings={settings} />
    </>
  );
}

function VoiceCard({ bandId, canEdit, tone, notes }: { bandId: string; canEdit: boolean; tone: string | null; notes: string }) {
  const [toneDraft, setToneDraft] = useState(tone ?? '');
  const [notesDraft, setNotesDraft] = useState(notes);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<Status>(null);

  function save(event: FormEvent) {
    event.preventDefault();
    setStatus(null);
    startTransition(async () => {
      const result = await saveAiVoiceAction(bandId, { tone: toneDraft || null, voiceNotes: notesDraft });
      setStatus(result.ok ? { tone: 'success', text: C.saved } : { tone: 'danger', text: result.error });
    });
  }

  const options = [{ id: '', label: C.toneNone, prompt: '' }, ...AI_TONES];
  return (
    <SettingsCard title={C.voiceTitle} description={C.voiceBody}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <fieldset disabled={!canEdit} className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{C.toneLabel}</legend>
          <div className="flex flex-wrap gap-2">
            {options.map((t) => {
              const selected = toneDraft === t.id;
              return (
                <label
                  key={t.id || 'none'}
                  title={t.prompt || undefined}
                  className={cn(
                    'inline-flex h-9 cursor-pointer items-center rounded-full border-brand px-4 text-sm font-medium transition-colors',
                    'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-purple',
                    selected ? 'border-purple/45 bg-purple-soft text-fg' : 'border-line text-fg-muted hover:bg-surface-hover',
                  )}
                >
                  <input type="radio" name="tone" value={t.id} checked={selected} onChange={() => setToneDraft(t.id)} className="sr-only" />
                  {t.label}
                </label>
              );
            })}
          </div>
          {toneDraft && <p className="text-sm text-fg-subtle">{AI_TONES.find((t) => t.id === toneDraft)?.prompt}</p>}
        </fieldset>
        <TextArea
          label={C.notesLabel}
          hint={canEdit ? C.notesHint : SETTINGS_COPY.readOnlyOwner}
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          placeholder={C.notesPlaceholder}
          maxLength={AI_PREFERENCE_LIMITS.voiceNotesMaxLength}
          rows={3}
          disabled={!canEdit}
        />
        {status && <Notice tone={status.tone}>{status.text}</Notice>}
        {canEdit && (
          <Button type="submit" className="self-start" disabled={pending}>
            {pending ? C.saving : C.save}
          </Button>
        )}
      </form>
    </SettingsCard>
  );
}

function BudgetCard({ bandId, owner, settings }: { bandId: string; owner: boolean; settings: AiSettings }) {
  const router = useRouter();
  const { status } = settings;
  const [draft, setDraft] = useState(String(status.budget));
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<Status>(null);

  function save(tokens: number | null) {
    setMessage(null);
    startTransition(async () => {
      const result = await setBudgetAction(bandId, tokens);
      if (!result.ok) setMessage({ tone: 'danger', text: result.error });
      else {
        setMessage({ tone: 'success', text: C.saved });
        if (tokens === null) setDraft(String(AI_MONTHLY_TOKEN_BUDGET_PER_BAND));
        router.refresh();
      }
    });
  }

  return (
    <SettingsCard title={C.budgetTitle} description={C.budgetBody}>
      <div className="-mx-2">
        <UsageMeter ratio={status.ratio} low={status.low} exhausted={status.exhausted} />
      </div>
      <p className="text-sm text-fg-muted">{C.budgetUsed(formatNumber(status.used), formatNumber(status.budget))}</p>
      {owner ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(Number(draft));
          }}
          className="flex flex-col gap-3"
        >
          <TextField
            label={C.budgetLabel}
            type="number"
            inputMode="numeric"
            min={AI_PREFERENCE_LIMITS.budgetMin}
            max={AI_MONTHLY_TOKEN_BUDGET_PER_BAND}
            step={AI_PREFERENCE_LIMITS.budgetStep}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            hint={C.budgetHint(formatNumber(AI_PREFERENCE_LIMITS.budgetMin), formatNumber(AI_MONTHLY_TOKEN_BUDGET_PER_BAND))}
            className="max-w-xs"
          />
          {message && <Notice tone={message.tone}>{message.text}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {C.budgetSave}
            </Button>
            {settings.customBudget !== null && (
              <Button variant="ghost" disabled={pending} onClick={() => save(null)}>
                {C.budgetDefault}
              </Button>
            )}
          </div>
          {settings.customBudget === null && <p className="text-sm text-fg-subtle">{C.budgetIsDefault}</p>}
        </form>
      ) : (
        <p className="text-sm text-fg-subtle">{SETTINGS_COPY.readOnlyOwner}</p>
      )}
    </SettingsCard>
  );
}

/** One horizontal bar per row, scaled to the largest; the number sits beside it. */
function BarList({ label, rows }: { label: string; rows: { key: string; name: string; tokens: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.tokens));
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">{label}</h3>
      <ul className="flex flex-col gap-2.5">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
            <span className="truncate text-fg-muted">{r.name}</span>
            <span className="h-2 overflow-hidden rounded-full bg-surface-raised" aria-hidden>
              <span className="block h-full rounded-full bg-purple" style={{ width: `${(r.tokens / max) * PERCENT}%` }} />
            </span>
            <span className="tabular-nums">{formatCompact(r.tokens)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function UsageCard({ settings }: { settings: AiSettings }) {
  const used = settings.byTask.some((t) => t.tokens > 0);
  return (
    <SettingsCard title={C.usageTitle}>
      {used ? (
        <div className="grid gap-6 sm:grid-cols-2">
          <BarList label={C.byFeature} rows={settings.byTask.map((t) => ({ key: t.task, name: C.tasks[t.task] ?? t.task, tokens: t.tokens }))} />
          <BarList
            label={C.byPerson}
            rows={settings.byPerson.map((p, i) => ({ key: `${p.name}-${i}`, name: p.name ?? C.unknownPerson, tokens: p.tokens }))}
          />
        </div>
      ) : (
        <p className="text-sm text-fg-muted">{C.noUsage}</p>
      )}
      <div>
        <h3 className="mb-2 text-sm font-semibold">{C.historyTitle}</h3>
        <table className="w-full max-w-sm text-sm">
          <thead>
            <tr className="text-left text-fg-subtle">
              <th scope="col" className="py-1 font-medium">
                {C.historyMonth}
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                {C.historyTokens}
              </th>
            </tr>
          </thead>
          <tbody>
            {settings.months.map((m) => (
              <tr key={m.month} className="border-t border-line">
                <td className="py-1.5">{formatMonth(m.month, 'long')}</td>
                <td className="py-1.5 text-right tabular-nums">{formatNumber(m.tokens)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SettingsCard>
  );
}
