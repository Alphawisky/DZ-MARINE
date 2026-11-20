import type { AdminTone } from '@/components/admin/AdminUI';
import type { Subscription } from '@/lib/types';

export type PlanForm = {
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

export type SubscriptionForm = {
  user_id: string;
  plan_id: string;
  status: Subscription['status'];
  ends_at: string;
};

export type PromotionSettingsForm = {
  enabled: boolean;
  price: string;
  currency: string;
  duration_days: string;
};

export type ToastState = { type: 'success' | 'error'; message: string } | null;

export const AUDIT_PAGE_SIZE = 25;

export const emptyPlanForm: PlanForm = {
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

export function toDateTimeInput(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function defaultEndDateTime(days = 30) {
  return toDateTimeInput(new Date(Date.now() + Math.max(1, days) * 86400000));
}

export function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function statusTone(status: string): AdminTone {
  if (status === 'approved' || status === 'active' || status === 'paid') return 'green';
  if (status === 'pending') return 'amber';
  if (status === 'rejected' || status === 'failed' || status === 'banned') return 'red';
  if (status === 'draft') return 'blue';
  if (status === 'refunded') return 'purple';
  return 'slate';
}
