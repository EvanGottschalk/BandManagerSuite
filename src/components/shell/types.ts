import type { ThemePreference } from '@config/theme';
import type { MembershipRole } from '@/generated/prisma/enums';

/** Plain data passed from the (server) app layout into client shell components. */
export type ShellBand = {
  id: string;
  name: string;
  role: MembershipRole;
};

export type ShellUser = {
  name: string | null;
  email: string | null;
};

export type ShellProps = {
  user: ShellUser;
  bands: ShellBand[];
  activeBandId: string;
  themePreference: ThemePreference;
  sidebarCollapsed: boolean;
};
