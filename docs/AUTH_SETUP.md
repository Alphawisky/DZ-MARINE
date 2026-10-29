# إعداد الدخول والحسابات — DZ Marine

آخر تحديث: 22 أكتوبر 2026

هذه الوثيقة تشرح طرق الدخول الحالية، وسياسات الخصوصية المرتبطة بالرسائل،
وما يلزم لتفعيل البريد وGoogle OAuth في بيئة الإنتاج.

## 1. طرق الدخول

| الطريقة | الحالة | المسار |
| --- | --- | --- |
| البريد الإلكتروني + كلمة المرور | ✅ يعمل | `/login` |
| اسم المستخدم + كلمة المرور | ✅ يعمل | `/login` |
| Google OAuth | الكود جاهز، والمزوّد يحتاج تفعيلاً | `/login` → `/auth/callback` |
| استرداد كلمة المرور بالبريد | الواجهة جاهزة، والإرسال يحتاج SMTP | `/forgot-password` |
| تعيين كلمة مرور جديدة | ✅ جاهز | `/reset-password` |

### الدخول باسم المستخدم

`profiles.username` فريد وغير حسّاس لحالة الأحرف، وتُطبَّع القيمة إلى أحرف
صغيرة. الشكل المسموح: `^[a-z0-9_]{3,30}$`.

لأن Supabase Auth يدعم الدخول بالبريد فقط، يستخدم التطبيق:

1. `supabase.rpc('resolve_login_email', { p_username })` لتحويل اسم المستخدم
   إلى بريد الحساب.
2. `supabase.auth.signInWithPassword({ email, password })`.

الدالتان `resolve_login_email` و`username_available` هما `SECURITY DEFINER`
وتعملان بصلاحية قراءة `auth.users`، ولا تعيدان كلمة المرور أو أي سر.

> **مقايضة أمنية معروفة:** من يعرف اسم مستخدم يمكنه استدعاء
> `resolve_login_email` والحصول على بريد الحساب. هذا مقبول مؤقتاً لأنه لا
> يكشف كلمة المرور، لكن عند رغبتك في إخفاء البريد تماماً يجب نقل الحل إلى
> Edge Function بخادم موثوق مع Rate Limiting، أو الاكتفاء بالدخول بالبريد.
> لا تضع مفتاح `service_role` في الواجهة تحت أي ظرف.

### إنشاء الحساب

- الحقول: الاسم الكامل، اسم المستخدم (مع فحص توفره)، البريد، كلمة المرور.
- الموافقة على الشروط والخصوصية إلزامية.
- كلمة المرور 8 أحرف على الأقل، مع إظهار/إخفاء.
- `handle_new_user()` ينشئ `profiles` + اشتراكاً مجانياً، ويولّد اسم مستخدم
  احتياطياً من البريد إذا لم يُرسل اسم صالح.
- بعد نجاح الطلب تظهر شاشة تأكيد البريد. يلزم تفعيل SMTP ليصل بريد التأكيد.

## 2. استرداد كلمة المرور

1. `/forgot-password` يطلب البريد.
2. Supabase يرسل رابطاً يحتوي رمزاً لمرة واحدة.
3. الرابط يعود إلى `/auth/callback`.
4. `AuthCallback` يحوّل جلسة الاسترداد إلى `/reset-password`.
5. `ResetPassword` يتحقق من الجلسة، ويطلب كلمة مرور جديدة مرتين، ثم
   `supabase.auth.updateUser({ password })` ويسجّل الخروج.

ملاحظات:

- `sessionStorage` يُستخدم لتذكّر الوجهة داخل نفس التبويب، مع فحص
  `type=recovery` كخطة بديلة.
- رابط الاسترداد لا يعمل إذا لم تكن جلسة الاسترداد صالحة؛ تظهر رسالة
  «رابط غير صالح».
- أثناء اختبار 22 أكتوبر ظهر حدّ Supabase الافتراضي للبريد
  (`Too many attempts`). هذا يؤكد الحاجة إلى SMTP مخصص قبل الإنتاج.
- لا يوجد اختبار تسليم بريد End-to-End حتى الآن لعدم إعداد SMTP.

## 3. Google OAuth

### في Google Cloud Console

1. أنشئ OAuth 2.0 Client من نوع **Web application**.
2. أضف Authorized redirect URI:
   `https://<project-ref>.supabase.co/auth/v1/callback`
3. احفظ Client ID وClient Secret.

### في Supabase

1. Authentication → Providers → Google: فعّل المزوّد.
2. الصق Client ID وClient Secret.
3. Authentication → URL Configuration:
   - Site URL: عنوان الموقع النهائي.
   - Redirect URLs: `https://<domain>/auth/callback` و
     `http://localhost:5176/auth/callback` للتطوير.
4. جرّب الدخول من `/login` وتأكد من العودة إلى `/auth/callback` ثم `/`.

الكود الحالي يرسل `redirectTo: window.location.origin + '/auth/callback'`.
إذا لم يُفعّل المزوّد ستظهر رسالة خطأ من Supabase، وهذا متوقع.

## 4. خصوصية الرسائل

سياسة RLS الحالية:

- `conversations`: القراءة والتعديل للمشتري أو البائع فقط.
- `messages`: القراءة لمن يشارك في المحادثة فقط.
- الإدارة **لا** تستطيع قراءة محادثات الآخرين. أُزيل شرط `is_admin()` من
  سياسات القراءة نهائياً.
- تبقى سياسات حذف إدارية (`conversations_admin_delete` و
  `messages_admin_delete`) لأغراض المعالجة الاستثنائية، لكنها لا تمنح
  واجهة الإدارة رؤية للمحتوى.
- الإدارة ترى فقط الرسائل المرسلة إليها بصفتها طرفاً في المحادثة.

### إشعارات المستخدمين الجدد

`trg_admin_notify_new_user` يستدعي `notify_admins_new_user()` بعد إدراج
`profiles`، وينشئ إشعاراً لكل حساب `role = 'admin'` (ما عدا المستخدم الجديد)
بعنوان «مستخدم جديد على المنصة» ورابط `/admin?tab=users`.

لا تُنشأ إشعارات لكل رسالة جديدة؛ تم إلغاء هذا السلوك لتقليل الضجيج.

## 5. ملف الهجرة

كل تغييرات قاعدة البيانات الخاصة بهذه الدفعة موجودة في:

`supabase/migrations/20261022120000_username_login_message_privacy.sql`

وتشمل:

- `profiles.username` + قيد الشكل + تعبئة الحسابات القديمة.
- `username_available` و`resolve_login_email`.
- تطبيع اسم المستخدم عبر trigger.
- `notify_admins_new_user` وحذف trigger إشعارات الرسائل القديم.
- إعادة كتابة سياسات RLS للقراءة دون `is_admin()`.

طُبّقت الهجرة فعلياً عبر `npx supabase db push --linked`. لا تعد تطبيقها.

## 6. التحقق السريع

```bash
npm run typecheck
npm run lint
npm run build
```

فحوصات قاعدة البيانات المفيدة:

```sql
select public.username_available('demo');
select public.resolve_login_email('admin');
select count(*) from public.notifications where title = 'مستخدم جديد على المنصة';
```

## 7. ما ينتظر إعداداً خارجياً

- SMTP مخصص (Resend/Postmark/Brevo) + SPF/DKIM/DMARC.
- تفعيل Google OAuth في Google Cloud وSupabase.
- مراجعة حدّ البريد الافتراضي ورفعه قبل فتح التسجيل للعامة.
