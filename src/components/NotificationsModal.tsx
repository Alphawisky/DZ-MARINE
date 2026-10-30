import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Loader2, Trash2, Anchor, Ship, Star, Flag, X, ExternalLink, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import type { Listing, Notification } from '@/lib/types';
import { canAdmin, isAdminTeamMember } from '@/lib/adminPermissions';
import AdminListingReviewModal from '@/components/AdminListingReviewModal';
import BackArrow from '@/components/BackArrow';

function iconFor(n: Notification) {
  if (n.title.includes('مستخدم جديد')) return Users;
  if (n.title.includes('قبول') || n.title.includes('رفض') || n.title.includes('صلاحية')) return Ship;
  if (n.title.includes('تقييم')) return Star;
  if (n.title.includes('إبلاغ')) return Flag;
  return Anchor;
}

type Props = {
  open: boolean;
  onClose: () => void;
};

export default function NotificationsModal({ open, onClose }: Props) {
  const { t } = useUi();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<Notification[]>([]);
  const [selected, setSelected] = useState<Notification | null>(null);
  const [reviewListing, setReviewListing] = useState<Listing | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      // The nested listing-review modal handles its own dismissal.
      if (event.key === 'Escape' && !reviewListing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, reviewListing]);

  useEffect(() => {
    if (!open) return;
    if (!profile) {
      setLoading(false);
      return;
    }
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(50);
      setItems(data ?? []);
      setLoading(false);

      channel = supabase
        .channel(`notifications-modal-${profile.id}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${profile.id}`,
          },
          (payload) => {
            const fresh = payload.new as Notification;
            setItems((prev) => [fresh, ...prev.filter((n) => n.id !== fresh.id)]);
          }
        )
        .subscribe();
    })();

    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [open, profile]);

  async function handleOpen(n: Notification) {
    setOpenError(null);
    let next = n;
    if (!n.is_read) {
      const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', n.id);
      if (!error) {
        next = { ...n, is_read: true };
        setItems((ns) => ns.map((x) => (x.id === n.id ? next : x)));
      }
    }

    const listingMatch = n.link?.match(/^\/listings\/([0-9a-f-]{36})/i);
    if (listingMatch && canAdmin(profile, 'manage_listings')) {
      setOpeningId(n.id);
      const { data, error } = await supabase
        .from('listings')
        .select('*, listing_images(*), categories(*), profiles!listings_user_id_fkey(*)')
        .eq('id', listingMatch[1])
        .maybeSingle();
      setOpeningId(null);
      if (error) {
        setOpenError(error.message);
        setSelected(next);
        return;
      }
      if (data) {
        setReviewListing(data as Listing);
        return;
      }
    }

    setSelected(next);
  }

  async function markAllRead() {
    if (!profile) return;
    await supabase.from('notifications').update({ is_read: true }).eq('user_id', profile.id).eq('is_read', false);
    setItems((ns) => ns.map((n) => ({ ...n, is_read: true })));
  }

  async function remove(id: string) {
    await supabase.from('notifications').delete().eq('id', id);
    setItems((ns) => ns.filter((n) => n.id !== id));
  }

  if (!open) return null;

  const unreadCount = items.filter((n) => !n.is_read).length;
  const SelectedIcon = selected ? iconFor(selected) : Anchor;

  return (
    <div
      className="pub-modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-3 animate-fade-in sm:p-6"
      // A nested notification-detail or listing-review dialog handles its own clicks.
      onClick={reviewListing || selected ? undefined : onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('dashboard.notifications')}
    >
      <div
        className="card pub-modal-in flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden !rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-navy-800">
          <div className="flex min-w-0 items-center gap-2">
            <BackArrow onClick={onClose} />
            <Bell className="h-5 w-5 shrink-0 text-navy-600 dark:text-navy-300" />
            <h2 className="truncate text-lg font-bold text-slate-900 dark:text-white">
              {t('dashboard.notifications')}
            </h2>
            {unreadCount > 0 && <span className="badge-pending">{unreadCount}</span>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 dark:hover:bg-navy-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          {!profile && (
            <div className="py-8 text-center text-slate-500">{t('auth.login')}</div>
          )}

          {profile && !loading && !isAdminTeamMember(profile) && (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('notifications.adminOnly')}
            </div>
          )}

          {profile && isAdminTeamMember(profile) && loading && (
            <div className="py-10 text-center text-slate-400">
              <Loader2 className="mx-auto h-5 w-5 animate-spin" />
            </div>
          )}

          {profile && isAdminTeamMember(profile) && !loading && items.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <Bell className="h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="text-slate-500 dark:text-slate-400">{t('listings.noResults')}</p>
            </div>
          )}

          {profile && isAdminTeamMember(profile) && !loading && items.length > 0 && (
            <div className="space-y-3">
              {openError && (
                <div className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
                  {openError}
                </div>
              )}
              <div className="flex items-center justify-between">
                {unreadCount > 0 ? (
                  <span className="text-xs text-slate-400">{unreadCount}</span>
                ) : (
                  <span />
                )}
                <button onClick={markAllRead} className="btn-secondary ms-auto" disabled={unreadCount === 0}>
                  <CheckCheck className="h-4 w-4" />
                </button>
              </div>
              {items.map((n) => {
                const Icon = iconFor(n);
                return (
                  <div
                    key={n.id}
                    className={`card group flex w-full items-start gap-3 p-4 transition hover:shadow-md ${
                      !n.is_read ? 'border-navy-300 dark:border-navy-700' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpen(n)}
                      disabled={openingId === n.id}
                      className="flex min-w-0 flex-1 items-start gap-3 text-start disabled:opacity-60"
                    >
                      <span className={`rounded-lg p-2.5 ${n.is_read ? 'bg-slate-100 text-slate-400 dark:bg-slate-800' : 'bg-navy-50 text-navy-600 dark:bg-navy-500/15 dark:text-navy-300'}`}>
                        {openingId === n.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`font-medium ${n.is_read ? 'text-slate-600 dark:text-slate-300' : 'text-slate-900 dark:text-white'}`}>
                          {n.title}
                        </p>
                        {n.body && <p className="mt-0.5 line-clamp-1 text-sm text-slate-500 dark:text-slate-400">{n.body}</p>}
                        <p className="mt-1 text-xs text-slate-400">{new Date(n.created_at).toLocaleString()}</p>
                      </div>
                      {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-navy-500" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(n.id)}
                      aria-label={t('dashboard.delete')}
                      className="rounded-lg p-2 text-slate-300 transition hover:text-red-500 dark:text-slate-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {selected && (
        <div
          className="pub-modal-backdrop fixed inset-0 z-[70] flex items-center justify-center p-4 animate-fade-in"
          onClick={(e) => {
            e.stopPropagation();
            setSelected(null);
          }}
        >
          <div
            className="card pub-modal-in w-full max-w-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <span className="rounded-lg bg-navy-50 p-2.5 text-navy-600 dark:bg-navy-500/15 dark:text-navy-300">
                  <SelectedIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{selected.title}</h3>
                  <p className="mt-1 text-xs text-slate-400">{new Date(selected.created_at).toLocaleString()}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label={t('common.close')}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {selected.body && (
              <p className="whitespace-pre-wrap text-sm leading-7 text-slate-600 dark:text-slate-300">
                {selected.body}
              </p>
            )}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              {selected.link && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    const link = selected.link;
                    setSelected(null);
                    onClose();
                    if (link) navigate(link);
                  }}
                >
                  <ExternalLink className="h-4 w-4" />
                  {t('notifications.open')}
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={() => setSelected(null)}>
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {reviewListing && (
        <AdminListingReviewModal
          listing={reviewListing}
          onClose={() => setReviewListing(null)}
          onModerated={() => {
            setReviewListing(null);
          }}
        />
      )}
    </div>
  );
}
