export type AdminMembership = {
  user_id: string;
  email: string | null;
  is_owner: boolean;
  permissions: string[];
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type Profile = {
  id: string;
  full_name: string;
  username: string | null;
  avatar_url: string | null;
  wilaya: string | null;
  role: 'user' | 'admin';
  is_verified: boolean;
  is_banned: boolean;
  language: 'ar' | 'fr' | 'en';
  created_at: string;
  admin_members?: AdminMembership | null;
};

export type AdminMember = AdminMembership & {
  profiles?: Pick<Profile, 'full_name' | 'avatar_url' | 'created_at'> | null;
};

export type ListingComment = {
  id: string;
  listing_id: string;
  user_id: string;
  body: string;
  is_hidden: boolean;
  created_at: string;
  profiles?: Profile | null;
  listings?: Pick<Listing, 'id' | 'title'> | null;
};

export type SellerReview = {
  id: string;
  seller_id: string;
  reviewer_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  profiles?: Profile | null;
};

export type Conversation = {
  id: string;
  listing_id: string | null;
  buyer_id: string;
  seller_id: string;
  last_message_at: string;
  created_at: string;
  listings?: Pick<Listing, 'id' | 'title'> | null;
  buyer?: Profile | null;
  seller?: Profile | null;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  is_read: boolean;
  created_at: string;
  profiles?: Profile | null;
};

export type Category = {
  id: string;
  parent_id: string | null;
  slug: string;
  name_ar: string;
  name_fr: string;
  name_en: string;
  icon: string | null;
  sort_order: number;
  is_active: boolean;
};

export type ListingImage = {
  id: string;
  listing_id: string;
  url: string;
  sort_order: number;
};

export type Listing = {
  id: string;
  listing_number: string;
  user_id: string;
  store_id: string | null;
  category_id: string;
  title: string;
  description: string;
  price: number | null;
  negotiable: boolean;
  condition: 'new' | 'used';
  wilaya: string;
  commune: string | null;
  status: 'draft' | 'pending' | 'approved' | 'rejected' | 'expired';
  rejection_reason: string | null;
  is_featured: boolean;
  featured_start: string | null;
  featured_end: string | null;
  views: number;
  phone_clicks: number;
  refreshed_at: string;
  expires_at: string;
  contact_id: string | null;
  created_at: string;
  listing_images?: ListingImage[];
  categories?: Category | null;
  profiles?: Profile | null;
  stores?: Store | null;
};

export type ListingPromotion = {
  id: string;
  listing_id: string;
  user_id: string;
  payment_id: string | null;
  status: 'pending' | 'active' | 'cancelled' | 'expired';
  amount: number;
  currency: string;
  duration_days: number;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  listings?: Pick<Listing, 'id' | 'title' | 'listing_number'> | null;
};

export type ListingPromotionConfig = {
  enabled: boolean;
  price: number;
  currency: string;
  duration_days: number;
};

export type Store = {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  cover_url: string | null;
  description: string;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  socials: Record<string, string>;
  wilaya: string;
  commune: string | null;
  is_verified: boolean;
  is_featured: boolean;
  featured_start: string | null;
  featured_end: string | null;
  followers_count: number;
  rating_avg: number;
  rating_count: number;
  created_at: string;
};

export type StoreReview = {
  id: string;
  store_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  profiles?: Profile | null;
};

export type Report = {
  id: string;
  listing_id: string;
  reporter_id: string;
  reason: string;
  description: string | null;
  status: 'open' | 'resolved' | 'dismissed';
  created_at: string;
  listings?: Listing | null;
  profiles?: Profile | null;
};

export type DirectoryEntry = {
  id: string;
  type: 'port' | 'directorate' | 'rescue_center' | 'safety' | 'document';
  name: string;
  wilaya: string | null;
  phone: string | null;
  address: string | null;
  content: string | null;
  url: string | null;
  is_active: boolean;
  sort_order: number;
};

export type Plan = {
  id: string;
  name: string;
  name_ar: string;
  price: number;
  currency: string;
  duration_days: number;
  max_listings: number;
  featured_slots: number;
  features: string[];
  is_active: boolean;
  sort_order: number;
};

export type Subscription = {
  id: string;
  user_id: string;
  store_id: string | null;
  plan_id: string;
  status: 'pending' | 'active' | 'expired' | 'cancelled';
  starts_at: string;
  ends_at: string;
  created_at: string;
  profiles?: Pick<Profile, 'full_name'> | null;
  plans?: Pick<Plan, 'name' | 'name_ar' | 'price'> | null;
  stores?: Pick<Store, 'name'> | null;
};

export type Payment = {
  id: string;
  user_id: string;
  subscription_id: string | null;
  amount: number;
  currency: string;
  method: 'ccp' | 'baridimob' | 'cash' | 'bank_transfer';
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  reference: string | null;
  proof_url: string | null;
  proof_uploaded_at: string | null;
  created_at: string;
  profiles?: Pick<Profile, 'full_name'> | null;
  subscriptions?: {
    id: string;
    plan_id: string;
    plans?: Pick<Plan, 'name' | 'name_ar'> | null;
  } | null;
};

export type Notification = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
};

export type ActivityLog = {
  id: string;
  admin_id: string;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
  profiles?: Profile | null;
};

