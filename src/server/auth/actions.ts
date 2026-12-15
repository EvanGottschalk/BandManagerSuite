'use server';

import { AuthError } from 'next-auth';
import { redirect } from 'next/navigation';
import { AUTH_PROVIDER_IDS, AUTH_ROUTES } from '@config/auth';
import { DEFAULT_ROUTE } from '@config/navigation';
import { SIGN_IN_NEXT_PARAM } from '@config/settings';
import { safeNextPath } from '@/lib/settings';
import { signIn, signOut } from '@/auth';

// Auth.js signals success by throwing a Next.js redirect, which must propagate.
// Only AuthErrors are caught, and turned into a redirect back to the sign-in page.
// Every form may carry a `next` field (a path on this site, e.g. an invite link) to land on afterwards.
async function signInWith(provider: string, formData: FormData) {
  const next = safeNextPath(formData.get(SIGN_IN_NEXT_PARAM));
  formData.delete(SIGN_IN_NEXT_PARAM);
  formData.set('redirectTo', next ?? DEFAULT_ROUTE);
  try {
    await signIn(provider, formData);
  } catch (error) {
    if (error instanceof AuthError) {
      const params = new URLSearchParams({ error: error.type, ...(next ? { [SIGN_IN_NEXT_PARAM]: next } : {}) });
      redirect(`${AUTH_ROUTES.signIn}?${params}`);
    }
    throw error;
  }
}

export async function signInWithGoogleAction(formData: FormData) {
  await signInWith(AUTH_PROVIDER_IDS.google, formData);
}

export async function signInWithEmailAction(formData: FormData) {
  await signInWith(AUTH_PROVIDER_IDS.email, formData);
}

export async function signInAsDeveloperAction(formData: FormData) {
  await signInWith(AUTH_PROVIDER_IDS.dev, formData);
}

export async function signOutAction() {
  await signOut({ redirectTo: AUTH_ROUTES.signIn });
}
