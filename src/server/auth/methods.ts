// Which sign-in methods are available, based on environment variables (see .env.example).

export type AuthMethods = {
  google: boolean;
  email: boolean;
  dev: boolean;
};

/** Developer login is never available in production builds, whatever AUTH_DEV_LOGIN says. */
export function isDevLoginEnabled(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.AUTH_DEV_LOGIN === 'true';
}

export function getAuthMethods(): AuthMethods {
  return {
    google: Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
    email: Boolean(process.env.AUTH_RESEND_KEY),
    dev: isDevLoginEnabled(),
  };
}
