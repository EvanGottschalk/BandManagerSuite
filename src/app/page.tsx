import { redirect } from 'next/navigation';
import { DEFAULT_ROUTE } from '@config/navigation';

// "/" has no content of its own. The app layout handles sign-in and onboarding redirects.
export default function Home() {
  redirect(DEFAULT_ROUTE);
}
