import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BadgeCheck,
  Ban,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
  Download,
  Eye,
  EyeOff,
  Flag,
  History,
  Inbox,
  Layers,
  Lock,
  MapPin,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShieldOff,
  Ship,
  Star,
  Store as StoreIcon,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi, localizeName } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import type {
  ActivityLog,
  AdminAnalytics,
  AdminDashboardSummary,
  DirectoryEntry,
  Listing,
  ListingComment,
  ListingPromotion,
  Payment,
  Plan,
  Profile,
  Report,
  Store,
  Subscription,
} from '@/lib/types';
import { wilayaLabel } from '@/lib/types';
import { isAdminOwner, isAdminTeamMember } from '@/lib/adminPermissions';
import { adminTabMeta, allowedAdminTabs, isAdminTab, type AdminTab } from '@/lib/adminTabs';
import AdminTeamManager from '@/components/AdminTeamManager';
import AdminListingReviewModal from '@/components/AdminListingReviewModal';
import {
  AdminBadge,
  AdminEmptyState,
  AdminPageHeader,
  AdminPageShell,
  AdminSection,
  AdminSkeleton,
  AdminSpinner,
  AdminStatCard,
  AdminToggle,
  adminLocale,
  formatAdminDate,
  formatAdminMoney,
  type AdminTone,
} from '@/components/admin/AdminUI';
import { expirePromotions } from '@/lib/listingMaintenance';
import { downloadAdminCsv } from '@/lib/adminExports';

type PlanForm = {
  id: string | null;
  name: string;
  name_ar: string;
  price: string;
  currency: string;
  duration_days: string;
  max_listings: string;
  featured_slots: string;
  features: string;
  is_active: boolean;
  sort_order: string;
};

type SubscriptionForm = {
  user_id: string;
  plan_id: string;
  status: Subscription['status'];
  ends_at: string;
};

type PromotionSettingsForm = {
  enabled: boolean;
  price: string;
  currency: string;
  duration_days: string;
};

type ToastState = { type: 'success' | 'error'; message: string } | null;

const AUDIT_PAGE_SIZE = 25;

const emptyPlanForm: PlanForm = {
  id: null,
  name: '',
  name_ar: '',
  price: '0',
  currency: 'DZD',
  duration_days: '30',
  max_listings: '5',
  featured_slots: '0',
  features: '',
  is_active: true,
  sort_order: '0',
};

