import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SIGN_IN_COPY } from '@config/copy';
import { DEFAULT_ROUTE } from '@config/navigation';
import { DEMO_USER } from '@config/demo_data';
import { SIGN_IN_NEXT_PARAM } from '@config/settings';
import { safeNextPath } from '@/lib/settings';
import { CenteredFrame } from '@/components/brand/CenteredFrame';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TextField } from '@/components/ui/TextField';
import {
  signInAsDeveloperAction,
  signInWithEmailAction,
  signInWithGoogleAction,
} from '@/server/auth/actions';
import { getAuthMethods } from '@/server/auth/methods';
import { getCurrentUser } from '@/server/auth/session';

export const metadata: Metadata = { title: SIGN_IN_COPY.title };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  // Where to land after signing in (an invite link); only paths on this site.
  const next = safeNextPath(params[SIGN_IN_NEXT_PARAM]);
  if (await getCurrentUser()) redirect(next ?? DEFAULT_ROUTE);

  const error = params.error;
  const methods = getAuthMethods();
  const anyMethod = methods.google || methods.email || methods.dev;
  const nextField = next ? <input type="hidden" name={SIGN_IN_NEXT_PARAM} value={next} /> : null;

  return (
    <CenteredFrame>
      <Card className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight italic">{SIGN_IN_COPY.title}</h1>
          <p className="mt-1 text-sm text-fg-muted">{SIGN_IN_COPY.subtitle}</p>
        </div>

        {error && (
          <p role="alert" className="rounded-control bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
            {SIGN_IN_COPY.error}
          </p>
        )}

        {methods.google && (
          <form action={signInWithGoogleAction}>
            {nextField}
            <Button type="submit" variant="secondary" size="lg" className="w-full">
              {SIGN_IN_COPY.googleButton}
            </Button>
          </form>
        )}

        {methods.google && methods.email && <Divider />}

        {methods.email && (
          <form action={signInWithEmailAction} className="flex flex-col gap-3">
            {nextField}
            <TextField
              name="email"
              type="email"
              required
              autoComplete="email"
              label={SIGN_IN_COPY.emailLabel}
              placeholder={SIGN_IN_COPY.emailPlaceholder}
            />
            <Button type="submit" size="lg" className="w-full">
              {SIGN_IN_COPY.emailButton}
            </Button>
          </form>
        )}

        {methods.dev && (
          <form
            action={signInAsDeveloperAction}
            className="flex flex-col gap-3 rounded-control border border-dashed border-line p-4"
          >
            {nextField}
            <div>
              <p className="text-sm font-semibold">{SIGN_IN_COPY.devTitle}</p>
              <p className="mt-0.5 text-xs text-fg-subtle">{SIGN_IN_COPY.devHint}</p>
            </div>
            <TextField
              name="email"
              type="email"
              required
              label={SIGN_IN_COPY.emailLabel}
              defaultValue={DEMO_USER.email}
            />
            <Button type="submit" variant="secondary" className="w-full">
              {SIGN_IN_COPY.devButton}
            </Button>
          </form>
        )}

        {!anyMethod && <p className="text-sm text-fg-muted">{SIGN_IN_COPY.noMethods}</p>}
      </Card>
    </CenteredFrame>
  );
}

function Divider() {
  return (
    <div className="flex items-center gap-3 text-xs text-fg-subtle uppercase">
      <span className="h-px flex-1 bg-line" />
      {SIGN_IN_COPY.divider}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}
