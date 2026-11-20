# DZ Marine — السوق البحري الجزائري

منصة إعلانات ومتاجر بحرية مبنية على **React + TypeScript + Vite + Tailwind + Supabase**.

## التشغيل المحلي

```bash
npm ci
cp .env.example .env
npm run dev
```

املأ `.env` بقيم مشروع Supabase:

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=...
```

> مفتاح `service_role` لا يوضع أبداً في متغيرات `VITE_*` لأنه يُضمَّن في حزمة المتصفح.

## قاعدة البيانات

الهجرات موجودة في `supabase/migrations/` وتُطبَّق بالترتيب:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

الهجرات الجديدة `20261020120000_security_integrity_fixes.sql` و`20261020130000_profile_ban_privacy.sql` و`20261020140000_seed_content_cleanup.sql` و`20261020150000_payment_refund_fix.sql` تضيف:

- دالة `get_listing_phone()` لعرض هاتف البائع للإعلانات المعتمدة فقط.
- تفعيل Realtime على جدول `messages` وسماح المستلم بتعليم الرسائل كمقروءة.
- تقييد صور الإعلانات غير المعتمدة.
- منع تكرار تقييم المتجر ومنع مالك المتجر من حذف تقييمات العملاء.
- حالة `pending` للاشتراكات المدفوعة، وتفعيلها تلقائياً عند تأكيد الدفع، وإلغاؤها عند الاسترداد.
- حد 5MB وأنواع صور فقط لحاوية وصولات الدفع الخاصة (`payment-proofs`).
- الهجرة `20261120120000_harden_public_storage_buckets.sql` توسّع الحد نفسه (5MB وصور فقط: jpeg/png/webp/avif) إلى الحاويات العامة الثلاث (`listings` و`stores` و`avatars`) على مستوى الخادم — قبلها كان التحقق على العميل فقط.
- دالة `expire_listings()` وجدولتها عبر `pg_cron` إن كان متاحاً.
- إضافة علاقة `listings.store_id → stores.id` المفقودة وتحديث مخطط PostgREST (يمنع خطأ `PGRST200`).
- نقل أسباب التقييد إلى جدول `bans` المحمي وحذف `profiles.ban_reason` من القراءة العامة.
- تصحيح نصين تالفين في بيانات دليل الوثائق والسلامة.
- إزالة منح صلاحية الأدمن لأول مستخدم عشوائي.

### إنشاء أول أدمن

بعد تسجيل الحساب:

```sql
update public.profiles set role = 'admin' where id = (
  select id from auth.users where email = 'you@example.com'
);
```

أو استخدم حساب `Alphawisky1990@gmail.com` المحجوز (يُرقّى إلى أدمن بعد تأكيد البريد الإلكتروني فقط، لا بمجرد التسجيل). فعّل تأكيد البريد الإلكتروني في Supabase قبل فتح التسجيل للعامة.

## الاشتراكات والدفع

- الخطة المجانية تُفعَّل مباشرة.
- الخطة المدفوعة تُنشئ اشتراكاً بحالة `pending` ودفعة بحالة `pending`.
- عند تحويل الدفعة إلى `paid` من تبويب «الدفعات» في لوحة الإدارة (أو مباشرة من Supabase)، يفعّل الـ trigger الاشتراك تلقائياً.

## الفحوصات

```bash
npm run check    # typecheck (app + node) + ESLint
npm run build    # typecheck + production build
```

## جاهزية الإطلاق

- قائمة الحالة الكاملة: `docs/READINESS.md`.
- توليد `public/sitemap.xml` من البيانات الحقيقية: `npm run sitemap`.
- إعداد بريد المعاملات (SMTP + القوالب): `docs/EMAIL_SETUP.md`.
- الدخول واسم المستخدم وGoogle OAuth وخصوصية الرسائل: `docs/AUTH_SETUP.md`.
- نسخة احتياطية لقاعدة البيانات: `scripts/backup-db.ps1`.
- قبل ربط الدومين، حدّث `VITE_SITE_URL` في `.env` ثم أعد توليد الـ sitemap وحدّث `robots.txt`.

## الأمان — إجراء مطلوب

تم حذف `scripts/google_oauth_credentials.json` الذي كان يحتوي **Client Secret حقيقياً**. يجب:

1. إلغاء المفتاح من Google Cloud Console وإنشاء مفتاح جديد.
2. عدم إعادة الملف إلى المستودع (موجود في `.gitignore`).
3. استخدام `scripts/google_oauth_credentials.example.json` كقالب محلي.

## ملاحظات معمارية

- عميل Supabase الوحيد موجود في `src/lib/supabase.ts`؛ لا تُنشئ عميلاً آخر.
- `src/lib/types.ts` يحتوي الأنواع والثوابت فقط.
- مسارات لوحة التحكم متداخلة تحت `/dashboard` لتبقى التبويبات ظاهرة.
