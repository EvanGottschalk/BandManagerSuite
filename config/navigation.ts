// App sections: the single source of truth for the sidebar, the mobile tab bar,
// page titles, and the placeholder content shown before a section is built.
// Order in NAV_SECTIONS = order in the sidebar.
import {
  Bot,
  CalendarDays,
  ChartLine,
  Ellipsis,
  Megaphone,
  Music,
  Settings,
  Share2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

export type NavSectionId =
  | 'profile'
  | 'manager'
  | 'music'
  | 'gigs'
  | 'direct'
  | 'social'
  | 'finance'
  | 'settings';

export type NavSection = {
  id: NavSectionId;
  label: string; // Sidebar label + page title
  shortLabel: string; // Mobile tab bar label
  href: string;
  icon: LucideIcon;
  group: 'main' | 'footer'; // 'footer' items sit at the bottom of the sidebar
  mobile: 'tab' | 'more'; // Bottom tab bar, or inside the "More" sheet
  description: string; // One-line description (page header + placeholder)
  plannedPhase: number; // Roadmap phase that builds this section (Plans/1 - Initial Development Plan.md)
};

export const NAV_SECTIONS: readonly NavSection[] = [
  {
    id: 'profile',
    label: 'Band Profile',
    shortLabel: 'Profile',
    href: '/profile',
    icon: UserRound,
    group: 'main',
    mobile: 'more',
    description: 'Your band’s bio, members, links, and media. Everything the AI knows starts here.',
    plannedPhase: 1,
  },
  {
    id: 'manager',
    label: 'Band Manager',
    shortLabel: 'Manager',
    href: '/manager',
    icon: Bot,
    group: 'main',
    mobile: 'tab',
    description: 'Talk strategy with an AI band manager that knows your music, gigs, stats, and money.',
    plannedPhase: 2,
  },
  {
    id: 'music',
    label: 'Music Manager',
    shortLabel: 'Music',
    href: '/music',
    icon: Music,
    group: 'main',
    mobile: 'tab',
    description: 'Your releases and tracks, with streams, sales, and popularity for every song.',
    plannedPhase: 3,
  },
  {
    id: 'gigs',
    label: 'Gigs',
    shortLabel: 'Gigs',
    href: '/gigs',
    icon: CalendarDays,
    group: 'main',
    mobile: 'tab',
    description: 'Shows, venues, and bookings, with the numbers for every night you play.',
    plannedPhase: 5,
  },
  {
    id: 'direct',
    label: 'Direct Promotion',
    shortLabel: 'Outreach',
    href: '/promotion/direct',
    icon: Megaphone,
    group: 'main',
    mobile: 'more',
    description: 'Pitch press, reviewers, blogs, radio, and playlists, with AI-written outreach.',
    plannedPhase: 6,
  },
  {
    id: 'social',
    label: 'Social Media Promotion',
    shortLabel: 'Social',
    href: '/promotion/social',
    icon: Share2,
    group: 'main',
    mobile: 'tab',
    description: 'Generate, schedule, and analyze posts across your social platforms.',
    plannedPhase: 7,
  },
  {
    id: 'finance',
    label: 'Costs & Revenue',
    shortLabel: 'Money',
    href: '/finance',
    icon: ChartLine,
    group: 'main',
    mobile: 'more',
    description: 'Track what you spend and earn, and project where your band is headed.',
    plannedPhase: 4,
  },
  {
    id: 'settings',
    label: 'Settings',
    shortLabel: 'Settings',
    href: '/settings',
    icon: Settings,
    group: 'footer',
    mobile: 'more',
    description: 'Your account, bands, appearance, connected platforms, and AI preferences.',
    plannedPhase: 8,
  },
];

// Mobile "More" tab: opens a sheet with every section whose `mobile` is 'more'.
export const MOBILE_MORE_TAB = {
  label: 'More',
  icon: Ellipsis,
} as const;

// Highest roadmap phase that has shipped. Sections with a later `plannedPhase` show a placeholder,
// and the AI treats them as "coming soon" (it has no data from them yet).
export const BUILT_THROUGH_PHASE = 3;

// Joins a section and a sub-page in labels, e.g. "Band Profile › Media".
export const PAGE_LABEL_SEPARATOR = ' › ';

// Where signed-in users land by default (also the target of "/").
export const DEFAULT_ROUTE = '/manager';
