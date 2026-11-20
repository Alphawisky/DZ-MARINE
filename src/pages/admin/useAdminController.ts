import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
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
import { isAdminOwner } from '@/lib/adminPermissions';
import { adminTabMeta, allowedAdminTabs, isAdminTab, type AdminTab } from '@/lib/adminTabs';
import { expirePromotions } from '@/lib/listingMaintenance';
import { downloadAdminCsv } from '@/lib/adminExports';
import {
  AUDIT_PAGE_SIZE,
  defaultEndDateTime,
  emptyPlanForm,
  errorMessage,
  fail,
  type PlanForm,
  type PromotionSettingsForm,
  type SubscriptionForm,
  type ToastState,
} from './adminShared';

export type AdminController = ReturnType<typeof useAdminController>;

export function useAdminController() {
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
    const [summaryResult, analyticsResult, logsRes] = await Promise.all([
      supabase.rpc('admin_dashboard_summary'),
      supabase.rpc('admin_analytics_summary', { p_days: 30 }),
      supabase.from('activity_logs').select('*, profiles(full_name)').order('created_at', { ascending: false }).limit(24),
    ]);
    fail(summaryResult.error);
    fail(analyticsResult.error);
    fail(logsRes.error);
    if (summaryResult.data) {
      const next = summaryResult.data as AdminDashboardSummary;
      summaryRef.current = next;
      setSummary(next);
    }
    if (analyticsResult.data) {
      const next = analyticsResult.data as AdminAnalytics;
      analyticsRef.current = next;
      setAnalytics(next);
    }
    setLogs((logsRes.data ?? []) as ActivityLog[]);
  }, []);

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
      supabase.rpc('admin_list_profiles'),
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
      supabase.rpc('admin_list_profiles'),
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
    if (status === 'paid' && !payment.proof_url) {
      setToast({ type: 'error', message: t('admin.proofRequired') });
      return;
    }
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

  const isOwner = isAdminOwner(profile);

  return {
    t,
    lang,
    profile,
    tab,
    activeMeta,
    allowedTabs,
    isOwner,
    reviewListing,
    setReviewListing,
    reviewInitialReject,
    setReviewInitialReject,
    banTarget,
    setBanTarget,
    banReasonInput,
    setBanReasonInput,
    toast,
    setToast,
    isTabLoading,
    hasLoaded,
    showSkeleton,
    summary,
    logs,
    pendingListings,
    allListings,
    stores,
    users,
    banReasons,
    payments,
    adminPromotions,
    reports,
    directory,
    allComments,
    plans,
    subscriptions,
    monetization,
    promotionSettings,
    setPromotionSettings,
    savingPromotionSettings,
    savingPlan,
    savingSub,
    analytics,
    analyticsDays,
    auditLogs,
    auditSearch,
    setAuditSearch,
    auditEntity,
    auditHasMore,
    featDays,
    setFeatDays,
    userSearch,
    setUserSearch,
    userFilter,
    setUserFilter,
    listingSearch,
    setListingSearch,
    listingStatus,
    setListingStatus,
    storeSearch,
    setStoreSearch,
    paymentFilter,
    setPaymentFilter,
    commentSearch,
    setCommentSearch,
    reportSearch,
    setReportSearch,
    dirForm,
    setDirForm,
    planForm,
    setPlanForm,
    subForm,
    setSubForm,
    goToTab,
    ensureTab,
    invalidateTab,
    loadAudit,
    loadSummary,
    refreshSummary,
    showError,
    logAction,
    openListingPreview,
    applyListingModeration,
    moderate,
    toggleFeatured,
    deleteListing,
    toggleVerify,
    featureStore,
    resolveReport,
    addDirectoryEntry,
    removeDirectoryEntry,
    toggleMonetization,
    savePromotionSettings,
    toggleUserVerified,
    toggleUserBan,
    updatePaymentStatus,
    openPaymentProof,
    resetPlanForm,
    editPlan,
    savePlan,
    deletePlan,
    handleSubPlanChange,
    addSubscription,
    updateSubscription,
    deleteSubscription,
    toggleCommentHidden,
    deleteComment,
    changeAnalyticsRange,
    setAuditEntityFilter,
    applyAuditSearch,
    exportAuditCsv,
  };
}