export type AdminDashboardCategory = {
  slug: string;
  name_ar: string;
  name_fr: string;
  name_en: string;
  total: number;
};

export type AdminDashboardSummary = {
  users: number;
  listings_total: number;
  listings: number;
  pending: number;
  draft: number;
  approved: number;
  rejected: number;
  expired: number;
  featured: number;
  stores: number;
  reports: number;
  reviews: number;
  views: number;
  phone_clicks: number;
  comments: number;
  hidden_comments: number;
  seller_reviews: number;
  conversations: number;
  messages: number;
  unread_messages: number;
  verified_users: number;
  verified_stores: number;
  admins: number;
  banned_users: number;
  pending_payments: number;
  paid_revenue: number;
  active_promotions: number;
  pending_promotions: number;
  categories: AdminDashboardCategory[];
};

export type AdminNavigationCounts = {
  pending_listings: number;
  open_reports: number;
  pending_payments: number;
  pending_promotions: number;
};

export type AdminAnalyticsPoint = {
  day: string;
  users: number;
  listings: number;
  approved: number;
  rejected: number;
  views: number;
};

export type AdminAnalytics = {
  days: number;
  start_date: string;
  series: AdminAnalyticsPoint[];
  wilayas: { wilaya: string; total: number }[];
  period_users: number;
  period_listings: number;
  period_revenue: number;
};

export const WILAYAS = [
  'Adrar','Chlef','Laghouat','Oum El Bouaghi','Batna','Béjaïa','Biskra','Béchar','Blida','Bouira',
  'Tamanrasset','Tébessa','Tlemcen','Tiaret','Tizi Ouzou','Alger','Djelfa','Jijel','Sétif','Saïda',
  'Skikda','Sidi Bel Abbès','Annaba','Guelma','Constantine','Médéa','Mostaganem','M’Sila','Mascara',
  'Ouargla','Oran','El Bayadh','Illizi','Bordj Bou Arréridj','Boumerdès','El Tarf','Tindouf','Tissemsilt',
  'El Oued','Khenchela','Souk Ahras','Tipaza','Mila','Aïn Defla','Naâma','Aïn Témouchent','Ghardaïa',
  'Relizane',
  'Timimoun','Bordj Baji Mokhtar','Ouled Djellal','Béni Abbès','In Salah','In Guezzam','Touggourt','Djanet',
  'El M’Ghair','El Meniaa',
] as const;

/** Arabic display names for the 58 states (stored values stay Latin). */
export const WILAYA_LABELS_AR: Record<string, string> = {
  'Adrar': 'أدرار', 'Chlef': 'الشلف', 'Laghouat': 'الأغواط', 'Oum El Bouaghi': 'أم البواقي',
  'Batna': 'باتنة', 'Béjaïa': 'بجاية', 'Biskra': 'بسكرة', 'Béchar': 'بشار', 'Blida': 'البليدة',
  'Bouira': 'البويرة', 'Tamanrasset': 'تمنراست', 'Tébessa': 'تبسة', 'Tlemcen': 'تلمسان',
  'Tiaret': 'تيارت', 'Tizi Ouzou': 'تيزي وزو', 'Alger': 'الجزائر', 'Djelfa': 'الجلفة',
  'Jijel': 'جيجل', 'Sétif': 'سطيف', 'Saïda': 'سعيدة', 'Skikda': 'سكيكدة',
  'Sidi Bel Abbès': 'سيدي بلعباس', 'Annaba': 'عنابة', 'Guelma': 'قالمة', 'Constantine': 'قسنطينة',
  'Médéa': 'المدية', 'Mostaganem': 'مستغانم', 'M’Sila': 'المسيلة', 'Mascara': 'معسكر',
  'Ouargla': 'ورقلة', 'Oran': 'وهران', 'El Bayadh': 'البيض', 'Illizi': 'إليزي',
  'Bordj Bou Arréridj': 'برج بوعريريج', 'Boumerdès': 'بومرداس', 'El Tarf': 'الطارف',
  'Tindouf': 'تندوف', 'Tissemsilt': 'تيسمسيلت', 'El Oued': 'الوادي', 'Khenchela': 'خنشلة',
  'Souk Ahras': 'سوق أهراس', 'Tipaza': 'تيبازة', 'Mila': 'ميلة', 'Aïn Defla': 'عين الدفلى',
  'Naâma': 'النعامة', 'Aïn Témouchent': 'عين تموشنت', 'Ghardaïa': 'غرداية', 'Relizane': 'غليزان',
  'Timimoun': 'تيميمون', 'Bordj Baji Mokhtar': 'برج باجي مختار', 'Ouled Djellal': 'أولاد جلال',
  'Béni Abbès': 'بني عباس', 'In Salah': 'عين صالح', 'In Guezzam': 'عين قزام',
  'Touggourt': 'تقرت', 'Djanet': 'جانت', 'El M’Ghair': 'المغير', 'El Meniaa': 'المنيعة',
};

/** Localized label for a stored wilaya value; values themselves stay unchanged. */
export function wilayaLabel(name: string | null | undefined, lang: string): string {
  if (!name) return '';
  return lang === 'ar' ? (WILAYA_LABELS_AR[name] ?? name) : name;
}
