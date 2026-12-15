'use client';

import { UserPlus } from 'lucide-react';
import { useState, useTransition } from 'react';
import { SOCIAL_ANALYTICS_COPY, SOCIAL_COPY } from '@config/copy';
import { SOCIAL_PLATFORMS, type SocialPlatformId } from '@config/social';
import { ICON_SIZE } from '@config/ui_config';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { useHydrated } from '@/lib/client/useHydrated';
import { localDay } from '@/lib/social/schedule';
import { setFollowersAction } from '@/server/social/actions';

/** "Update followers": enter a platform's follower count by hand (for accounts not connected). */
export function FollowersDialog({ bandId, now }: { bandId: string; now: string }) {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<SocialPlatformId>(SOCIAL_PLATFORMS[0]!.id);
  const [followers, setFollowers] = useState('');
  const [dateEdit, setDateEdit] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const date = dateEdit ?? (hydrated ? localDay(new Date(now)) : now.slice(0, 10));

  function save() {
    setMsg(null);
    startTransition(async () => {
      const result = await setFollowersAction(bandId, { platform, followers: Number(followers), date });
      if (result.ok) {
        setMsg({ tone: 'success', text: SOCIAL_ANALYTICS_COPY.followersSaved });
        setFollowers('');
      } else setMsg({ tone: 'danger', text: result.error });
    });
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <UserPlus size={ICON_SIZE.button} />
        {SOCIAL_ANALYTICS_COPY.updateFollowers}
      </Button>
      <Modal
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setMsg(null);
        }}
        title={SOCIAL_ANALYTICS_COPY.followersDialog}
        description={SOCIAL_ANALYTICS_COPY.followersDialogBody}
      >
        <div className="flex flex-col gap-4" aria-busy={pending || undefined}>
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          <SelectField
            label={SOCIAL_COPY.platform}
            value={platform}
            onChange={(e) => setPlatform(e.target.value as SocialPlatformId)}
            options={SOCIAL_PLATFORMS.map((p) => ({ value: p.id, label: p.label }))}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={SOCIAL_ANALYTICS_COPY.followerCount}
              type="number"
              min={0}
              inputMode="numeric"
              value={followers}
              onChange={(e) => setFollowers(e.target.value)}
            />
            <TextField label={SOCIAL_ANALYTICS_COPY.date} type="date" value={date} onChange={(e) => setDateEdit(e.target.value)} />
          </div>
          <Button onClick={save} disabled={pending || followers.trim() === ''} className="self-end">
            {SOCIAL_ANALYTICS_COPY.saveFollowers}
          </Button>
        </div>
      </Modal>
    </>
  );
}
