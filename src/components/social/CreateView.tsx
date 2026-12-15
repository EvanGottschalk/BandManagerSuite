'use client';

import { FilePlus2, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { SOCIAL_CREATE_COPY } from '@config/copy';
import { MEDIA_LIBRARY_ROUTE } from '@config/band_profile';
import {
  SOCIAL_GOALS,
  SOCIAL_LIMITS,
  SOCIAL_PLATFORMS,
  SOCIAL_POST_ROUTE_PREFIX,
  SOCIAL_POSTS_PARAMS,
  SOCIAL_ROUTE_PREFIX,
  SOCIAL_TONES,
  type SocialGoalId,
  type SocialPlatformId,
  type SocialToneId,
} from '@config/social';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { cn } from '@/lib/cn';
import { useHydrated } from '@/lib/client/useHydrated';
import { localDay, shiftDay, spreadSlots } from '@/lib/social/schedule';
import { createBlankPostAction, generatePostsAction } from '@/server/social/actions';
import type { LinkOptions } from '@/server/social/queries';
import { PlatformDot } from './PlatformBadge';

type Props = {
  bandId: string;
  readOnly: boolean;
  links: LinkOptions;
  connected: SocialPlatformId[];
  mediaCount: number;
  initial: { goal: SocialGoalId | null; releaseId: string | null; gigId: string | null };
  now: string;
};

const counts = Array.from({ length: SOCIAL_LIMITS.perPlatformMax }, (_, i) => String(i + 1));

/** Social → Create: the batch generator, plus a blank post. */
export function CreateView({ bandId, readOnly, links, connected, mediaCount, initial, now }: Props) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [goal, setGoal] = useState<SocialGoalId>(initial.goal ?? (initial.gigId ? 'gig_promo' : initial.releaseId ? 'release_hype' : 'behind_scenes'));
  const [releaseId, setReleaseId] = useState(initial.releaseId ?? '');
  const [gigId, setGigId] = useState(initial.gigId ?? '');
  const [platforms, setPlatforms] = useState<Partial<Record<SocialPlatformId, number>>>(() =>
    Object.fromEntries((connected.length ? connected : ['instagram']).map((p) => [p, SOCIAL_LIMITS.perPlatformDefault])),
  );
  const [tone, setTone] = useState<SocialToneId>('warm');
  const [notes, setNotes] = useState('');
  const [planDates, setPlanDates] = useState(true);
  const [startEdit, setStartEdit] = useState<string | null>(null);
  const [days, setDays] = useState(String(SOCIAL_LIMITS.spreadDaysDefault));
  const [blankPlatform, setBlankPlatform] = useState<SocialPlatformId>(connected[0] ?? 'instagram');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const start = startEdit ?? (hydrated ? shiftDay(localDay(new Date(now)), 1) : '');
  const needs = SOCIAL_GOALS.find((g) => g.id === goal)?.needs ?? null;
  const chosen = SOCIAL_PLATFORMS.filter((p) => platforms[p.id]);
  const total = chosen.reduce((s, p) => s + (platforms[p.id] ?? 0), 0);

  function togglePlatform(id: SocialPlatformId) {
    setPlatforms((current) => {
      const next = { ...current };
      if (next[id]) delete next[id];
      else next[id] = SOCIAL_LIMITS.perPlatformDefault;
      return next;
    });
  }

  function generate() {
    setError(null);
    if (!chosen.length) return setError(SOCIAL_CREATE_COPY.needPlatform);
    if ((needs === 'release' && !releaseId) || (needs === 'gig' && !gigId)) return setError(SOCIAL_CREATE_COPY.needLink);
    const spread = Math.min(SOCIAL_LIMITS.spreadDaysMax, Math.max(1, Number(days) || 1));
    const slots =
      planDates && start
        ? Object.fromEntries(chosen.map((p) => [p.id, spreadSlots(start, spread, platforms[p.id]!, p.bestHour).map((d) => d.toISOString())]))
        : {};
    startTransition(async () => {
      const result = await generatePostsAction(bandId, {
        goal,
        releaseId: needs === 'release' ? releaseId : null,
        gigId: needs === 'gig' ? gigId : null,
        platforms: chosen.map((p) => ({ id: p.id, count: platforms[p.id]! })),
        tone,
        notes,
        slots,
      });
      if (result.ok) router.push(`${SOCIAL_ROUTE_PREFIX}?${SOCIAL_POSTS_PARAMS.batch}=${result.batchId}`);
      else setError(result.error);
    });
  }

  function blank() {
    setError(null);
    startTransition(async () => {
      const result = await createBlankPostAction(bandId, blankPlatform);
      if (result.ok) router.push(`${SOCIAL_POST_ROUTE_PREFIX}/${result.id}`);
      else setError(result.error);
    });
  }

  if (readOnly) return <Notice tone="info">{SOCIAL_CREATE_COPY.readOnly}</Notice>;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]" aria-busy={pending || undefined}>
      <Card className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold italic tracking-tight">{SOCIAL_CREATE_COPY.heading}</h2>
          <p className="mt-1 text-sm text-fg-muted">{SOCIAL_CREATE_COPY.intro}</p>
        </div>
        {error && <Notice tone="danger">{error}</Notice>}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{SOCIAL_CREATE_COPY.goal}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {SOCIAL_GOALS.map((g) => (
              <label
                key={g.id}
                className={cn(
                  'flex cursor-pointer flex-col gap-0.5 rounded-control border px-3 py-2.5 text-sm has-focus-visible:outline-2 has-focus-visible:outline-purple',
                  goal === g.id ? 'border-purple bg-purple-soft' : 'border-line hover:bg-surface-hover',
                )}
              >
                <input type="radio" name="goal" value={g.id} checked={goal === g.id} onChange={() => setGoal(g.id)} className="sr-only" />
                <span className="font-medium">{g.label}</span>
                <span className="text-xs text-fg-muted">{g.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {needs === 'release' &&
          (links.releases.length ? (
            <SelectField
              label={SOCIAL_CREATE_COPY.release}
              value={releaseId}
              onChange={(e) => setReleaseId(e.target.value)}
              options={[{ value: '', label: SOCIAL_CREATE_COPY.chooseRelease }, ...links.releases.map((r) => ({ value: r.id, label: r.date ? `${r.label} (${r.date})` : r.label }))]}
            />
          ) : (
            <Notice tone="info">{SOCIAL_CREATE_COPY.noReleases}</Notice>
          ))}
        {needs === 'gig' &&
          (links.gigs.length ? (
            <SelectField
              label={SOCIAL_CREATE_COPY.gig}
              value={gigId}
              onChange={(e) => setGigId(e.target.value)}
              options={[{ value: '', label: SOCIAL_CREATE_COPY.chooseGig }, ...links.gigs.map((g) => ({ value: g.id, label: `${g.label} (${g.date})` }))]}
            />
          ) : (
            <Notice tone="info">{SOCIAL_CREATE_COPY.noGigs}</Notice>
          ))}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{SOCIAL_CREATE_COPY.platforms}</legend>
          <ul className="flex flex-col gap-2">
            {SOCIAL_PLATFORMS.map((p) => {
              const on = Boolean(platforms[p.id]);
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line px-3 py-2">
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                    <input type="checkbox" checked={on} onChange={() => togglePlatform(p.id)} className="size-4 accent-purple" />
                    <PlatformDot platform={p.id} />
                    {p.label}
                  </label>
                  {on && (
                    <SelectField
                      label={`${SOCIAL_CREATE_COPY.perPlatform}: ${p.label}`}
                      hideLabel
                      value={String(platforms[p.id])}
                      onChange={(e) => setPlatforms((c) => ({ ...c, [p.id]: Number(e.target.value) }))}
                      options={counts.map((n) => ({ value: n, label: n }))}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-fg-muted">{SOCIAL_CREATE_COPY.total(total)}</p>
        </fieldset>

        <SelectField
          label={SOCIAL_CREATE_COPY.tone}
          value={tone}
          onChange={(e) => setTone(e.target.value as SocialToneId)}
          options={SOCIAL_TONES.map((t) => ({ value: t.id, label: t.label }))}
        />
        <TextArea
          label={SOCIAL_CREATE_COPY.notes}
          placeholder={SOCIAL_CREATE_COPY.notesPlaceholder}
          value={notes}
          maxLength={SOCIAL_LIMITS.notesMaxLength}
          rows={3}
          onChange={(e) => setNotes(e.target.value)}
        />

        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">{SOCIAL_CREATE_COPY.plan}</legend>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={planDates} onChange={(e) => setPlanDates(e.target.checked)} className="size-4 accent-purple" />
            {SOCIAL_CREATE_COPY.plan}
          </label>
          {planDates && (
            <>
              <p className="text-xs text-fg-muted">{SOCIAL_CREATE_COPY.planHint}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label={SOCIAL_CREATE_COPY.start} type="date" value={start} onChange={(e) => setStartEdit(e.target.value)} />
                <TextField
                  label={SOCIAL_CREATE_COPY.days}
                  type="number"
                  min={1}
                  max={SOCIAL_LIMITS.spreadDaysMax}
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                />
              </div>
            </>
          )}
        </fieldset>

        <div className="flex flex-col gap-2">
          <Button onClick={generate} disabled={pending} className="self-start">
            {pending ? (
              <ThreeDotLoader className="text-on-purple" label={SOCIAL_CREATE_COPY.generating} />
            ) : (
              <>
                <Sparkles size={ICON_SIZE.button} />
                {SOCIAL_CREATE_COPY.generate}
              </>
            )}
          </Button>
          {pending && <p className="text-sm text-fg-muted">{SOCIAL_CREATE_COPY.generating}</p>}
        </div>
      </Card>

      <aside className="flex flex-col gap-5">
        <Card className="flex flex-col gap-3">
          <p className="text-sm text-fg-muted">{mediaCount ? SOCIAL_CREATE_COPY.mediaCount(mediaCount) : SOCIAL_CREATE_COPY.noMedia}</p>
          <Link href={MEDIA_LIBRARY_ROUTE}className={buttonClasses('secondary', 'sm', 'self-start')}>
            {SOCIAL_CREATE_COPY.addMedia}
          </Link>
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="font-semibold">{SOCIAL_CREATE_COPY.blankHeading}</h2>
          <SelectField
            label={SOCIAL_CREATE_COPY.platforms}
            hideLabel
            value={blankPlatform}
            onChange={(e) => setBlankPlatform(e.target.value as SocialPlatformId)}
            options={SOCIAL_PLATFORMS.map((p) => ({ value: p.id, label: p.label }))}
          />
          <Button variant="secondary" onClick={blank} disabled={pending} className="self-start">
            <FilePlus2 size={ICON_SIZE.button} />
            {SOCIAL_CREATE_COPY.blank}
          </Button>
        </Card>
      </aside>
    </div>
  );
}
