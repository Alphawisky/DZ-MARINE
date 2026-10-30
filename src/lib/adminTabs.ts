import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  BookOpen,
  CreditCard,
  Flag,
  History,
  Layers,
  LayoutDashboard,
  MessageSquare,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Ship,
  Store,
  Users,
} from 'lucide-react';
import {
  canAdmin,
  isAdminOwner,
  isAdminTeamMember,
  type AdminPermission,
} from '@/lib/adminPermissions';
import type { Profile } from '@/lib/types';

export type AdminTab =
  | 'overview'
  | 'stats'
  | 'listings'
  | 'stores'
  | 'users'
  | 'payments'
  | 'plans'
  | 'subscriptions'
  | 'comments'
  | 'reports'
  | 'directory'
  | 'settings'
  | 'team'
  | 'audit';

export type AdminTabGroup = 'overview' | 'content' | 'business' | 'system';

export type AdminTabMeta = {
  key: AdminTab;
  labelKey: string;
  descriptionKey: string;
  icon: LucideIcon;
  group: AdminTabGroup;
  permission?: AdminPermission;
};

export const ADMIN_TABS: AdminTabMeta[] = [
  {
    key: 'overview',
    labelKey: 'admin.overview',
    descriptionKey: 'admin.tab.overviewDesc',
    icon: LayoutDashboard,
    group: 'overview',
  },
  {
    key: 'stats',
    labelKey: 'admin.stats',
    descriptionKey: 'admin.tab.statsDesc',
    icon: BarChart3,
    group: 'overview',
    permission: 'view_stats',
  },
  {
    key: 'listings',
    labelKey: 'admin.listings',
    descriptionKey: 'admin.tab.listingsDesc',
    icon: Ship,
    group: 'content',
    permission: 'manage_listings',
  },
  {
    key: 'stores',
    labelKey: 'admin.stores',
    descriptionKey: 'admin.tab.storesDesc',
    icon: Store,
    group: 'content',
    permission: 'manage_stores',
  },
  {
    key: 'comments',
    labelKey: 'admin.comments',
    descriptionKey: 'admin.tab.commentsDesc',
    icon: MessageSquare,
    group: 'content',
    permission: 'manage_comments',
  },
  {
    key: 'reports',
    labelKey: 'admin.reports',
    descriptionKey: 'admin.tab.reportsDesc',
    icon: Flag,
    group: 'content',
    permission: 'manage_reports',
  },
  {
    key: 'directory',
    labelKey: 'admin.directory',
    descriptionKey: 'admin.tab.directoryDesc',
    icon: BookOpen,
    group: 'content',
    permission: 'manage_directory',
  },
  {
    key: 'users',
    labelKey: 'admin.users',
    descriptionKey: 'admin.tab.usersDesc',
    icon: Users,
    group: 'business',
    permission: 'manage_users',
  },
  {
    key: 'payments',
    labelKey: 'admin.payments',
    descriptionKey: 'admin.tab.paymentsDesc',
    icon: CreditCard,
    group: 'business',
    permission: 'manage_payments',
  },
  {
    key: 'plans',
    labelKey: 'admin.plans',
    descriptionKey: 'admin.tab.plansDesc',
    icon: Layers,
    group: 'business',
    permission: 'manage_plans',
  },
  {
    key: 'subscriptions',
    labelKey: 'admin.subscriptions',
    descriptionKey: 'admin.tab.subscriptionsDesc',
    icon: RefreshCw,
    group: 'business',
    permission: 'manage_subscriptions',
  },
  {
    key: 'settings',
    labelKey: 'admin.settings',
    descriptionKey: 'admin.tab.settingsDesc',
    icon: Settings2,
    group: 'system',
    permission: 'manage_settings',
  },
  {
    key: 'team',
    labelKey: 'admin.team',
    descriptionKey: 'admin.tab.teamDesc',
    icon: ShieldCheck,
    group: 'system',
  },
  {
    key: 'audit',
    labelKey: 'admin.audit',
    descriptionKey: 'admin.tab.auditDesc',
    icon: History,
    group: 'system',
  },
];

export const ADMIN_TAB_KEYS = ADMIN_TABS.map((tab) => tab.key);

export const ADMIN_TAB_PERMISSION: Partial<Record<AdminTab, AdminPermission>> = Object.fromEntries(
  ADMIN_TABS.filter((tab) => tab.permission).map((tab) => [tab.key, tab.permission])
) as Partial<Record<AdminTab, AdminPermission>>;

export const ADMIN_TAB_GROUPS: { key: AdminTabGroup; labelKey: string }[] = [
  { key: 'overview', labelKey: 'admin.group.overview' },
  { key: 'content', labelKey: 'admin.group.content' },
  { key: 'business', labelKey: 'admin.group.business' },
  { key: 'system', labelKey: 'admin.group.system' },
];

export function isAdminTab(value: string | null | undefined): value is AdminTab {
  return Boolean(value && (ADMIN_TAB_KEYS as string[]).includes(value));
}

export function adminTabMeta(tab: AdminTab): AdminTabMeta {
  return ADMIN_TABS.find((item) => item.key === tab) ?? ADMIN_TABS[0];
}

export function allowedAdminTabs(profile: Profile | null | undefined): AdminTab[] {
  if (!isAdminTeamMember(profile)) return [];
  return ADMIN_TABS.filter((tab) => {
    if (tab.key === 'overview') return true;
    if (tab.key === 'team' || tab.key === 'audit') return isAdminOwner(profile);
    return tab.permission ? canAdmin(profile, tab.permission) : true;
  }).map((tab) => tab.key);
}
