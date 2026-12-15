import { AccountView } from '@/components/settings/AccountView';
import { getBandContext } from '@/server/auth/session';
import { loadAccount } from '@/server/settings/queries';

/** Settings → Account. */
export default async function SettingsAccountPage() {
  const { user } = await getBandContext();
  const account = await loadAccount(user.id);
  return <AccountView name={user.name ?? ''} email={user.email} account={account} />;
}
