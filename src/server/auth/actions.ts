'use server';

import { AuthError } from 'next-auth';
import { redirect } from 'next/navigation';
import { AUTH_PROVIDER_IDS, AUTH_ROUTES } from '@config/auth';
import { DEFAULT_ROUTE } from '@config/navigation';
import { signIn, signOut } from '@/auth';

// Auth.js signals success by throwing a Next.js redirect, which must propagate.
// Only AuthErrors are caught, and turned into a redirect back to the sign-in page.
async function signInWith(provider: string, formData?: FormData) {
  try {
    if (formData) {
      formData.set('redirectTo', DEFAULT_ROUTE);
      await signIn(provider, formData);
    } else {
      await signIn(provider, { redirectTo: DEFAULT_ROUTE });
    }
  } catch (error) {
    if (error instanceof AuthError) {
      redirect(`${AUTH_ROUTES.signIn}?error=${encodeURIComponent(error.type)}`);
    }
    throw error;
  }
}

export async function signInWithGoogleAction() {
  await signInWith(AUTH_PROVIDER_IDS.google);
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
