import { PrismaAdapter } from '@auth/prisma-adapter';
import NextAuth from 'next-auth';
import type { Provider } from 'next-auth/providers';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import Resend from 'next-auth/providers/resend';
import { z } from 'zod';
import { AUTH_EMAIL_FROM, AUTH_PROVIDER_IDS, AUTH_ROUTES } from '@config/auth';
import { getAuthMethods } from '@/server/auth/methods';
import { prisma } from '@/server/db/client';

const devLoginSchema = z.object({ email: z.email() });

function buildProviders(): Provider[] {
  const methods = getAuthMethods();
  const providers: Provider[] = [];

  // Reads AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET.
  if (methods.google) providers.push(Google);

  // Magic-link email. Reads AUTH_RESEND_KEY.
  if (methods.email) providers.push(Resend({ from: AUTH_EMAIL_FROM }));

  // Local-development login: any email, no password. Creates the user if needed.
  if (methods.dev) {
    providers.push(
      Credentials({
        id: AUTH_PROVIDER_IDS.dev,
        credentials: { email: {} },
        async authorize(credentials) {
          const parsed = devLoginSchema.safeParse(credentials);
          if (!parsed.success) return null;
          const { email } = parsed.data;
          const user = await prisma.user.upsert({
            where: { email },
            update: {},
            create: { email, name: email.split('@')[0] },
          });
          return { id: user.id, email: user.email, name: user.name, image: user.image };
        },
      }),
    );
  }

  return providers;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  // JWT sessions: required by the Credentials (dev login) provider, and avoid a DB hit per request.
  // Users, OAuth accounts, and magic-link tokens are still stored through the adapter.
  session: { strategy: 'jwt' },
  pages: {
    signIn: AUTH_ROUTES.signIn,
    error: AUTH_ROUTES.signIn,
    verifyRequest: AUTH_ROUTES.checkEmail,
  },
  providers: buildProviders(),
  callbacks: {
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
