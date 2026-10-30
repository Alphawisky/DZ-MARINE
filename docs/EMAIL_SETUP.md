# إعداد بريد المعاملات — DZ Marine

حالياً لا يوجد مزود بريد مخصص. Supabase يرسل رسائل تأكيد الحساب واستعادة كلمة
المرور عبر خادمه الافتراضي، وهو محدود المعدل وغالباً يقع في مجلد السبام.
الخطوات التالية تفعّل بريداً احترافياً باسم الدومين.

## 1. اختيار مزود

أي مزود SMTP يعمل، ومناسب للبداية:

- **Resend** — سهل، خطة مجانية 3,000 رسالة/شهر.
- **Postmark** — تسليم ممتاز للبريد المعاملاتي.
- **Brevo** — خطة مجانية سخية.

## 2. إعداد الدومين

1. أضف الدومين `dzmarine.dz` في لوحة المزود.
2. أضف سجلات DNS التي يعطيها المزود: SPF وDKIM (وربما DMARC).
3. انتظر التحقق، ثم استخدم مرسلًا مثل `DZ Marine <no-reply@dzmarine.dz>`.

## 3. ربط SMTP في Supabase

Dashboard → **Authentication** → **Emails** → **SMTP Settings**:

| الحقل | Resend |
| --- | --- |
| Host | `smtp.resend.com` |
| Port | `465` (SSL) أو `587` (STARTTLS) |
| Username | `resend` |
| Password | مفتاح API من Resend |
| Sender email | `no-reply@dzmarine.dz` |
| Sender name | `DZ Marine` |

ثم فعّل **Custom SMTP** واحفظ.

## 4. القوالب

Dashboard → Authentication → Emails → Templates. الصق محتوى:

- **Confirm signup** → `supabase/email-templates/confirm-signup.html`
- **Reset password** → `supabase/email-templates/reset-password.html`

المتغيرات المدعومة: `{{ .ConfirmationURL }}`، `{{ .Token }}`، `{{ .Email }}`،
`{{ .SiteURL }}`. القوالب بالعربية وRTL ومتوافقة مع عملاء البريد.

## 5. روابط الموقع

Dashboard → Authentication → URL Configuration:

- **Site URL**: عنوان الموقع النهائي (مؤقتاً `http://localhost:5176` للتطوير).
- **Redirect URLs**: أضف `https://<domain>/auth/callback` و`http://localhost:5176/auth/callback`.

## 6. اختبار

1. أنشئ حساباً جديداً وتحقق من وصول رسالة التأكيد (افحص السبام أول مرة).
2. جرّب «نسيت كلمة المرور» وتأكد من عمل الرابط.
3. راقب لوحة المزود: يجب أن تظهر الرسائل بحالة Delivered.

## ملاحظات

- لا تضع مفتاح SMTP في `.env` أو في كود المتصفح؛ مكانه لوحة Supabase فقط.
- فعّل تأكيد البريد الإلكتروني قبل فتح التسجيل للعامة.
- راقب الحدود اليومية للمزود عند نمو المنصة.