function toDateTimeInput(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function defaultEndDateTime(days = 30) {
  return toDateTimeInput(new Date(Date.now() + Math.max(1, days) * 86400000));
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function statusTone(status: string): AdminTone {
  if (status === 'approved' || status === 'active' || status === 'paid') return 'green';
  if (status === 'pending') return 'amber';
  if (status === 'rejected' || status === 'failed' || status === 'banned') return 'red';
  if (status === 'draft') return 'blue';
  if (status === 'refunded') return 'purple';
  return 'slate';
}

export default function Admin() {
  const { t, lang } = useUi();
  const { profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const allowedTabs = useMemo(() => allowedAdminTabs(profile), [profile]);
  const tab: AdminTab = isAdminTab(tabParam) && allowedTabs.includes(tabParam) ? tabParam : 'overview';
  const activeMeta = adminTabMeta(tab);

  const [reviewListing, setReviewListing] = useState<Listing | null>(null);
  const [reviewInitialReject, setReviewInitialReject] = useState(false);
  const [banTarget, setBanTarget] = useState<Profile | null>(null);
  const [banReasonInput, setBanReasonInput] = useState('');
  const [toast, setToast] = useState<ToastState>(null);
  const [loadingTabs, setLoadingTabs] = useState<Partial<Record<AdminTab, boolean>>>({});
  const [loadedTabs, setLoadedTabs] = useState<Set<AdminTab>>(() => new Set());
  const loadedRef = useRef<Set<AdminTab>>(new Set());
  const loadingRef = useRef<Set<AdminTab>>(new Set());

  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const summaryRef = useRef<AdminDashboardSummary | null>(null);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [pendingListings, setPendingListings] = useState<Listing[]>([]);
  const [allListings, setAllListings] = useState<Listing[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [banReasons, setBanReasons] = useState<Record<string, string>>({});
  const [payments, setPayments] = useState<Payment[]>([]);
  const [adminPromotions, setAdminPromotions] = useState<ListingPromotion[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [directory, setDirectory] = useState<DirectoryEntry[]>([]);
  const [allComments, setAllComments] = useState<ListingComment[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [monetization, setMonetization] = useState<Record<string, boolean>>({});
  const [promotionSettings, setPromotionSettings] = useState<PromotionSettingsForm>({
    enabled: true,
    price: '500',
    currency: 'DZD',
    duration_days: '7',
  });

  const [savingPromotionSettings, setSavingPromotionSettings] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);
  const [savingSub, setSavingSub] = useState(false);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [analyticsDays, setAnalyticsDays] = useState(30);
  const [auditLogs, setAuditLogs] = useState<ActivityLog[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditEntity, setAuditEntity] = useState('all');
  const [auditHasMore, setAuditHasMore] = useState(false);
  const analyticsRef = useRef<AdminAnalytics | null>(null);
  const auditOffsetRef = useRef(0);
  const auditSearchRef = useRef('');
  const auditEntityRef = useRef('all');
  const [featDays, setFeatDays] = useState(7);
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'verified' | 'banned' | 'admins'>('all');
  const [listingSearch, setListingSearch] = useState('');
  const [listingStatus, setListingStatus] = useState<'all' | Listing['status']>('all');
  const [storeSearch, setStoreSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | Payment['status']>('all');
  const [commentSearch, setCommentSearch] = useState('');
  const [reportSearch, setReportSearch] = useState('');
  const [dirForm, setDirForm] = useState<{
    type: DirectoryEntry['type'];
    name: string;
    wilaya: string;
    phone: string;
    address: string;
    content: string;
  }>({ type: 'port', name: '', wilaya: '', phone: '', address: '', content: '' });
  const [planForm, setPlanForm] = useState<PlanForm>({ ...emptyPlanForm });
  const [subForm, setSubForm] = useState<SubscriptionForm>(() => ({
    user_id: '',
    plan_id: '',
    status: 'active',
    ends_at: defaultEndDateTime(),
  }));

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!profile) return;
    if (tabParam && (!isAdminTab(tabParam) || !allowedTabs.includes(tabParam))) {
      setSearchParams({}, { replace: true });
    }
  }, [allowedTabs, profile, setSearchParams, tabParam]);

  const showError = useCallback((error: unknown) => {
    setToast({ type: 'error', message: errorMessage(error, t('common.error')) });
  }, [t]);

  const logAction = useCallback(async (action: string, entity: string, entityId?: string, details?: Record<string, unknown>) => {
    await supabase.from('activity_logs').insert({ action, entity, entity_id: entityId ?? null, details: details ?? {} });
  }, []);

  const loadSummary = useCallback(async (force = false) => {
    if (!force && summaryRef.current) return summaryRef.current;
    const { data, error } = await supabase.rpc('admin_dashboard_summary');
    fail(error);
    const next = data as AdminDashboardSummary;
    summaryRef.current = next;
    setSummary(next);
    return next;
  }, []);

  const refreshSummary = useCallback(async () => {
    try {
      await loadSummary(true);
      window.dispatchEvent(new Event('admin:refresh-counts'));
    } catch {
      // A background refresh must never interrupt the current action.
    }
  }, [loadSummary]);

  const loadOverview = useCallback(async () => {
    const [, logsRes] = await Promise.all([
      loadSummary(),
      supabase.from('activity_logs').select('*, profiles(full_name)').order('created_at', { ascending: false }).limit(24),
    ]);
    fail(logsRes.error);
    setLogs((logsRes.data ?? []) as ActivityLog[]);
  }, [loadSummary]);

  const loadListings = useCallback(async () => {
    void expirePromotions();
    const [pendingRes, allRes] = await Promise.all([
      supabase
        .from('listings')
        .select('*, listing_images(*), categories(*), profiles!listings_user_id_fkey(full_name)')
        .eq('status', 'pending')
        .order('created_at', { ascending: true }),
      supabase
        .from('listings')
        .select('*, listing_images(*), categories(*), profiles!listings_user_id_fkey(full_name)')
        .neq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(150),
    ]);
    fail(pendingRes.error);
    fail(allRes.error);
    setPendingListings((pendingRes.data ?? []) as Listing[]);
    setAllListings((allRes.data ?? []) as Listing[]);
  }, []);

  async function openListingPreview(listingId: string) {
    const cached = [...pendingListings, ...allListings].find((item) => item.id === listingId);
    if (cached) {
      setReviewInitialReject(false);
      setReviewListing(cached);
      return;
    }

    const { data, error } = await supabase
      .from('listings')
      .select('*, listing_images(*), categories(*), profiles!listings_user_id_fkey(*)')
      .eq('id', listingId)
      .maybeSingle();
    if (error) {
      showError(error);
      return;
    }
    if (data) {
      setReviewInitialReject(false);
      setReviewListing(data as Listing);
    }
  }

  const loadStores = useCallback(async () => {
    const { data, error } = await supabase.from('stores').select('*').order('created_at', { ascending: false }).limit(150);
    fail(error);
    setStores((data ?? []) as Store[]);
  }, []);

  const loadUsers = useCallback(async () => {
    const [usersRes, bansRes] = await Promise.all([
      supabase.from('profiles').select('*, admin_members!admin_members_user_id_fkey(*)').order('created_at', { ascending: false }).limit(500),
      supabase.from('bans').select('user_id, reason').eq('active', true),
    ]);
    fail(usersRes.error);
    fail(bansRes.error);
    setUsers((usersRes.data ?? []) as Profile[]);
    const reasons: Record<string, string> = {};
    for (const ban of bansRes.data ?? []) {
      if (ban.reason) reasons[ban.user_id] = ban.reason;
    }
    setBanReasons(reasons);
  }, []);

  const loadPayments = useCallback(async () => {
    const [paymentsRes, promotionsRes] = await Promise.all([
      supabase
        .from('payments')
        .select('*, profiles(full_name), subscriptions(id, plan_id, plans(name, name_ar))')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('listing_promotions')
        .select('*, listings(title, listing_number)')
        .order('created_at', { ascending: false })
        .limit(200),
    ]);
    fail(paymentsRes.error);
    fail(promotionsRes.error);
    setPayments((paymentsRes.data ?? []) as Payment[]);
    setAdminPromotions((promotionsRes.data ?? []) as ListingPromotion[]);
  }, []);

  const loadPlans = useCallback(async () => {
    const { data, error } = await supabase.from('plans').select('*').order('sort_order');
    fail(error);
    setPlans((data ?? []) as Plan[]);
  }, []);

  const loadSubscriptions = useCallback(async () => {
    const [subsRes, usersRes, plansRes] = await Promise.all([
      supabase
        .from('subscriptions')
        .select('*, profiles(full_name), plans(name, name_ar, price), stores(name)')
        .order('created_at', { ascending: false })
        .limit(250),
      supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('plans').select('*').order('sort_order'),
    ]);
    fail(subsRes.error);
    fail(usersRes.error);
    fail(plansRes.error);
    setSubscriptions((subsRes.data ?? []) as unknown as Subscription[]);
    setUsers((usersRes.data ?? []) as Profile[]);
    setPlans((plansRes.data ?? []) as Plan[]);
    loadedRef.current.add('users');
    loadedRef.current.add('plans');
  }, []);

  const loadComments = useCallback(async () => {
    const { data, error } = await supabase
      .from('listing_comments')
      .select('*, profiles(full_name), listings(title)')
      .order('created_at', { ascending: false })
      .limit(300);
    fail(error);
    setAllComments((data ?? []) as ListingComment[]);
  }, []);

  const loadReports = useCallback(async () => {
    const { data, error } = await supabase
      .from('reports')
      .select('*, listings(title, listing_number), profiles(full_name)')
      .eq('status', 'open')
      .order('created_at', { ascending: true })
      .limit(200);
    fail(error);
    setReports((data ?? []) as Report[]);
  }, []);

  const loadDirectory = useCallback(async () => {
    const { data, error } = await supabase.from('directory_entries').select('*').order('type').order('sort_order');
    fail(error);
    setDirectory((data ?? []) as DirectoryEntry[]);
  }, []);

  const loadSettings = useCallback(async () => {
    const [, settingsRes] = await Promise.all([
      loadSummary(),
      supabase
        .from('site_settings')
        .select('key, value')
        .in('key', ['monetization', 'listing_promotion']),
    ]);
    const { data, error } = settingsRes;
    fail(error);
    for (const row of data ?? []) {
      if (row.key === 'monetization' && row.value) {
        setMonetization(row.value as Record<string, boolean>);
      }
      if (row.key === 'listing_promotion' && row.value) {
        const value = row.value as Partial<PromotionSettingsForm>;
        setPromotionSettings({
          enabled: value.enabled !== false,
          price: String(value.price ?? '500'),
          currency: String(value.currency ?? 'DZD'),
          duration_days: String(value.duration_days ?? '7'),
        });
      }
    }
  }, [loadSummary]);

  const loadTeam = useCallback(async () => {}, []);
  const loadStats = useCallback(async (force = false) => {
    const needSummary = force || !summaryRef.current;
    const needAnalytics = force || !analyticsRef.current;
    const [summaryRes, analyticsRes] = await Promise.all([
      needSummary ? supabase.rpc('admin_dashboard_summary') : Promise.resolve({ data: null, error: null }),
      needAnalytics
        ? supabase.rpc('admin_analytics_summary', { p_days: analyticsDays })
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (summaryRes.error) fail(summaryRes.error);
    if (analyticsRes.error) fail(analyticsRes.error);
    if (summaryRes.data) {
      const next = summaryRes.data as AdminDashboardSummary;
      summaryRef.current = next;
      setSummary(next);
    }
    if (analyticsRes.data) {
      const next = analyticsRes.data as AdminAnalytics;
      analyticsRef.current = next;
      setAnalytics(next);
    }
  }, [analyticsDays]);

  async function changeAnalyticsRange(days: number) {
    setAnalyticsDays(days);
    analyticsRef.current = null;
    try {
      const { data, error } = await supabase.rpc('admin_analytics_summary', { p_days: days });
      fail(error);
      const next = data as AdminAnalytics;
      analyticsRef.current = next;
      setAnalytics(next);
    } catch (error) {
      showError(error);
    }
  }

  const loadAudit = useCallback(async (force = false) => {
    if (force) auditOffsetRef.current = 0;
    let query = supabase
      .from('activity_logs')
      .select('*, profiles(full_name)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(auditOffsetRef.current, auditOffsetRef.current + AUDIT_PAGE_SIZE - 1);
    if (auditEntityRef.current !== 'all') query = query.eq('entity', auditEntityRef.current);
    const search = auditSearchRef.current.trim();
    if (search) query = query.ilike('action', `%${search}%`);
    const { data, error, count } = await query;
    fail(error);
    const rows = (data ?? []) as ActivityLog[];
    auditOffsetRef.current += rows.length;
    setAuditLogs((prev) => (force ? rows : [...prev, ...rows.filter((row) => !prev.some((item) => item.id === row.id))]));
    setAuditHasMore((count ?? 0) > auditOffsetRef.current);
  }, []);

  function setAuditEntityFilter(value: string) {
    auditEntityRef.current = value;
    setAuditEntity(value);
    void loadAudit(true);
  }

  function applyAuditSearch() {
    auditSearchRef.current = auditSearch;
    void loadAudit(true);
  }

  const loadersRef = useRef<Record<AdminTab, (force?: boolean) => Promise<void>>>({} as Record<AdminTab, (force?: boolean) => Promise<void>>);
  loadersRef.current = {
    overview: loadOverview,
    stats: loadStats,
    listings: loadListings,
    stores: loadStores,
    users: loadUsers,
    payments: loadPayments,
    plans: loadPlans,
    subscriptions: loadSubscriptions,
    comments: loadComments,
    reports: loadReports,
    directory: loadDirectory,
    settings: loadSettings,
    team: loadTeam,
    audit: loadAudit,
  };

  const ensureTab = useCallback(async (target: AdminTab, force = false) => {
    if (!profile || !allowedTabs.includes(target)) return;
    if (!force && loadedRef.current.has(target)) return;
    if (loadingRef.current.has(target)) return;
    loadingRef.current.add(target);
    setLoadingTabs((prev) => ({ ...prev, [target]: true }));
    try {
      await loadersRef.current[target](force);
      loadedRef.current.add(target);
    } catch (error) {
      showError(error);
    } finally {
      loadingRef.current.delete(target);
      setLoadingTabs((prev) => ({ ...prev, [target]: false }));
      setLoadedTabs((prev) => new Set(prev).add(target));
    }
  }, [allowedTabs, profile, showError]);

  useEffect(() => {
    void ensureTab(tab);
  }, [ensureTab, tab]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<AdminTab>).detail;
      if (detail) void ensureTab(detail);
    };
    window.addEventListener('admin:prefetch', handler);
    return () => window.removeEventListener('admin:prefetch', handler);
  }, [ensureTab]);

  const isTabLoading = Boolean(loadingTabs[tab]);
  const hasLoaded = loadedTabs.has(tab);
  const showSkeleton = isTabLoading && !hasLoaded;

  function goToTab(next: AdminTab) {
    const params = new URLSearchParams(searchParams);
    if (next === 'overview') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params);
  }

  function invalidateTab(target: AdminTab) {
    loadedRef.current.delete(target);
    setLoadedTabs((prev) => {
      const next = new Set(prev);
      next.delete(target);
      return next;
    });
  }

  function applyListingModeration(id: string, status: Listing['status'], reason?: string) {
    const target = pendingListings.find((item) => item.id === id);
    setPendingListings((prev) => prev.filter((item) => item.id !== id));
    if (target) {
      const updated: Listing = {
        ...target,
        status,
        rejection_reason: reason ?? null,
        refreshed_at: status === 'approved' ? new Date().toISOString() : target.refreshed_at,
      };
      setAllListings((prev) => [updated, ...prev.filter((item) => item.id !== id)]);
    } else {
      setAllListings((prev) => prev.map((item) => (
        item.id === id ? { ...item, status, rejection_reason: reason ?? null } : item
      )));
    }
  }

  async function moderate(id: string, status: 'approved' | 'rejected', reason?: string) {
    try {
      const { error } = await supabase
        .from('listings')
        .update({
          status,
          rejection_reason: reason ?? null,
          ...(status === 'approved' ? { refreshed_at: new Date().toISOString() } : {}),
        })
        .eq('id', id);
      fail(error);
      await logAction(status === 'approved' ? 'approve_listing' : 'reject_listing', 'listing', id, reason ? { reason } : undefined);
      applyListingModeration(id, status, reason);
      setToast({ type: 'success', message: status === 'approved' ? t('admin.listingApproved') : t('admin.listingRejected') });
      void refreshSummary();
    } catch (error) {
      showError(error);
    }
  }

  async function toggleFeatured(listing: Listing, on: boolean) {
    try {
      const featured_end = on ? new Date(Date.now() + featDays * 86400000).toISOString() : null;
      const { error } = await supabase
        .from('listings')
        .update({ is_featured: on, featured_start: on ? new Date().toISOString() : null, featured_end })
        .eq('id', listing.id);
      fail(error);
      await logAction(on ? 'feature_listing' : 'unfeature_listing', 'listing', listing.id, { days: featDays });
      const patch = { is_featured: on, featured_start: on ? new Date().toISOString() : null, featured_end };
      setAllListings((prev) => prev.map((item) => item.id === listing.id ? { ...item, ...patch } : item));
      setPendingListings((prev) => prev.map((item) => item.id === listing.id ? { ...item, ...patch } : item));
      setToast({ type: 'success', message: on ? t('admin.listingFeatured') : t('admin.listingUnfeatured') });
      void refreshSummary();
    } catch (error) {
      showError(error);
    }
  }

  async function deleteListing(id: string) {
    if (!window.confirm(t('common.confirmDelete'))) return;
    try {
      const { error } = await supabase.from('listings').delete().eq('id', id);
      fail(error);
      await logAction('delete_listing', 'listing', id);
      setPendingListings((prev) => prev.filter((item) => item.id !== id));
      setAllListings((prev) => prev.filter((item) => item.id !== id));
      setReports((prev) => prev.filter((item) => item.listing_id !== id));
      setToast({ type: 'success', message: t('admin.listingDeleted') });
      void refreshSummary();
    } catch (error) {
      showError(error);
    }
  }

  async function toggleVerify(store: Store) {
    try {
      const { error } = await supabase.from('stores').update({ is_verified: !store.is_verified }).eq('id', store.id);
      fail(error);
      await logAction('toggle_store_verification', 'store', store.id);
      setStores((prev) => prev.map((item) => item.id === store.id ? { ...item, is_verified: !item.is_verified } : item));
      setToast({ type: 'success', message: t('admin.storeUpdated') });
      void refreshSummary();
    } catch (error) {
      showError(error);
    }
  }

  async function featureStore(store: Store, on: boolean) {
    try {
      const featured_end = on ? new Date(Date.now() + featDays * 86400000).toISOString() : null;
      const { error } = await supabase
        .from('stores')
        .update({ is_featured: on, featured_start: on ? new Date().toISOString() : null, featured_end })
        .eq('id', store.id);
      fail(error);
      await logAction(on ? 'feature_store' : 'unfeature_store', 'store', store.id, { days: featDays });
      setStores((prev) => prev.map((item) => (
        item.id === store.id ? { ...item, is_featured: on, featured_start: on ? new Date().toISOString() : null, featured_end } : item
      )));
      setToast({ type: 'success', message: t('admin.storeUpdated') });
      void refreshSummary();
    } catch (error) {
      showError(error);
    }
  }

  async function resolveReport(report: Report, action: 'delete' | 'dismiss') {
    try {
      if (action === 'delete') {
        const { error } = await supabase.from('listings').delete().eq('id', report.listing_id);
        fail(error);
        await logAction('delete_listing_from_report', 'report', report.id);
        setAllListings((prev) => prev.filter((item) => item.id !== report.listing_id));
        setPendingListings((prev) => prev.filter((item) => item.id !== report.listing_id));
      }
      const { error } = await supabase
        .from('reports')
        .update({ status: action === 'delete' ? 'resolved' : 'dismissed' })
        .eq('id', report.id);
      fail(error);
      setReports((prev) => prev.filter((item) => item.id !== report.id));
      setToast({ type: 'success', message: action === 'delete' ? t('admin.reportResolved') : t('admin.reportDismissed') });
      void refreshSummary();
    } catch (error) {
      showError(error);
    }
  }

  async function addDirectoryEntry(event: FormEvent) {
    event.preventDefault();
    try {
      const { data, error } = await supabase
        .from('directory_entries')
        .insert({
          type: dirForm.type,
          name: dirForm.name.trim(),
          wilaya: dirForm.wilaya || null,
          phone: dirForm.phone || null,
          address: dirForm.address || null,
          content: dirForm.content || null,
        })
        .select()
        .single();
      fail(error);
      if (data) setDirectory((prev) => [...prev, data as DirectoryEntry]);
      await logAction('create_directory_entry', 'directory_entry', (data as DirectoryEntry | null)?.id, { name: dirForm.name });
      setDirForm({ type: dirForm.type, name: '', wilaya: '', phone: '', address: '', content: '' });
      setToast({ type: 'success', message: t('admin.entryCreated') });
    } catch (error) {
      showError(error);
    }
  }

  async function removeDirectoryEntry(id: string) {
    if (!window.confirm(t('common.confirmDelete'))) return;
    try {
      const { error } = await supabase.from('directory_entries').delete().eq('id', id);
      fail(error);
      await logAction('delete_directory_entry', 'directory_entry', id);
      setDirectory((prev) => prev.filter((item) => item.id !== id));
      setToast({ type: 'success', message: t('admin.entryDeleted') });
    } catch (error) {
      showError(error);
    }
  }

  async function toggleMonetization(key: string) {
    const previous = monetization;
    const next = { ...monetization, [key]: !monetization[key] };
    setMonetization(next);
    try {
      const { error } = await supabase.from('site_settings').upsert({ key: 'monetization', value: next });
      fail(error);
      await logAction('toggle_monetization', 'setting', 'monetization', { key, value: next[key] });
    } catch (error) {
      setMonetization(previous);
      showError(error);
    }
  }

  async function savePromotionSettings() {
    setSavingPromotionSettings(true);
    try {
      const value = {
        enabled: promotionSettings.enabled,
        price: Math.max(0, Number(promotionSettings.price) || 0),
        currency: promotionSettings.currency.trim() || 'DZD',
        duration_days: Math.max(1, Number(promotionSettings.duration_days) || 7),
      };
      const { error } = await supabase.from('site_settings').upsert({ key: 'listing_promotion', value });
      fail(error);
      await logAction('update_listing_promotion_settings', 'setting', 'listing_promotion', value);
      setToast({ type: 'success', message: t('admin.promotionSaved') });
    } catch (error) {
      showError(error);
    } finally {
      setSavingPromotionSettings(false);
    }
  }

  async function toggleUserVerified(user: Profile) {
    try {
      const { error } = await supabase.from('profiles').update({ is_verified: !user.is_verified }).eq('id', user.id);
      fail(error);
      await logAction(user.is_verified ? 'unverify_account' : 'verify_account', 'profile', user.id);
      setUsers((prev) => prev.map((item) => item.id === user.id ? { ...item, is_verified: !item.is_verified } : item));
      setToast({ type: 'success', message: t('admin.userUpdated') });
      void refreshSummary();
    } catch (error) {
      showError(error);
    }
  }

  async function toggleUserBan(user: Profile, reason?: string) {
    if (user.id === profile?.id) return;
    const banning = !user.is_banned;
    if (banning && !reason) {
      setBanTarget(user);
      setBanReasonInput('');
      return;
    }
    try {
      const { error } = await supabase.from('profiles').update({ is_banned: banning }).eq('id', user.id);
      fail(error);
      const { error: banError } = banning
        ? await supabase.from('bans').insert({ user_id: user.id, reason: reason?.trim() || null, banned_by: profile!.id, active: true })
        : await supabase.from('bans').update({ active: false }).eq('user_id', user.id).eq('active', true);
      fail(banError);
      await logAction(banning ? 'ban_user' : 'unban_user', 'profile', user.id, reason ? { reason } : undefined);
      setUsers((prev) => prev.map((item) => item.id === user.id ? { ...item, is_banned: banning } : item));
      setBanReasons((prev) => {
        const next = { ...prev };
        if (banning && reason?.trim()) next[user.id] = reason.trim();
        else delete next[user.id];
        return next;
      });
      setBanTarget(null);
      setBanReasonInput('');
      setToast({ type: 'success', message: banning ? t('admin.userBanned') : t('admin.userUnbanned') });
      void refreshSummary();
    } catch (error) {
      showError(error);
    }
  }

  async function updatePaymentStatus(payment: Payment, status: Payment['status']) {
    try {
      const { error } = await supabase.from('payments').update({ status }).eq('id', payment.id);
      fail(error);
      await logAction(status === 'paid' ? 'confirm_payment' : 'refund_payment', 'payment', payment.id, {
        amount: payment.amount,
        currency: payment.currency,
      });
      setPayments((prev) => prev.map((item) => item.id === payment.id ? { ...item, status } : item));
      setToast({ type: 'success', message: status === 'paid' ? t('admin.paymentConfirmed') : t('admin.paymentRefunded') });
      void refreshSummary();
      void loadPayments().then(() => loadedRef.current.add('payments')).catch(() => {});
    } catch (error) {
      showError(error);
    }
  }

  async function openPaymentProof(path: string) {
    const { data, error } = await supabase.storage
      .from('payment-proofs')
      .createSignedUrl(path, 600);
    if (error || !data?.signedUrl) {
      setToast({ type: 'error', message: t('admin.proofOpenError') });
      return;
    }
    const link = document.createElement('a');
    link.href = data.signedUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  }

  function resetPlanForm() {
    const maxSort = plans.reduce((max, plan) => Math.max(max, Number(plan.sort_order) || 0), 0);
    setPlanForm({ ...emptyPlanForm, sort_order: String(maxSort + 1) });
  }

  function editPlan(plan: Plan) {
    setPlanForm({
      id: plan.id,
      name: plan.name,
      name_ar: plan.name_ar,
      price: String(plan.price),
      currency: plan.currency,
      duration_days: String(plan.duration_days),
      max_listings: String(plan.max_listings),
      featured_slots: String(plan.featured_slots),
      features: (plan.features ?? []).join('\n'),
      is_active: plan.is_active,
      sort_order: String(plan.sort_order),
    });
  }

  async function savePlan() {
    if (!planForm.name.trim() || !planForm.name_ar.trim()) {
      setToast({ type: 'error', message: t('admin.planNameRequired') });
      return;
    }
    setSavingPlan(true);
    try {
      const payload = {
        name: planForm.name.trim(),
        name_ar: planForm.name_ar.trim(),
        price: Math.max(0, Number(planForm.price) || 0),
        currency: planForm.currency.trim() || 'DZD',
        duration_days: Math.max(1, Number(planForm.duration_days) || 30),
        max_listings: Math.max(0, Number(planForm.max_listings) || 0),
        featured_slots: Math.max(0, Number(planForm.featured_slots) || 0),
        features: planForm.features.split('\n').map((feature) => feature.trim()).filter(Boolean),
        is_active: planForm.is_active,
        sort_order: Number(planForm.sort_order) || 0,
      };
      if (planForm.id) {
        const { error } = await supabase.from('plans').update(payload).eq('id', planForm.id);
        fail(error);
      } else {
        const { error } = await supabase.from('plans').insert(payload);
        fail(error);
      }
      await logAction(planForm.id ? 'update_plan' : 'create_plan', 'plan', planForm.id ?? undefined, {
        name: payload.name,
        price: payload.price,
      });
      resetPlanForm();
      await loadPlans();
      invalidateTab('subscriptions');
      setToast({ type: 'success', message: t('admin.planSaved') });
    } catch (error) {
      showError(error);
    } finally {
      setSavingPlan(false);
    }
  }

  async function deletePlan(plan: Plan) {
    try {
      const { count, error: countError } = await supabase
        .from('subscriptions')
        .select('id', { count: 'exact', head: true })
        .eq('plan_id', plan.id);
      fail(countError);
      if ((count ?? 0) > 0) {
        setToast({ type: 'error', message: t('admin.planInUse') });
        return;
      }
      if (!window.confirm(t('admin.planDeleteConfirm'))) return;
      const { error } = await supabase.from('plans').delete().eq('id', plan.id);
      fail(error);
      await logAction('delete_plan', 'plan', plan.id, { name: plan.name });
      if (planForm.id === plan.id) resetPlanForm();
      await loadPlans();
      invalidateTab('subscriptions');
      setToast({ type: 'success', message: t('admin.planDeleted') });
    } catch (error) {
      showError(error);
    }
  }

  function handleSubPlanChange(planId: string) {
    const plan = plans.find((item) => item.id === planId);
    setSubForm((current) => ({
      ...current,
      plan_id: planId,
      ends_at: defaultEndDateTime(plan?.duration_days ?? 30),
    }));
  }

  async function ensureFreeIfNeeded(userId: string) {
    const { count } = await supabase
      .from('subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', 'active')
      .gt('ends_at', new Date().toISOString());
    if ((count ?? 0) > 0) return;
    const free = plans.find((plan) => Number(plan.price) === 0 && plan.is_active);
    if (!free) return;
    const { error } = await supabase.from('subscriptions').insert({
      user_id: userId,
      plan_id: free.id,
      status: 'active',
      starts_at: new Date().toISOString(),
      ends_at: new Date(Date.now() + Math.max(1, free.duration_days) * 86400000).toISOString(),
    });
    if (error) throw new Error(error.message);
  }

  async function reloadSubscriptions() {
    const { data, error } = await supabase
      .from('subscriptions')
      .select('*, profiles(full_name), plans(name, name_ar, price), stores(name)')
      .order('created_at', { ascending: false })
      .limit(250);
    fail(error);
    setSubscriptions((data ?? []) as unknown as Subscription[]);
  }

  async function addSubscription() {
    if (!subForm.user_id || !subForm.plan_id) {
      setToast({ type: 'error', message: t('admin.subUserRequired') });
      return;
    }
    const ends = new Date(subForm.ends_at);
    if (Number.isNaN(ends.getTime())) {
      setToast({ type: 'error', message: t('common.error') });
      return;
    }
    setSavingSub(true);
    try {
      const selectedPlan = plans.find((plan) => plan.id === subForm.plan_id);
      const { data: storeRow } = await supabase
        .from('stores')
        .select('id')
        .eq('owner_id', subForm.user_id)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (Number(selectedPlan?.price ?? 0) > 0 && !storeRow?.id) {
        setToast({ type: 'error', message: t('monetize.storeRequired') });
        return;
      }
      const { error } = await supabase.from('subscriptions').insert({
        user_id: subForm.user_id,
        store_id: storeRow?.id ?? null,
        plan_id: subForm.plan_id,
        status: subForm.status,
        starts_at: new Date().toISOString(),
        ends_at: ends.toISOString(),
      });
      fail(error);
      await logAction('create_subscription', 'subscription', undefined, {
        user_id: subForm.user_id,
        plan_id: subForm.plan_id,
        status: subForm.status,
      });
      setSubForm({ user_id: '', plan_id: '', status: 'active', ends_at: defaultEndDateTime() });
      await reloadSubscriptions();
      setToast({ type: 'success', message: t('admin.subAdded') });
    } catch (error) {
      showError(error);
    } finally {
      setSavingSub(false);
    }
  }

  async function updateSubscription(sub: Subscription, patch: Partial<Pick<Subscription, 'plan_id' | 'status' | 'ends_at'>>) {
    try {
      const { error } = await supabase.from('subscriptions').update(patch).eq('id', sub.id);
      fail(error);
      if (patch.status && patch.status !== 'active') {
        await ensureFreeIfNeeded(sub.user_id);
      }
      await logAction('update_subscription', 'subscription', sub.id, patch as Record<string, unknown>);
      await reloadSubscriptions();
      setToast({ type: 'success', message: t('admin.subUpdated') });
    } catch (error) {
      showError(error);
    }
  }

  async function deleteSubscription(sub: Subscription) {
    if (!window.confirm(t('admin.subDeleteConfirm'))) return;
    try {
      const { error } = await supabase.from('subscriptions').delete().eq('id', sub.id);
      fail(error);
      if (sub.status === 'active') await ensureFreeIfNeeded(sub.user_id);
      await logAction('delete_subscription', 'subscription', sub.id, { user_id: sub.user_id });
      await reloadSubscriptions();
      setToast({ type: 'success', message: t('admin.subDeleted') });
    } catch (error) {
      showError(error);
    }
  }

  async function toggleCommentHidden(comment: ListingComment) {
    try {
      const { error } = await supabase
        .from('listing_comments')
        .update({ is_hidden: !comment.is_hidden })
        .eq('id', comment.id);
      fail(error);
      await logAction(comment.is_hidden ? 'unhide_comment' : 'hide_comment', 'comment', comment.id);
      setAllComments((prev) => prev.map((item) => item.id === comment.id ? { ...item, is_hidden: !item.is_hidden } : item));
      setToast({ type: 'success', message: comment.is_hidden ? t('admin.commentShown') : t('admin.commentHidden') });
      void refreshSummary();
    } catch (error) {
      showError(error);
    }
  }

  async function deleteComment(id: string) {
    if (!window.confirm(t('common.confirmDelete'))) return;
    try {
      const { error } = await supabase.from('listing_comments').delete().eq('id', id);
      fail(error);
      await logAction('delete_comment', 'comment', id);
      setAllComments((prev) => prev.filter((item) => item.id !== id));
      setToast({ type: 'success', message: t('admin.commentDeleted') });
      void refreshSummary();
    } catch (error) {
      showError(error);
    }
  }

  if (!profile || !isAdminTeamMember(profile)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm font-semibold text-[var(--admin-muted)]">{t('admin.noAccess')}</p>
      </div>
    );
  }

  const isOwner = isAdminOwner(profile);

  function renderStatusDonut(data: AdminDashboardSummary) {
    const segments = [
      { label: t('status.approved'), value: data.approved, color: '#34d399' },
      { label: t('status.pending'), value: data.pending, color: '#fbbf24' },
      { label: t('status.rejected'), value: data.rejected, color: '#f87171' },
      { label: t('status.expired'), value: data.expired, color: '#94a3b8' },
      { label: t('status.draft'), value: data.draft, color: '#60a5fa' },
    ].filter((segment) => segment.value > 0);
    const total = segments.reduce((sum, segment) => sum + segment.value, 0);
    let cursor = 0;
    const gradient = segments.length > 0
      ? segments.map((segment) => {
          const start = (cursor / total) * 100;
          cursor += segment.value;
          const end = (cursor / total) * 100;
          return `${segment.color} ${start}% ${end}%`;
        }).join(', ')
      : 'var(--admin-border) 0% 100%';

    return (
      <div className="flex flex-col items-center gap-6 sm:flex-row">
        <div className="relative h-40 w-40 shrink-0 rounded-full" style={{ background: `conic-gradient(${gradient})` }}>
          <div className="absolute inset-[14%] flex flex-col items-center justify-center rounded-full bg-[var(--admin-panel)] text-center shadow-inner">
            <span className="text-2xl font-extrabold text-[var(--admin-text)]">{total}</span>
            <span className="mt-0.5 text-[10px] font-semibold text-[var(--admin-muted)]">{t('admin.totalListings')}</span>
          </div>
        </div>
        <div className="grid w-full flex-1 gap-2.5">
          {segments.length === 0 ? (
            <p className="text-xs text-[var(--admin-muted)]">{t('admin.noData')}</p>
          ) : segments.map((segment) => (
            <div key={segment.label} className="flex items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-2 font-semibold text-[var(--admin-muted)]">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: segment.color }} />
                {segment.label}
              </span>
              <span className="font-extrabold text-[var(--admin-text)]">{segment.value}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderCategoryBars(data: AdminDashboardSummary) {
    const categories = [...data.categories].sort((a, b) => b.total - a.total).slice(0, 6);
    const max = Math.max(1, ...categories.map((category) => category.total));
    return (
      <div className="space-y-4">
        {categories.length === 0 ? (
          <p className="text-xs text-[var(--admin-muted)]">{t('admin.noData')}</p>
        ) : categories.map((category) => (
          <div key={category.slug}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
              <span className="truncate font-semibold text-[var(--admin-text)]">{localizeName(category, lang)}</span>
              <span className="shrink-0 font-extrabold text-[var(--admin-muted)]">{category.total}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--admin-panel-3)]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[var(--admin-accent-strong)] to-[var(--admin-accent)]"
                style={{ width: `${Math.max(3, (category.total / max) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  function renderGrowthChart(data: AdminAnalytics) {
    const points = data.series;
    if (points.length === 0) {
      return <p className="text-xs text-[var(--admin-muted)]">{t('admin.noData')}</p>;
    }
    const width = 640;
    const height = 210;
    const pad = 12;
    const max = Math.max(1, ...points.map((point) => Math.max(point.users, point.listings)));
    const stepX = points.length > 1 ? (width - pad * 2) / (points.length - 1) : 0;
    const toPath = (key: 'users' | 'listings') => points
      .map((point, index) => {
        const x = pad + index * stepX;
        const y = height - pad - (point[key] / max) * (height - pad * 2);
        return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
    const areaPath = (key: 'users' | 'listings') => (
      `${toPath(key)} L ${(pad + (points.length - 1) * stepX).toFixed(1)} ${height - pad} L ${pad} ${height - pad} Z`
    );
    const labelFor = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(
      adminLocale(lang), { day: 'numeric', month: 'short' },
    );
    const dayLabels = points.length > 2
      ? [points[0], points[Math.floor(points.length / 2)], points[points.length - 1]]
      : points;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-[var(--admin-muted)]">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> {t('admin.users')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> {t('admin.totalListings')}
          </span>
          <span className="ms-auto text-[10px] font-semibold text-[var(--admin-faint)]">
            {t('admin.analyticsMax')} {max.toLocaleString('fr-DZ')}
          </span>
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} className="h-48 w-full" role="img" aria-label={t('admin.analyticsGrowth')}>
          {[0, 0.5, 1].map((ratio) => {
            const y = height - pad - ratio * (height - pad * 2);
            return (
              <g key={ratio}>
                <line x1={pad} x2={width - pad} y1={y} y2={y} stroke="var(--admin-border)" strokeWidth="1" strokeDasharray={ratio === 0 ? undefined : '4 6'} />
                <text x={width - pad} y={y - 4} textAnchor="end" fontSize="9" fill="var(--admin-faint)">
                  {Math.round(max * ratio)}
                </text>
              </g>
            );
          })}
          <path d={areaPath('users')} fill="rgba(251,191,36,0.10)" stroke="none" />
          <path d={areaPath('listings')} fill="rgba(52,211,153,0.10)" stroke="none" />
          <path d={toPath('users')} fill="none" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d={toPath('listings')} fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="flex justify-between text-[10px] font-semibold text-[var(--admin-faint)]">
          {dayLabels.map((point) => <span key={point.day}>{labelFor(point.day)}</span>)}
        </div>
      </div>
    );
  }

  function renderWilayaBars(data: AdminAnalytics) {
    const wilayas = data.wilayas.slice(0, 8);
    const max = Math.max(1, ...wilayas.map((item) => item.total));
    return (
      <div className="space-y-4">
        {wilayas.length === 0 ? (
          <p className="text-xs text-[var(--admin-muted)]">{t('admin.noData')}</p>
        ) : wilayas.map((item) => (
          <div key={item.wilaya}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
              <span className="truncate font-semibold text-[var(--admin-text)]">{wilayaLabel(item.wilaya, lang)}</span>
              <span className="shrink-0 font-extrabold text-[var(--admin-muted)]">{item.total}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--admin-panel-3)]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-sky-300"
                style={{ width: `${Math.max(3, (item.total / max) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  function exportAuditCsv() {
    if (auditLogs.length === 0) return;
    downloadAdminCsv(
      `dzmarine-audit-${new Date().toISOString().slice(0, 10)}.csv`,
      auditLogs.map((log) => ({
        created_at: log.created_at,
        admin: log.profiles?.full_name ?? '',
        action: log.action,
        entity: log.entity,
        entity_id: log.entity_id ?? '',
        changed: Array.isArray(log.details?.changed)
          ? (log.details.changed as unknown[]).map(String).join(' ')
          : '',
      })),
    );
    setToast({ type: 'success', message: t('admin.exportCsvDone') });
  }

  function renderAudit() {
    const entityFilters = [
      { value: 'all', label: t('admin.auditAllEntities') },
      { value: 'listings', label: t('admin.listings') },
      { value: 'profiles', label: t('admin.users') },
      { value: 'payments', label: t('admin.payments') },
      { value: 'stores', label: t('admin.stores') },
      { value: 'plans', label: t('admin.plans') },
      { value: 'subscriptions', label: t('admin.subscriptions') },
      { value: 'site_settings', label: t('admin.settings') },
      { value: 'admin_members', label: t('admin.team') },
      { value: 'listing_promotions', label: t('admin.featured') },
      { value: 'directory_entries', label: t('admin.directory') },
      { value: 'listing_comments', label: t('admin.comments') },
    ];

    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.audit')}
          subtitle={t('admin.tab.auditDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void loadAudit(true)}
          refreshing={isTabLoading}
          actions={(
            <button
              type="button"
              onClick={exportAuditCsv}
              disabled={auditLogs.length === 0}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3.5 text-xs font-bold text-[var(--admin-muted)] transition hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> {t('admin.exportCsv')}
            </button>
          )}
        />

        {showSkeleton ? (
          <AdminSkeleton rows={6} />
        ) : (
          <AdminSection
            title={t('admin.audit')}
            subtitle={t('admin.auditPeriodHint')}
            bodyClassName="p-0"
          >
            <div className="flex flex-col gap-3 border-b border-[var(--admin-border)] p-4 sm:flex-row sm:items-center">
              <select
                value={auditEntity}
                onChange={(event) => setAuditEntityFilter(event.target.value)}
                className="h-10 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3 text-xs font-bold text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]/60"
                aria-label={t('admin.auditAllEntities')}
              >
                {entityFilters.map((filter) => (
                  <option key={filter.value} value={filter.value}>{filter.label}</option>
                ))}
              </select>
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
                <input
                  value={auditSearch}
                  onChange={(event) => setAuditSearch(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') applyAuditSearch(); }}
                  placeholder={t('admin.auditSearchHint')}
                  className="h-10 w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] text-xs text-[var(--admin-text)] outline-none transition placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-9 ltr:pr-3 rtl:pr-9 rtl:pl-3"
                  aria-label={t('admin.auditSearchHint')}
                />
              </div>
            </div>

            {auditLogs.length === 0 ? (
              <div className="p-5">
                <AdminEmptyState icon={History} title={t('admin.auditEmpty')} description={t('admin.auditEmptyHint')} />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-start text-xs">
                  <thead>
                    <tr className="border-b border-[var(--admin-border)] text-[10px] uppercase tracking-wider text-[var(--admin-faint)]">
                      <th className="px-4 py-3 text-start font-bold">{t('admin.auditDate')}</th>
                      <th className="px-4 py-3 text-start font-bold">{t('admin.auditBy')}</th>
                      <th className="px-4 py-3 text-start font-bold">{t('admin.auditAction')}</th>
                      <th className="px-4 py-3 text-start font-bold">{t('admin.auditEntity')}</th>
                      <th className="hidden px-4 py-3 text-start font-bold md:table-cell">{t('admin.auditChanged')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--admin-border)]">
                    {auditLogs.map((log) => {
                      const changed = Array.isArray(log.details?.changed)
                        ? (log.details.changed as unknown[]).map(String)
                        : [];
                      return (
                        <tr key={log.id} className="transition hover:bg-[var(--admin-panel-2)]">
                          <td className="whitespace-nowrap px-4 py-3 text-[var(--admin-muted)]">
                            {formatAdminDate(log.created_at, lang, true)}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-bold text-[var(--admin-text)]">{log.profiles?.full_name ?? '—'}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-lg bg-[var(--admin-panel-3)] px-2 py-1 font-mono text-[10px] font-bold text-[var(--admin-accent)]" dir="ltr">
                              {log.action}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-semibold text-[var(--admin-muted)]">{log.entity}</span>
                            {log.entity_id && (
                              <span className="ms-2 font-mono text-[10px] text-[var(--admin-faint)]" dir="ltr">
                                {log.entity_id.slice(0, 8)}…
                              </span>
                            )}
                          </td>
                          <td className="hidden px-4 py-3 md:table-cell">
                            {changed.length > 0 ? (
                              <span className="font-mono text-[10px] text-[var(--admin-muted)]" dir="ltr">
                                {changed.join(', ')}
                              </span>
                            ) : (
                              <span className="text-[var(--admin-faint)]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {auditHasMore && (
              <div className="border-t border-[var(--admin-border)] p-4 text-center">
                <button
                  type="button"
                  onClick={() => void loadAudit(false)}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-4 text-xs font-bold text-[var(--admin-muted)] transition hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> {t('admin.auditLoadMore')}
                </button>
              </div>
            )}
          </AdminSection>
        )}
      </div>
    );
  }

  function renderOverview() {
    const data = summary;
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.overview')}
          subtitle={t('admin.tab.overviewDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('overview', true)}
          refreshing={isTabLoading}
          actions={(
            <Link to="/" className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3.5 text-xs font-bold text-[var(--admin-muted)] transition hover:text-[var(--admin-text)]">
              <ArrowUpRight className="h-3.5 w-3.5" /> {t('admin.viewPlatform')}
            </Link>
          )}
        />

        {showSkeleton || !data ? (
          <AdminSkeleton cards={6} rows={4} />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
              <AdminStatCard label={t('admin.users')} value={data.users} hint={`${data.verified_users} ${t('admin.verified')}`} icon={Users} tone="blue" onClick={() => goToTab('users')} />
              <AdminStatCard label={t('admin.totalListings')} value={data.listings_total} hint={`${data.approved} ${t('status.approved')}`} icon={Ship} tone="green" onClick={() => goToTab('listings')} />
              <AdminStatCard label={t('status.pending')} value={data.pending} hint={t('admin.pendingListingsHint')} icon={Clock} tone="amber" onClick={() => goToTab('listings')} />
              <AdminStatCard label={t('admin.stores')} value={data.stores} hint={`${data.verified_stores} ${t('admin.verified')}`} icon={StoreIcon} tone="purple" onClick={() => goToTab('stores')} />
              <AdminStatCard label={t('admin.reports')} value={data.reports} hint={t('admin.openReportsHint')} icon={Flag} tone="red" onClick={() => goToTab('reports')} />
              <AdminStatCard label={t('admin.paidRevenue')} value={formatAdminMoney(data.paid_revenue)} hint={`${data.pending_payments} ${t('payment.pending')}`} icon={Wallet} tone="gold" onClick={() => goToTab('payments')} />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
              <AdminSection title={t('admin.needsAttention')} subtitle={t('admin.needsAttentionHint')} bodyClassName="p-4">
                <div className="space-y-2.5">
                  {[
                    { label: t('admin.pendingListings'), value: data.pending, icon: Clock, tone: 'amber' as AdminTone, target: 'listings' as AdminTab },
                    { label: t('admin.openReports'), value: data.reports, icon: Flag, tone: 'red' as AdminTone, target: 'reports' as AdminTab },
                    { label: t('admin.pendingPayments'), value: data.pending_payments, icon: CreditCard, tone: 'blue' as AdminTone, target: 'payments' as AdminTab },
                    { label: t('admin.pendingPromotions'), value: data.pending_promotions, icon: TrendingUp, tone: 'purple' as AdminTone, target: 'payments' as AdminTab },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.label} className="flex items-center gap-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-3.5">
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${
                          item.tone === 'amber' ? 'bg-amber-500/10 text-amber-500 ring-amber-500/20' :
                          item.tone === 'red' ? 'bg-red-500/10 text-red-500 ring-red-500/20' :
                          item.tone === 'blue' ? 'bg-sky-500/10 text-sky-500 ring-sky-500/20' :
                          'bg-violet-500/10 text-violet-500 ring-violet-500/20'
                        }`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[var(--admin-text)]">{item.label}</p>
                          <p className="mt-0.5 text-[10px] text-[var(--admin-muted)]">{item.value > 0 ? t('admin.waitingForAction') : t('admin.allClear')}</p>
                        </div>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${item.value > 0 ? 'bg-[var(--admin-accent)]/15 text-[var(--admin-accent)]' : 'bg-emerald-500/10 text-emerald-500'}`}>
                          {item.value}
                        </span>
                        <button type="button" onClick={() => goToTab(item.target)} className="rounded-lg border border-[var(--admin-border)] px-2.5 py-1.5 text-[10px] font-bold text-[var(--admin-muted)] transition hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)]">
                          {t('admin.open')}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </AdminSection>

              <AdminSection title={t('admin.quickActions')} subtitle={t('admin.quickActionsHint')} bodyClassName="p-4">
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { label: t('admin.reviewListings'), icon: Ship, target: 'listings' as AdminTab, tone: 'green' as AdminTone },
                    { label: t('admin.manageReports'), icon: Flag, target: 'reports' as AdminTab, tone: 'red' as AdminTone },
                    { label: t('admin.managePayments'), icon: CreditCard, target: 'payments' as AdminTab, tone: 'blue' as AdminTone },
                    { label: t('admin.manageUsers'), icon: Users, target: 'users' as AdminTab, tone: 'purple' as AdminTone },
                    { label: t('admin.viewStats'), icon: TrendingUp, target: 'stats' as AdminTab, tone: 'gold' as AdminTone },
                    { label: t('admin.settings'), icon: Lock, target: 'settings' as AdminTab, tone: 'slate' as AdminTone },
                  ].filter((item) => allowedTabs.includes(item.target)).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => goToTab(item.target)}
                        className="group flex items-center gap-2.5 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-3 text-start transition hover:-translate-y-0.5 hover:border-[var(--admin-border-strong)]"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--admin-panel-3)] text-[var(--admin-accent)]">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="text-[11px] font-bold text-[var(--admin-text)]">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[11px] font-bold text-[var(--admin-text)]">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.7)]" />
                      {t('admin.systemHealth')}
                    </span>
                    <AdminBadge tone="green">{t('admin.online')}</AdminBadge>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] text-[var(--admin-muted)]">
                    <span className="flex items-center gap-1.5"><Database className="h-3 w-3" /> {t('admin.database')}</span>
                    <span className="flex items-center gap-1.5"><ShieldCheck className="h-3 w-3" /> {t('admin.protected')}</span>
                    <span className="flex items-center gap-1.5"><Activity className="h-3 w-3" /> {t('admin.metricsReady')}</span>
                    <span className="flex items-center gap-1.5"><Users className="h-3 w-3" /> {data.admins} {t('admin.adminBadge')}</span>
                  </div>
                </div>
              </AdminSection>
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <AdminSection title={t('admin.statusDistribution')} subtitle={t('admin.statusDistributionHint')}>
                {renderStatusDonut(data)}
              </AdminSection>
              <AdminSection title={t('admin.topCategories')} subtitle={t('admin.topCategoriesHint')}>
                {renderCategoryBars(data)}
              </AdminSection>
            </div>

            <AdminSection title={t('admin.recentActivity')} subtitle={t('admin.recentActivityHint')} bodyClassName="p-0">
              {logs.length === 0 ? (
                <div className="p-5">
                  <AdminEmptyState icon={Inbox} title={t('admin.noActivity')} description={t('admin.noActivityHint')} />
                </div>
              ) : (
                <div className="divide-y divide-[var(--admin-border)]">
                  {logs.slice(0, 10).map((log) => (
                    <div key={log.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--admin-panel-2)] text-[var(--admin-accent)]">
                        <Activity className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[var(--admin-text)]">
                          <span className="font-mono text-[10px] text-[var(--admin-muted)]">{log.action}</span>
                          <span className="mx-1.5 text-[var(--admin-faint)]">·</span>
                          {log.entity}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[var(--admin-muted)]">
                          {log.profiles?.full_name ?? '—'} — {formatAdminDate(log.created_at, lang, true)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </AdminSection>
          </>
        )}
      </div>
    );
  }

  function renderStats() {
    const data = summary;
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.stats')}
          subtitle={t('admin.tab.statsDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('stats', true)}
          refreshing={isTabLoading}
        />
        {showSkeleton || !data ? (
          <AdminSkeleton cards={8} rows={3} />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <AdminStatCard label={t('status.approved')} value={data.approved} icon={CheckCircle2} tone="green" />
              <AdminStatCard label={t('status.pending')} value={data.pending} icon={Clock} tone="amber" />
              <AdminStatCard label={t('status.rejected')} value={data.rejected} icon={X} tone="red" />
              <AdminStatCard label={t('status.expired')} value={data.expired} icon={Clock} tone="slate" />
              <AdminStatCard label={t('admin.featured')} value={data.featured} icon={Star} tone="gold" />
              <AdminStatCard label={t('dashboard.views')} value={data.views.toLocaleString('fr-DZ')} icon={Eye} tone="blue" />
              <AdminStatCard label={t('dashboard.clicks')} value={data.phone_clicks.toLocaleString('fr-DZ')} icon={Activity} tone="purple" />
              <AdminStatCard label={t('admin.comments')} value={data.comments} icon={MessageSquare} tone="slate" />
              <AdminStatCard label={t('admin.hiddenComments')} value={data.hidden_comments} icon={EyeOff} tone="red" />
              <AdminStatCard label={t('admin.sellerReviews')} value={data.seller_reviews} icon={Star} tone="amber" />
              <AdminStatCard label={t('msg.title')} value={data.conversations} icon={MessageSquare} tone="blue" />
              <AdminStatCard label={t('admin.unreadMessages')} value={data.unread_messages} icon={Inbox} tone="purple" />
              <AdminStatCard label={t('admin.users')} value={data.users} icon={Users} tone="blue" />
              <AdminStatCard label={t('admin.verifiedUsers')} value={data.verified_users} icon={BadgeCheck} tone="green" />
              <AdminStatCard label={t('admin.bannedUsers')} value={data.banned_users} icon={ShieldOff} tone="red" />
              <AdminStatCard label={t('admin.admins')} value={data.admins} icon={ShieldCheck} tone="gold" />
              <AdminStatCard label={t('admin.stores')} value={data.stores} icon={StoreIcon} tone="purple" />
              <AdminStatCard label={t('admin.verifiedStores')} value={data.verified_stores} icon={BadgeCheck} tone="green" />
              <AdminStatCard label={t('admin.paidRevenue')} value={formatAdminMoney(data.paid_revenue)} icon={Wallet} tone="green" />
              <AdminStatCard label={t('admin.pendingPayments')} value={data.pending_payments} icon={CreditCard} tone="amber" />
              <AdminStatCard label={t('admin.activePromotions')} value={data.active_promotions} icon={TrendingUp} tone="green" />
              <AdminStatCard label={t('admin.pendingPromotions')} value={data.pending_promotions} icon={Clock} tone="amber" />
              <AdminStatCard label={t('admin.reports')} value={data.reports} icon={Flag} tone="red" />
              <AdminStatCard label={t('stores.reviews')} value={data.reviews} icon={Star} tone="gold" />
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <AdminSection title={t('admin.statusDistribution')} subtitle={t('admin.statusDistributionHint')}>
                {renderStatusDonut(data)}
              </AdminSection>
              <AdminSection title={t('admin.topCategories')} subtitle={t('admin.topCategoriesHint')}>
                {renderCategoryBars(data)}
              </AdminSection>
            </div>

            <AdminSection
              title={t('admin.analyticsGrowth')}
              subtitle={t('admin.analyticsGrowthHint')}
              actions={(
                <div className="flex items-center gap-1.5">
                  {[7, 30, 90].map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => void changeAnalyticsRange(days)}
                      className={`rounded-lg px-2.5 py-1.5 text-[10px] font-extrabold transition ${
                        analyticsDays === days
                          ? 'bg-[var(--admin-accent)]/15 text-[var(--admin-accent)]'
                          : 'text-[var(--admin-muted)] hover:bg-[var(--admin-panel-3)] hover:text-[var(--admin-text)]'
                      }`}
                    >
                      {t(days === 7 ? 'admin.last7' : days === 30 ? 'admin.last30' : 'admin.last90')}
                    </button>
                  ))}
                </div>
              )}
            >
              {analytics ? renderGrowthChart(analytics) : <AdminSkeleton rows={2} cards={0} />}
              {analytics && (
                <div className="mt-4 grid gap-3 border-t border-[var(--admin-border)] pt-4 text-center sm:grid-cols-3">
                  <div>
                    <p className="text-lg font-extrabold text-[var(--admin-text)]">{analytics.period_users.toLocaleString('fr-DZ')}</p>
                    <p className="text-[10px] font-semibold text-[var(--admin-muted)]">{t('admin.analyticsPeriodUsers')}</p>
                  </div>
                  <div>
                    <p className="text-lg font-extrabold text-[var(--admin-text)]">{analytics.period_listings.toLocaleString('fr-DZ')}</p>
                    <p className="text-[10px] font-semibold text-[var(--admin-muted)]">{t('admin.analyticsPeriodListings')}</p>
                  </div>
                  <div>
                    <p className="text-lg font-extrabold text-[var(--admin-text)]">{formatAdminMoney(analytics.period_revenue)}</p>
                    <p className="text-[10px] font-semibold text-[var(--admin-muted)]">{t('admin.analyticsPeriodRevenue')}</p>
                  </div>
                </div>
              )}
            </AdminSection>

            <AdminSection title={t('admin.analyticsWilayas')} subtitle={t('admin.analyticsWilayasHint')}>
              {analytics ? renderWilayaBars(analytics) : <AdminSkeleton rows={2} cards={0} />}
            </AdminSection>
          </>
        )}
      </div>
    );
  }

  function renderListings() {
    const filteredAll = allListings.filter((listing) => {
      const needle = listingSearch.trim().toLowerCase();
      const matchesSearch = !needle
        || listing.title.toLowerCase().includes(needle)
        || listing.listing_number.toLowerCase().includes(needle)
        || (listing.profiles?.full_name ?? '').toLowerCase().includes(needle);
      const matchesStatus = listingStatus === 'all' || listing.status === listingStatus;
      return matchesSearch && matchesStatus;
    });

    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.listings')}
          subtitle={t('admin.tab.listingsDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('listings', true)}
          refreshing={isTabLoading}
          actions={(
            <label className="flex h-10 items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3 text-[11px] font-bold text-[var(--admin-muted)]">
              {t('admin.duration')}
              <input
                type="number"
                min={1}
                max={90}
                value={featDays}
                onChange={(event) => setFeatDays(Number(event.target.value))}
                className="w-14 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-bg-2)] px-1.5 py-1 text-center text-xs font-extrabold text-[var(--admin-text)] outline-none"
              />
              {t('admin.daysShort')}
            </label>
          )}
        />

        {showSkeleton ? (
          <AdminSkeleton cards={0} rows={5} />
        ) : (
          <>
            <AdminSection
              title={`${t('status.pending')} (${pendingListings.length})`}
              subtitle={t('admin.pendingReviewHint')}
              actions={<AdminBadge tone={pendingListings.length > 0 ? 'amber' : 'green'}>{pendingListings.length > 0 ? t('admin.waitingForAction') : t('admin.allClear')}</AdminBadge>}
              bodyClassName="p-4"
            >
              {pendingListings.length === 0 ? (
                <AdminEmptyState icon={CheckCircle2} title={t('admin.noPendingListings')} description={t('admin.noPendingListingsHint')} />
              ) : (
                <div className="space-y-3">
                  {pendingListings.map((listing) => (
                    <div key={listing.id} className="flex flex-col gap-4 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-3.5 sm:flex-row sm:items-center">
                      <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-[var(--admin-panel-3)]">
                        {listing.listing_images?.[0] ? (
                          <img src={listing.listing_images[0].url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--admin-faint)]"><Ship className="h-6 w-6" /></div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <button type="button" onClick={() => { setReviewInitialReject(false); setReviewListing(listing); }} className="text-start text-sm font-extrabold text-[var(--admin-text)] hover:text-[var(--admin-accent)]">
                          {listing.title}
                        </button>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--admin-muted)]">
                          <span className="font-mono text-[10px]">{listing.listing_number}</span>
                          <span>·</span>
                          <span>{listing.profiles?.full_name ?? '—'}</span>
                          <span>·</span>
                          <span>{localizeName(listing.categories, lang) || '—'}</span>
                          <span>·</span>
                          <span>{formatAdminMoney(listing.price, t('common.dzd'))}</span>
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[var(--admin-faint)]">
                          <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {wilayaLabel(listing.wilaya, lang)}</span>
                          <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {formatAdminDate(listing.created_at, lang)}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => { setReviewInitialReject(false); setReviewListing(listing); }} className="btn-secondary !px-3 !py-2 text-xs">
                          <Eye className="h-3.5 w-3.5" /> {t('admin.review')}
                        </button>
                        <button type="button" onClick={() => void moderate(listing.id, 'approved')} className="btn-primary !px-3 !py-2 text-xs">
                          <Check className="h-3.5 w-3.5" /> {t('admin.approve')}
                        </button>
                        <button type="button" onClick={() => { setReviewInitialReject(true); setReviewListing(listing); }} className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-500 transition hover:bg-red-500/15 dark:text-red-300">
                          <X className="h-3.5 w-3.5" /> {t('admin.reject')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </AdminSection>

            <AdminSection
              title={`${t('admin.allListings')} (${allListings.length})`}
              subtitle={t('admin.allListingsHint')}
              bodyClassName="p-0"
              actions={(
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
                    <input
                      value={listingSearch}
                      onChange={(event) => setListingSearch(event.target.value)}
                      placeholder={t('admin.searchListings')}
                      className="h-9 w-48 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] text-xs text-[var(--admin-text)] outline-none placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3"
                    />
                  </div>
                  <select
                    value={listingStatus}
                    onChange={(event) => setListingStatus(event.target.value as typeof listingStatus)}
                    className="h-9 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] px-2.5 text-xs font-semibold text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]/60"
                    aria-label={t('admin.filterStatus')}
                  >
                    <option value="all">{t('admin.allStatuses')}</option>
                    {(['approved', 'rejected', 'expired', 'draft'] as const).map((status) => (
                      <option key={status} value={status}>{t(`status.${status}`)}</option>
                    ))}
                  </select>
                </div>
              )}
            >
              {filteredAll.length === 0 ? (
                <div className="p-5">
                  <AdminEmptyState icon={Ship} title={t('admin.noListings')} description={t('admin.noListingsHint')} />
                </div>
              ) : (
                <div className="divide-y divide-[var(--admin-border)]">
                  {filteredAll.map((listing) => (
                    <div key={listing.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" onClick={() => void openListingPreview(listing.id)} className="truncate text-start text-sm font-bold text-[var(--admin-text)] hover:text-[var(--admin-accent)]">
                            {listing.title}
                          </button>
                          <AdminBadge tone={statusTone(listing.status)}>{t(`status.${listing.status}`)}</AdminBadge>
                          {listing.is_featured && <AdminBadge tone="gold"><Star className="h-2.5 w-2.5" /> {t('admin.featured')}</AdminBadge>}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--admin-muted)]">
                          <span className="font-mono">{listing.listing_number}</span>
                          <span>·</span>
                          <span>{listing.profiles?.full_name ?? '—'}</span>
                          <span>·</span>
                          <span>{formatAdminMoney(listing.price, t('common.dzd'))}</span>
                          <span>·</span>
                          <span>{listing.views} {t('dashboard.views')}</span>
                          <span>·</span>
                          <span>{formatAdminDate(listing.created_at, lang)}</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-1.5">
                        <button type="button" onClick={() => void toggleFeatured(listing, !listing.is_featured)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                          <Star className={`h-3 w-3 ${listing.is_featured ? 'fill-current text-amber-500' : ''}`} />
                          {listing.is_featured ? t('admin.unfeatured') : t('admin.featured')}
                        </button>
                        <button type="button" onClick={() => void openListingPreview(listing.id)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                          <Eye className="h-3 w-3" /> {t('admin.view')}
                        </button>
                        <button type="button" onClick={() => void deleteListing(listing.id)} className="inline-flex items-center gap-1 rounded-xl border border-red-500/20 bg-red-500/5 px-2.5 py-1.5 text-[10px] font-bold text-red-500 transition hover:bg-red-500/10 dark:text-red-300">
                          <Trash2 className="h-3 w-3" /> {t('admin.delete')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </AdminSection>
          </>
        )}
      </div>
    );
  }

  function renderStores() {
    const needle = storeSearch.trim().toLowerCase();
    const filteredStores = stores.filter((store) => !needle || store.name.toLowerCase().includes(needle) || store.wilaya.toLowerCase().includes(needle));
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.stores')}
          subtitle={t('admin.tab.storesDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('stores', true)}
          refreshing={isTabLoading}
          actions={(
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
              <input
                value={storeSearch}
                onChange={(event) => setStoreSearch(event.target.value)}
                placeholder={t('admin.searchStores')}
                className="h-10 w-56 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] text-xs text-[var(--admin-text)] outline-none placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3"
              />
            </div>
          )}
        />
        {showSkeleton ? (
          <AdminSkeleton cards={6} />
        ) : filteredStores.length === 0 ? (
          <AdminEmptyState icon={StoreIcon} title={t('admin.noStores')} description={t('admin.noStoresHint')} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredStores.map((store) => (
              <div key={store.id} className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5 shadow-[var(--admin-shadow)]">
                <div className="flex items-start gap-3">
                  {store.logo_url ? (
                    <img src={store.logo_url} alt="" className="h-12 w-12 rounded-xl object-cover ring-1 ring-[var(--admin-border)]" />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--admin-panel-3)] text-[var(--admin-accent)]"><StoreIcon className="h-5 w-5" /></span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Link to={`/stores/${store.slug}`} className="truncate text-sm font-extrabold text-[var(--admin-text)] hover:text-[var(--admin-accent)]">{store.name}</Link>
                      {store.is_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" />}
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-[10px] text-[var(--admin-muted)]"><MapPin className="h-3 w-3" /> {wilayaLabel(store.wilaya, lang)}</p>
                    <p className="mt-1 flex items-center gap-1 text-[10px] text-amber-500"><Star className="h-3 w-3 fill-current" /> {store.rating_count > 0 ? `${store.rating_avg} (${store.rating_count})` : '—'}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {store.is_featured && <AdminBadge tone="gold">{t('admin.featured')}</AdminBadge>}
                    <AdminBadge tone={store.is_verified ? 'green' : 'slate'}>{store.is_verified ? t('admin.verified') : t('admin.unverified')}</AdminBadge>
                  </div>
                </div>
                {store.description && <p className="mt-3 line-clamp-2 text-xs leading-5 text-[var(--admin-muted)]">{store.description}</p>}
                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--admin-border)] pt-3">
                  <button type="button" onClick={() => void toggleVerify(store)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                    <ShieldCheck className="h-3 w-3" /> {store.is_verified ? t('admin.unverify') : t('admin.verify')}
                  </button>
                  <button type="button" onClick={() => void featureStore(store, !store.is_featured)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                    <Star className={`h-3 w-3 ${store.is_featured ? 'fill-current text-amber-500' : ''}`} /> {store.is_featured ? t('admin.unfeatured') : t('admin.featured')}
                  </button>
                  <Link to={`/stores/${store.slug}`} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                    <Eye className="h-3 w-3" /> {t('admin.view')}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  function renderUsers() {
    const needle = userSearch.trim().toLowerCase();
    const filteredUsers = users.filter((user) => {
      const matchesSearch = !needle
        || user.full_name.toLowerCase().includes(needle)
        || (user.wilaya ?? '').toLowerCase().includes(needle)
        || (user.admin_members?.email ?? '').toLowerCase().includes(needle);
      const matchesFilter = userFilter === 'all'
        || (userFilter === 'verified' && user.is_verified)
        || (userFilter === 'banned' && user.is_banned)
        || (userFilter === 'admins' && user.role === 'admin');
      return matchesSearch && matchesFilter;
    });
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.users')}
          subtitle={t('admin.tab.usersDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('users', true)}
          refreshing={isTabLoading}
          actions={(
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
                <input
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder={t('admin.searchUsers')}
                  className="h-10 w-52 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] text-xs text-[var(--admin-text)] outline-none placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3"
                />
              </div>
              <select
                value={userFilter}
                onChange={(event) => setUserFilter(event.target.value as typeof userFilter)}
                className="h-10 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] px-2.5 text-xs font-semibold text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]/60"
                aria-label={t('admin.filterUsers')}
              >
                <option value="all">{t('admin.allUsers')}</option>
                <option value="verified">{t('admin.verified')}</option>
                <option value="banned">{t('admin.banned')}</option>
                <option value="admins">{t('admin.admins')}</option>
              </select>
            </div>
          )}
        />
        {showSkeleton ? (
          <AdminSkeleton cards={0} rows={6} />
        ) : filteredUsers.length === 0 ? (
          <AdminEmptyState icon={Users} title={t('admin.noUsers')} description={t('admin.noUsersHint')} />
        ) : (
          <div className="space-y-2.5">
            {filteredUsers.map((user) => (
              <div key={user.id} className="flex flex-col gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4 shadow-[var(--admin-shadow)] sm:flex-row sm:items-center">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--admin-accent)]/25 to-[var(--admin-panel-3)] text-sm font-extrabold text-[var(--admin-accent)] ring-1 ring-[var(--admin-accent)]/15">
                  {user.full_name.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-extrabold text-[var(--admin-text)]">{user.full_name}</p>
                    {user.is_verified && <BadgeCheck className="h-3.5 w-3.5 text-emerald-500" />}
                    {user.role === 'admin' && <AdminBadge tone="gold"><ShieldCheck className="h-2.5 w-2.5" /> {t('admin.adminBadge')}</AdminBadge>}
                    {user.is_banned && <AdminBadge tone="red"><ShieldOff className="h-2.5 w-2.5" /> {t('admin.banned')}</AdminBadge>}
                  </div>
                  <p className="mt-1 truncate text-[10px] text-[var(--admin-muted)]" dir="ltr">
                    {user.admin_members?.email ?? '—'}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--admin-faint)]">
                    <span>{wilayaLabel(user.wilaya, lang) || '—'}</span>
                    <span>·</span>
                    <span>{formatAdminDate(user.created_at, lang)}</span>
                    {user.is_banned && banReasons[user.id] && (
                      <><span>·</span><span className="text-red-500 dark:text-red-300">{banReasons[user.id]}</span></>
                    )}
                  </p>
                </div>
                {user.role !== 'admin' && (
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <button type="button" onClick={() => void toggleUserVerified(user)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                      <BadgeCheck className="h-3 w-3" /> {user.is_verified ? t('admin.unverified') : t('admin.verified')}
                    </button>
                    {user.id !== profile?.id && (
                      <button
                        type="button"
                        onClick={() => user.is_banned ? void toggleUserBan(user) : setBanTarget(user)}
                        className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[10px] font-bold transition ${
                          user.is_banned
                            ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-500 hover:bg-emerald-500/10'
                            : 'border-red-500/20 bg-red-500/5 text-red-500 hover:bg-red-500/10 dark:text-red-300'
                        }`}
                      >
                        {user.is_banned ? <ShieldCheck className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                        {user.is_banned ? t('admin.unban') : t('admin.ban')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  function renderPayments() {
    const filteredPayments = payments.filter((payment) => paymentFilter === 'all' || payment.status === paymentFilter);
    const promoStatusLabel = (status: ListingPromotion['status']) => (
      status === 'active' ? t('subscription.active')
        : status === 'cancelled' ? t('subscription.cancelled')
        : status === 'expired' ? t('subscription.expired')
        : t('status.pending')
    );
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.payments')}
          subtitle={t('admin.tab.paymentsDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('payments', true)}
          refreshing={isTabLoading}
          actions={(
            <select
              value={paymentFilter}
              onChange={(event) => setPaymentFilter(event.target.value as typeof paymentFilter)}
              className="h-10 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] px-2.5 text-xs font-semibold text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]/60"
              aria-label={t('admin.filterPayments')}
            >
              <option value="all">{t('admin.allPayments')}</option>
              {(['pending', 'paid', 'refunded', 'failed'] as const).map((status) => (
                <option key={status} value={status}>{t(`payment.${status}`)}</option>
              ))}
            </select>
          )}
        />
        {showSkeleton ? (
          <AdminSkeleton cards={0} rows={5} />
        ) : filteredPayments.length === 0 ? (
          <AdminEmptyState icon={CreditCard} title={t('admin.noPayments')} description={t('admin.noPaymentsHint')} />
        ) : (
          <div className="space-y-2.5">
            {filteredPayments.map((payment) => {
              const promotion = adminPromotions.find((item) => item.payment_id === payment.id);
              return (
                <div key={payment.id} className="flex flex-col gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4 shadow-[var(--admin-shadow)] sm:flex-row sm:items-center">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1 ${
                    payment.status === 'paid' ? 'bg-emerald-500/10 text-emerald-500 ring-emerald-500/20' :
                    payment.status === 'pending' ? 'bg-amber-500/10 text-amber-500 ring-amber-500/20' :
                    'bg-red-500/10 text-red-500 ring-red-500/20'
                  }`}>
                    <Wallet className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-extrabold text-[var(--admin-text)]">{payment.profiles?.full_name ?? '—'}</p>
                      <AdminBadge tone={statusTone(payment.status)}>{t(`payment.${payment.status}`)}</AdminBadge>
                      {promotion && <AdminBadge tone="purple">{t('admin.listingPromotion')}</AdminBadge>}
                      {payment.proof_url && <AdminBadge tone="blue">{t('admin.proofAttached')}</AdminBadge>}
                    </div>
                    <p className="mt-1 text-[11px] font-semibold text-[var(--admin-accent)]">
                      {formatAdminMoney(payment.amount, payment.currency)}
                      <span className="mx-1.5 text-[var(--admin-faint)]">·</span>
                      <span className="text-[var(--admin-muted)]">{t(`payment.${payment.method}`)}</span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-[var(--admin-muted)]">
                      {promotion
                        ? `${promotion.listings?.title ?? '—'} (${promoStatusLabel(promotion.status)})`
                        : (payment.subscriptions?.plans?.name_ar || payment.subscriptions?.plans?.name || '—')}
                      {' — '}
                      {formatAdminDate(payment.created_at, lang, true)}
                      {payment.reference ? ` — ${payment.reference}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    {payment.proof_url && (
                      <button
                        type="button"
                        onClick={() => void openPaymentProof(payment.proof_url!)}
                        className="btn-secondary !px-3 !py-2 text-[10px]"
                      >
                        <Paperclip className="h-3 w-3" /> {t('admin.viewProof')}
                      </button>
                    )}
                    {payment.status === 'pending' && (
                      <button type="button" onClick={() => void updatePaymentStatus(payment, 'paid')} className="btn-primary !px-3 !py-2 text-[10px]">
                        <Check className="h-3 w-3" /> {t('admin.markPaid')}
                      </button>
                    )}
                    {payment.status === 'paid' && (
                      <button type="button" onClick={() => void updatePaymentStatus(payment, 'refunded')} className="btn-secondary !px-3 !py-2 text-[10px] text-red-500 dark:text-red-300">
                        <RotateCcw className="h-3 w-3" /> {t('admin.markRefunded')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <AdminSection title={t('admin.promotions')} subtitle={t('admin.promotionsHint')} bodyClassName="p-4">
          {adminPromotions.length === 0 ? (
            <AdminEmptyState icon={TrendingUp} title={t('admin.noPromotions')} description={t('admin.noPromotionsHint')} />
          ) : (
            <div className="grid gap-2.5 md:grid-cols-2">
              {adminPromotions.map((promotion) => (
                <div key={promotion.id} className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <button type="button" onClick={() => void openListingPreview(promotion.listing_id)} className="truncate text-start text-xs font-bold text-[var(--admin-text)] hover:text-[var(--admin-accent)]">
                      {promotion.listings?.title ?? '—'}
                    </button>
                    <AdminBadge tone={promotion.status === 'active' ? 'green' : promotion.status === 'pending' ? 'amber' : 'slate'}>
                      {promoStatusLabel(promotion.status)}
                    </AdminBadge>
                  </div>
                  <p className="mt-1.5 text-[10px] text-[var(--admin-muted)]">
                    {formatAdminMoney(promotion.amount, promotion.currency)} · {promotion.duration_days} {t('admin.daysShort')}
                    {promotion.listings?.listing_number ? ` · ${promotion.listings.listing_number}` : ''}
                  </p>
                  <p className="mt-1 text-[10px] text-[var(--admin-faint)]">
                    {promotion.starts_at ? formatAdminDate(promotion.starts_at, lang) : '—'} → {promotion.ends_at ? formatAdminDate(promotion.ends_at, lang) : '—'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </AdminSection>
      </div>
    );
  }

  function renderPlans() {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.plans')}
          subtitle={t('admin.tab.plansDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('plans', true)}
          refreshing={isTabLoading}
        />
        {showSkeleton ? (
          <AdminSkeleton cards={0} rows={4} />
        ) : (
          <>
            <AdminSection
              title={planForm.id ? t('admin.editPlan') : t('admin.addPlan')}
              subtitle={t('admin.planFormHint')}
              actions={(
                <button type="button" onClick={resetPlanForm} className="btn-secondary !px-3 !py-2 text-xs">
                  <Plus className="h-3.5 w-3.5" /> {t('admin.addPlan')}
                </button>
              )}
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="label">{t('admin.planName')}</label>
                  <input className="input" value={planForm.name} onChange={(event) => setPlanForm({ ...planForm, name: event.target.value })} />
                </div>
                <div>
                  <label className="label">{t('admin.planNameAr')}</label>
                  <input className="input" dir="rtl" value={planForm.name_ar} onChange={(event) => setPlanForm({ ...planForm, name_ar: event.target.value })} />
                </div>
                <div>
                  <label className="label">{t('admin.planPrice')}</label>
                  <input className="input" type="number" min={0} step="0.01" value={planForm.price} onChange={(event) => setPlanForm({ ...planForm, price: event.target.value })} />
                </div>
                <div>
                  <label className="label">{t('admin.planCurrency')}</label>
                  <input className="input" value={planForm.currency} onChange={(event) => setPlanForm({ ...planForm, currency: event.target.value })} />
                </div>
                <div>
                  <label className="label">{t('admin.duration')}</label>
                  <input className="input" type="number" min={1} value={planForm.duration_days} onChange={(event) => setPlanForm({ ...planForm, duration_days: event.target.value })} />
                </div>
                <div>
                  <label className="label">{t('admin.planMaxListings')}</label>
                  <input className="input" type="number" min={0} value={planForm.max_listings} onChange={(event) => setPlanForm({ ...planForm, max_listings: event.target.value })} />
                </div>
                <div>
                  <label className="label">{t('admin.planFeaturedSlots')}</label>
                  <input className="input" type="number" min={0} value={planForm.featured_slots} onChange={(event) => setPlanForm({ ...planForm, featured_slots: event.target.value })} />
                </div>
                <div>
                  <label className="label">{t('admin.planSort')}</label>
                  <input className="input" type="number" value={planForm.sort_order} onChange={(event) => setPlanForm({ ...planForm, sort_order: event.target.value })} />
                </div>
                <div className="flex items-end pb-1">
                  <div className="flex w-full items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] px-3.5 py-2.5">
                    <span className="text-xs font-bold text-[var(--admin-text)]">{t('admin.planActive')}</span>
                    <AdminToggle checked={planForm.is_active} onChange={() => setPlanForm({ ...planForm, is_active: !planForm.is_active })} label={t('admin.planActive')} />
                  </div>
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="label">{t('admin.planFeatures')}</label>
                  <textarea className="input min-h-24" value={planForm.features} onChange={(event) => setPlanForm({ ...planForm, features: event.target.value })} />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => void savePlan()} disabled={savingPlan} className="btn-primary">
                  {savingPlan ? <AdminSpinner /> : <Check className="h-4 w-4" />}
                  {t('admin.savePlan')}
                </button>
                {planForm.id && (
                  <button type="button" onClick={resetPlanForm} className="btn-secondary">{t('common.cancel')}</button>
                )}
              </div>
            </AdminSection>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {plans.length === 0 ? (
                <div className="md:col-span-2 xl:col-span-3">
                  <AdminEmptyState icon={Layers} title={t('admin.noPlans')} description={t('admin.noPlansHint')} />
                </div>
              ) : plans.map((plan) => (
                <div key={plan.id} className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5 shadow-[var(--admin-shadow)]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-[var(--admin-text)]">{plan.name_ar}</p>
                      <p className="truncate text-[10px] text-[var(--admin-muted)]">{plan.name}</p>
                    </div>
                    <AdminBadge tone={plan.is_active ? 'green' : 'red'}>{plan.is_active ? t('admin.planActive') : t('admin.planInactive')}</AdminBadge>
                  </div>
                  <p className="mt-3 text-2xl font-extrabold text-[var(--admin-accent)]">
                    {formatAdminMoney(plan.price, plan.currency)}
                  </p>
                  <p className="mt-1 text-[10px] text-[var(--admin-muted)]">
                    {plan.duration_days} {t('admin.daysShort')} · {plan.max_listings} {t('admin.listings')} · {plan.featured_slots} {t('admin.featured')}
                  </p>
                  {(plan.features ?? []).length > 0 && (
                    <ul className="mt-3 space-y-1.5 border-t border-[var(--admin-border)] pt-3">
                      {plan.features.map((feature, index) => (
                        <li key={index} className="flex items-start gap-1.5 text-[10px] text-[var(--admin-muted)]">
                          <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" /> {feature}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-4 flex gap-1.5">
                    <button type="button" onClick={() => editPlan(plan)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                      <Pencil className="h-3 w-3" /> {t('admin.editPlan')}
                    </button>
                    <button type="button" onClick={() => void deletePlan(plan)} className="inline-flex items-center gap-1 rounded-xl border border-red-500/20 bg-red-500/5 px-2.5 py-1.5 text-[10px] font-bold text-red-500 transition hover:bg-red-500/10 dark:text-red-300">
                      <Trash2 className="h-3 w-3" /> {t('admin.deletePlan')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  function renderSubscriptions() {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.subscriptions')}
          subtitle={t('admin.tab.subscriptionsDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('subscriptions', true)}
          refreshing={isTabLoading}
        />
        {showSkeleton ? (
          <AdminSkeleton cards={0} rows={5} />
        ) : (
          <>
            <AdminSection title={t('admin.subFormTitle')} subtitle={t('admin.subFormHint')}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="label">{t('admin.subUser')}</label>
                  <select className="input" value={subForm.user_id} onChange={(event) => setSubForm({ ...subForm, user_id: event.target.value })}>
                    <option value="">{t('admin.select')}</option>
                    {users.map((user) => <option key={user.id} value={user.id}>{user.full_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">{t('admin.subPlan')}</label>
                  <select className="input" value={subForm.plan_id} onChange={(event) => handleSubPlanChange(event.target.value)}>
                    <option value="">{t('admin.select')}</option>
                    {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name_ar} / {plan.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">{t('dashboard.status')}</label>
                  <select className="input" value={subForm.status} onChange={(event) => setSubForm({ ...subForm, status: event.target.value as Subscription['status'] })}>
                    {(['pending', 'active', 'expired', 'cancelled'] as const).map((status) => (
                      <option key={status} value={status}>{t(`subscription.${status}`)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">{t('admin.subEnds')}</label>
                  <input type="datetime-local" className="input" value={subForm.ends_at} onChange={(event) => setSubForm({ ...subForm, ends_at: event.target.value })} />
                </div>
              </div>
              <button type="button" onClick={() => void addSubscription()} disabled={savingSub} className="btn-primary mt-4">
                {savingSub ? <AdminSpinner /> : <Plus className="h-4 w-4" />}
                {t('admin.addSubscription')}
              </button>
            </AdminSection>

            <AdminSection title={`${t('admin.subscriptions')} (${subscriptions.length})`} subtitle={t('admin.subscriptionsHint')} bodyClassName="p-4">
              {subscriptions.length === 0 ? (
                <AdminEmptyState icon={RefreshCw} title={t('admin.noSubscriptions')} description={t('admin.noSubscriptionsHint')} />
              ) : (
                <div className="space-y-2.5">
                  {subscriptions.map((sub) => (
                    <div key={sub.id} className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-3.5">
                      <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-[var(--admin-text)]">{sub.profiles?.full_name ?? '—'}</p>
                          <p className="mt-1 text-[10px] text-[var(--admin-muted)]">
                            {sub.stores?.name ? `${t('admin.subStore')}: ${sub.stores.name} — ` : ''}
                            {formatAdminDate(sub.starts_at, lang)} → {formatAdminDate(sub.ends_at, lang)}
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--admin-faint)]">{formatAdminDate(sub.created_at, lang, true)}</p>
                        </div>
                        <label className="text-[10px] font-bold text-[var(--admin-muted)]">
                          <span className="mb-1 block">{t('admin.subPlan')}</span>
                          <select className="input !py-1.5 text-xs" value={sub.plan_id} onChange={(event) => void updateSubscription(sub, { plan_id: event.target.value })}>
                            {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name_ar} / {plan.name}</option>)}
                          </select>
                        </label>
                        <label className="text-[10px] font-bold text-[var(--admin-muted)]">
                          <span className="mb-1 block">{t('dashboard.status')}</span>
                          <select className="input !py-1.5 text-xs" value={sub.status} onChange={(event) => void updateSubscription(sub, { status: event.target.value as Subscription['status'] })}>
                            {(['pending', 'active', 'expired', 'cancelled'] as const).map((status) => (
                              <option key={status} value={status}>{t(`subscription.${status}`)}</option>
                            ))}
                          </select>
                        </label>
                        <label className="text-[10px] font-bold text-[var(--admin-muted)]">
                          <span className="mb-1 block">{t('admin.subEnds')}</span>
                          <input
                            key={sub.ends_at}
                            type="datetime-local"
                            className="input !py-1.5 text-xs"
                            defaultValue={toDateTimeInput(sub.ends_at)}
                            onBlur={(event) => {
                              if (!event.target.value) return;
                              const next = new Date(event.target.value);
                              if (!Number.isNaN(next.getTime())) void updateSubscription(sub, { ends_at: next.toISOString() });
                            }}
                          />
                        </label>
                        <button type="button" onClick={() => void deleteSubscription(sub)} className="btn-secondary !p-2 text-red-500 dark:text-red-300" aria-label={t('admin.subDeleteConfirm')}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </AdminSection>
          </>
        )}
      </div>
    );
  }

  function renderComments() {
    const needle = commentSearch.trim().toLowerCase();
    const filteredComments = allComments.filter((comment) => (
      !needle
      || comment.body.toLowerCase().includes(needle)
      || (comment.profiles?.full_name ?? '').toLowerCase().includes(needle)
      || (comment.listings?.title ?? '').toLowerCase().includes(needle)
    ));
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.comments')}
          subtitle={t('admin.tab.commentsDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('comments', true)}
          refreshing={isTabLoading}
          actions={(
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
              <input
                value={commentSearch}
                onChange={(event) => setCommentSearch(event.target.value)}
                placeholder={t('admin.searchComments')}
                className="h-10 w-56 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] text-xs text-[var(--admin-text)] outline-none placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3"
              />
            </div>
          )}
        />
        {showSkeleton ? (
          <AdminSkeleton cards={0} rows={6} />
        ) : filteredComments.length === 0 ? (
          <AdminEmptyState icon={MessageSquare} title={t('admin.noComments')} description={t('admin.noCommentsHint')} />
        ) : (
          <div className="space-y-2.5">
            {filteredComments.map((comment) => (
              <div key={comment.id} className={`rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4 shadow-[var(--admin-shadow)] ${comment.is_hidden ? 'opacity-60' : ''}`}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-[var(--admin-text)]">
                      {comment.profiles?.full_name ?? '—'}
                      {comment.is_hidden && <AdminBadge tone="red"><EyeOff className="h-2.5 w-2.5" /> {t('admin.hidden')}</AdminBadge>}
                      <span className="text-[10px] font-normal text-[var(--admin-muted)]">{formatAdminDate(comment.created_at, lang, true)}</span>
                    </p>
                    <p className="mt-1.5 break-words text-sm leading-6 text-[var(--admin-text)]">{comment.body}</p>
                    {comment.listings && (
                      <button type="button" onClick={() => void openListingPreview(comment.listing_id)} className="mt-1 inline-block max-w-full truncate text-start text-[10px] font-semibold text-[var(--admin-accent)] hover:underline">
                        {comment.listings.title}
                      </button>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => void toggleCommentHidden(comment)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                      {comment.is_hidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      {comment.is_hidden ? t('admin.showComment') : t('admin.hideComment')}
                    </button>
                    <button type="button" onClick={() => void deleteComment(comment.id)} className="inline-flex items-center gap-1 rounded-xl border border-red-500/20 bg-red-500/5 px-2.5 py-1.5 text-[10px] font-bold text-red-500 transition hover:bg-red-500/10 dark:text-red-300">
                      <Trash2 className="h-3 w-3" /> {t('admin.delete')}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  function renderReports() {
    const needle = reportSearch.trim().toLowerCase();
    const filteredReports = reports.filter((report) => (
      !needle
      || (report.listings?.title ?? '').toLowerCase().includes(needle)
      || (report.listings?.listing_number ?? '').toLowerCase().includes(needle)
      || (report.profiles?.full_name ?? '').toLowerCase().includes(needle)
      || report.reason.toLowerCase().includes(needle)
      || (report.description ?? '').toLowerCase().includes(needle)
    ));
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.reports')}
          subtitle={t('admin.tab.reportsDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('reports', true)}
          refreshing={isTabLoading}
          actions={(
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
              <input
                value={reportSearch}
                onChange={(event) => setReportSearch(event.target.value)}
                placeholder={t('admin.searchReports')}
                className="h-10 w-56 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] text-xs text-[var(--admin-text)] outline-none placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3"
              />
            </div>
          )}
        />
        {showSkeleton ? (
          <AdminSkeleton cards={0} rows={5} />
        ) : filteredReports.length === 0 ? (
          <AdminEmptyState icon={Flag} title={t('admin.noReports')} description={t('admin.noReportsHint')} />
        ) : (
          <div className="space-y-2.5">
            {filteredReports.map((report) => (
              <div key={report.id} className="flex flex-col gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4 shadow-[var(--admin-shadow)] sm:flex-row sm:items-center">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-500/10 text-red-500 ring-1 ring-red-500/20 dark:text-red-300">
                  <Flag className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-[var(--admin-text)]">
                    {t(`report.${report.reason}`)}
                    <span className="mx-1.5 text-[var(--admin-faint)]">·</span>
                    <span className="font-mono text-[10px] font-normal text-[var(--admin-muted)]">{report.listings?.listing_number}</span>
                  </p>
                  <button type="button" onClick={() => void openListingPreview(report.listing_id)} className="mt-1 block max-w-full truncate text-start text-sm font-semibold text-[var(--admin-accent)] hover:underline">
                    {report.listings?.title}
                  </button>
                  {report.description && <p className="mt-1 text-xs leading-5 text-[var(--admin-muted)]">{report.description}</p>}
                  <p className="mt-1 text-[10px] text-[var(--admin-faint)]">{report.profiles?.full_name ?? '—'} — {formatAdminDate(report.created_at, lang)}</p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button type="button" onClick={() => void resolveReport(report, 'delete')} className="inline-flex items-center gap-1 rounded-xl border border-red-500/20 bg-red-500/5 px-3 py-2 text-[10px] font-bold text-red-500 transition hover:bg-red-500/10 dark:text-red-300">
                    <Trash2 className="h-3 w-3" /> {t('admin.resolve')}
                  </button>
                  <button type="button" onClick={() => void resolveReport(report, 'dismiss')} className="btn-secondary !px-3 !py-2 text-[10px]">{t('admin.dismiss')}</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  function renderDirectory() {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.directory')}
          subtitle={t('admin.tab.directoryDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('directory', true)}
          refreshing={isTabLoading}
        />
        {showSkeleton ? (
          <AdminSkeleton cards={0} rows={5} />
        ) : (
          <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
            <AdminSection title={t('admin.addDirectoryEntry')} subtitle={t('admin.addDirectoryEntryHint')}>
              <form onSubmit={(event) => void addDirectoryEntry(event)} className="space-y-3.5">
                <div>
                  <label className="label">{t('admin.dirType')}</label>
                  <select className="input" value={dirForm.type} onChange={(event) => setDirForm({ ...dirForm, type: event.target.value as DirectoryEntry['type'] })}>
                    <option value="port">{t('dir.ports')}</option>
                    <option value="directorate">{t('dir.directorates')}</option>
                    <option value="rescue_center">{t('dir.rescue')}</option>
                    <option value="safety">{t('dir.safety')}</option>
                    <option value="document">{t('dir.documents')}</option>
                  </select>
                </div>
                <div>
                  <label className="label">{t('admin.dirName')} *</label>
                  <input className="input" required value={dirForm.name} onChange={(event) => setDirForm({ ...dirForm, name: event.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="label">{t('listings.wilaya')}</label>
                    <input className="input" value={dirForm.wilaya} onChange={(event) => setDirForm({ ...dirForm, wilaya: event.target.value })} />
                  </div>
                  <div>
                    <label className="label">{t('listing.showPhone')}</label>
                    <input className="input" value={dirForm.phone} onChange={(event) => setDirForm({ ...dirForm, phone: event.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="label">{t('admin.dirAddress')}</label>
                  <input className="input" value={dirForm.address} onChange={(event) => setDirForm({ ...dirForm, address: event.target.value })} />
                </div>
                <div>
                  <label className="label">{t('admin.dirContent')}</label>
                  <textarea className="input min-h-20" value={dirForm.content} onChange={(event) => setDirForm({ ...dirForm, content: event.target.value })} />
                </div>
                <button type="submit" className="btn-primary w-full">
                  <Plus className="h-4 w-4" /> {t('admin.addDirectoryEntry')}
                </button>
              </form>
            </AdminSection>

            <AdminSection title={`${t('admin.directory')} (${directory.length})`} subtitle={t('admin.directoryListHint')} bodyClassName="p-4">
              {directory.length === 0 ? (
                <AdminEmptyState icon={BookOpen} title={t('admin.noDirectoryEntries')} description={t('admin.noDirectoryEntriesHint')} />
              ) : (
                <div className="space-y-2">
                  {directory.map((entry) => (
                    <div key={entry.id} className="flex items-center gap-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-3">
                      <AdminBadge tone="slate">{t(`dir.${entry.type === 'rescue_center' ? 'rescue' : entry.type === 'directorate' ? 'directorates' : entry.type === 'document' ? 'documents' : entry.type === 'safety' ? 'safety' : 'ports'}`)}</AdminBadge>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[var(--admin-text)]">{entry.name}</p>
                        <p className="truncate text-[10px] text-[var(--admin-muted)]">{entry.wilaya ?? '—'}{entry.phone ? ` · ${entry.phone}` : ''}</p>
                      </div>
                      <button type="button" onClick={() => void removeDirectoryEntry(entry.id)} className="rounded-lg p-1.5 text-red-500 transition hover:bg-red-500/10 dark:text-red-300" aria-label={t('common.confirmDelete')}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </AdminSection>
          </div>
        )}
      </div>
    );
  }

  function renderSettings() {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.settings')}
          subtitle={t('admin.tab.settingsDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('settings', true)}
          refreshing={isTabLoading}
        />
        {showSkeleton ? (
          <AdminSkeleton cards={4} rows={3} />
        ) : (
          <div className="grid gap-6 xl:grid-cols-2">
            <AdminSection title={t('monetize.plans')} subtitle={t('admin.monetizationHint')}>
              <div className="space-y-2.5">
                {[
                  { key: 'subscriptions', label: t('monetize.plans') },
                  { key: 'featured_listings', label: `${t('admin.featured')} — ${t('listings.title')}` },
                  { key: 'featured_stores', label: `${t('admin.featured')} — ${t('admin.stores')}` },
                  { key: 'payments', label: t('admin.payments') },
                ].map((row) => (
                  <div key={row.key} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-4 py-3">
                    <span className="text-xs font-bold text-[var(--admin-text)]">{row.label}</span>
                    <AdminToggle checked={Boolean(monetization[row.key])} onChange={() => void toggleMonetization(row.key)} label={row.label} />
                  </div>
                ))}
              </div>
            </AdminSection>

            <AdminSection title={t('admin.promotionSettings')} subtitle={t('admin.promotionSettingsHint')}>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-4 py-3">
                <span className="text-xs font-bold text-[var(--admin-text)]">{t('admin.promotionEnabled')}</span>
                <AdminToggle checked={promotionSettings.enabled} onChange={() => setPromotionSettings({ ...promotionSettings, enabled: !promotionSettings.enabled })} label={t('admin.promotionEnabled')} />
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">{t('admin.promotionPrice')}</label>
                  <input className="input" type="number" min={0} step="0.01" value={promotionSettings.price} onChange={(event) => setPromotionSettings({ ...promotionSettings, price: event.target.value })} />
                </div>
                <div>
                  <label className="label">{t('admin.promotionCurrency')}</label>
                  <input className="input" value={promotionSettings.currency} onChange={(event) => setPromotionSettings({ ...promotionSettings, currency: event.target.value })} />
                </div>
                <div>
                  <label className="label">{t('admin.promotionDuration')}</label>
                  <input className="input" type="number" min={1} value={promotionSettings.duration_days} onChange={(event) => setPromotionSettings({ ...promotionSettings, duration_days: event.target.value })} />
                </div>
              </div>
              <button type="button" onClick={() => void savePromotionSettings()} disabled={savingPromotionSettings} className="btn-primary mt-4">
                {savingPromotionSettings ? <AdminSpinner /> : <Check className="h-4 w-4" />}
                {t('admin.savePromotion')}
              </button>
              <p className="mt-3 text-[10px] leading-5 text-[var(--admin-muted)]">{t('listing.promotionPaymentHint')}</p>
            </AdminSection>

            <AdminSection title={t('admin.systemInfo')} subtitle={t('admin.systemInfoHint')} className="xl:col-span-2">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--admin-muted)]">{t('admin.users')}</p>
                  <p className="mt-1 text-2xl font-extrabold text-[var(--admin-text)]">{summary?.users ?? '—'}</p>
                </div>
                <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--admin-muted)]">{t('admin.totalListings')}</p>
                  <p className="mt-1 text-2xl font-extrabold text-[var(--admin-text)]">{summary?.listings_total ?? '—'}</p>
                </div>
                <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--admin-muted)]">{t('admin.stores')}</p>
                  <p className="mt-1 text-2xl font-extrabold text-[var(--admin-text)]">{summary?.stores ?? '—'}</p>
                </div>
                <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--admin-muted)]">{t('admin.admins')}</p>
                  <p className="mt-1 text-2xl font-extrabold text-[var(--admin-text)]">{summary?.admins ?? '—'}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
                <ShieldCheck className="h-4 w-4" /> {t('admin.ownerProtectionActive')}
              </div>
            </AdminSection>
          </div>
        )}
      </div>
    );
  }

  function renderTeam() {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title={t('admin.team')}
          subtitle={t('admin.tab.teamDesc')}
          icon={activeMeta.icon}
          onRefresh={() => void ensureTab('team', true)}
          refreshing={isTabLoading}
        />
        <AdminTeamManager profile={profile!} />
      </div>
    );
  }

  return (
    <AdminPageShell>
      {tab === 'overview' && renderOverview()}
      {tab === 'stats' && renderStats()}
      {tab === 'listings' && renderListings()}
      {tab === 'stores' && renderStores()}
      {tab === 'users' && renderUsers()}
      {tab === 'payments' && renderPayments()}
      {tab === 'plans' && renderPlans()}
      {tab === 'subscriptions' && renderSubscriptions()}
      {tab === 'comments' && renderComments()}
      {tab === 'reports' && renderReports()}
      {tab === 'directory' && renderDirectory()}
      {tab === 'settings' && renderSettings()}
      {tab === 'team' && isOwner && renderTeam()}
      {tab === 'audit' && isOwner && renderAudit()}

      {reviewListing && (
        <AdminListingReviewModal
          listing={reviewListing}
          initialReject={reviewInitialReject}
          onClose={() => { setReviewListing(null); setReviewInitialReject(false); }}
          onModerated={(status, reason) => {
            const id = reviewListing?.id;
            if (!id) return;
            setReviewListing(null);
            setReviewInitialReject(false);
            applyListingModeration(id, status, reason);
            setToast({ type: 'success', message: status === 'approved' ? t('admin.listingApproved') : t('admin.listingRejected') });
            void refreshSummary();
          }}
        />
      )}

      {banTarget && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-500 ring-1 ring-red-500/20 dark:text-red-300">
                <Ban className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-[var(--admin-text)]">{t('admin.banTitle')}</h2>
                <p className="mt-1 text-xs leading-5 text-[var(--admin-muted)]">{t('admin.banHint')}</p>
              </div>
            </div>
            <p className="mt-4 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3.5 py-2.5 text-xs font-bold text-[var(--admin-text)]">{banTarget.full_name}</p>
            <label className="label mt-4 block">{t('admin.banReason')}</label>
            <textarea
              className="input min-h-24"
              value={banReasonInput}
              onChange={(event) => setBanReasonInput(event.target.value)}
              placeholder={t('admin.banReasonHint')}
              autoFocus
            />
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => { setBanTarget(null); setBanReasonInput(''); }} className="btn-secondary">{t('common.cancel')}</button>
              <button
                type="button"
                onClick={() => void toggleUserBan(banTarget, banReasonInput.trim())}
                disabled={!banReasonInput.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Ban className="h-4 w-4" /> {t('admin.confirmBan')}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-5 z-[100] flex max-w-sm items-center gap-3 rounded-xl border px-4 py-3 text-xs font-bold shadow-2xl animate-admin-toast ltr:right-5 rtl:left-5 ${
          toast.type === 'success'
            ? 'border-emerald-500/30 bg-[var(--admin-panel)] text-emerald-600 dark:text-emerald-300'
            : 'border-red-500/30 bg-[var(--admin-panel)] text-red-600 dark:text-red-300'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span className="min-w-0 flex-1">{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="rounded p-0.5 opacity-70 transition hover:opacity-100" aria-label={t('common.close')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </AdminPageShell>
  );
}
