'use client';

import { useState, useTransition } from 'react';
import { SOCIAL_METRICS_COPY } from '@config/copy';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { logMetricsAction } from '@/server/social/actions';
import type { PostDetail } from '@/server/social/queries';

const FIELDS = ['views', 'likes', 'comments', 'shares', 'saves'] as const;
type Field = (typeof FIELDS)[number];
const show = (n: number | null) => (n === null ? '–' : n.toLocaleString());

/** A posted post's numbers: the history, and a form to log today's totals by hand. */
export function MetricsPanel({ bandId, post, readOnly }: { bandId: string; post: PostDetail; readOnly: boolean }) {
  const [values, setValues] = useState<Record<Field, string>>({ views: '', likes: '', comments: '', shares: '', saves: '' });
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const synced = post.postedVia === 'api' && post.connected;

  function save() {
    setMsg(null);
    const parsed = Object.fromEntries(FIELDS.map((f) => [f, values[f].trim() === '' ? null : Number(values[f])]));
    startTransition(async () => {
      const result = await logMetricsAction(bandId, post.id, parsed);
      if (result.ok) {
        setMsg({ tone: 'success', text: SOCIAL_METRICS_COPY.saved });
        setOpen(false);
        setValues({ views: '', likes: '', comments: '', shares: '', saves: '' });
      } else setMsg({ tone: 'danger', text: result.error });
    });
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold italic tracking-tight">{SOCIAL_METRICS_COPY.heading}</h2>
        {synced && <span className="text-xs text-fg-muted">{SOCIAL_METRICS_COPY.synced}</span>}
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {post.metrics.length === 0 ? (
        <p className="text-sm text-fg-muted">{SOCIAL_METRICS_COPY.none}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-left text-xs text-fg-muted">
                <th className="py-1 pr-3 font-medium">{SOCIAL_METRICS_COPY.date}</th>
                <th className="py-1 pr-3 text-right font-medium">{SOCIAL_METRICS_COPY.fields.views}</th>
                <th className="py-1 pr-3 text-right font-medium">{SOCIAL_METRICS_COPY.engagement}</th>
              </tr>
            </thead>
            <tbody>
              {post.metrics.map((m) => (
                <tr key={m.date} className="border-t border-line" title={SOCIAL_METRICS_COPY.source[m.source]}>
                  <td className="py-1.5 pr-3">{m.date}</td>
                  <td className="py-1.5 pr-3 text-right">{show(m.views)}</td>
                  <td className="py-1.5 pr-3 text-right">{m.engagement.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {post.metrics[0] && (
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              {FIELDS.map((f) => (
                <div key={f} className="flex justify-between gap-2">
                  <dt className="text-fg-muted">{SOCIAL_METRICS_COPY.fields[f]}</dt>
                  <dd className="tabular-nums">{show(post.metrics[0]![f])}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
      {!readOnly &&
        (open ? (
          <div className="flex flex-col gap-3 border-t border-line pt-3">
            <p className="text-xs text-fg-muted">{SOCIAL_METRICS_COPY.logHint}</p>
            <div className="grid grid-cols-2 gap-3">
              {FIELDS.map((f) => (
                <TextField
                  key={f}
                  label={SOCIAL_METRICS_COPY.fields[f]}
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={values[f]}
                  onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))}
                />
              ))}
            </div>
            <Button onClick={save} disabled={pending} className="self-start">
              {SOCIAL_METRICS_COPY.save}
            </Button>
          </div>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)} className="self-start">
            {SOCIAL_METRICS_COPY.log}
          </Button>
        ))}
    </Card>
  );
}
