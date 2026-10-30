import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { isAdminTeamMember } from '@/lib/adminPermissions';
import type { Profile } from '@/lib/types';

const ERRORS: Record<string, string> = {
  access_denied: 'تم رفض الوصول من جوجل. أعد المحاولة ووافق على الشاشة.',
  server_error: 'خطأ في الخادم أثناء تبادل الرمز. حاول مجدداً.',
  invalid_request: 'طلب غير صالح. أعد المحاولة من صفحة الدخول.',
  consent_required: 'لم تتم الموافقة على الشاشة. أعد المحاولة.',
};

export default function AuthCallback() {
  const [err, setErr] = useState<string | null>(null);
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    (async () => {
      const params = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.slice(1));
      const error = params.get('error') ?? hashParams.get('error');
      if (error) {
        setErr(ERRORS[error] ?? `${error}: ${params.get('error_description') ?? ''}`);
        return;
      }

      // supabase-js may already have exchanged the PKCE code via detectSessionInUrl.
      // Only exchange manually when there is no session yet, and pass the bare code.
      const { data: { session: existing } } = await supabase.auth.getSession();
      if (!existing) {
        const code = params.get('code');
        if (code) {
          const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exErr) {
            setErr('لم تكتمل عملية الدخول: ' + exErr.message);
            return;
          }
        }
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const afterAuth = sessionStorage.getItem('dzmarine_after_auth');
        sessionStorage.removeItem('dzmarine_after_auth');
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('*, admin_members!admin_members_user_id_fkey(*)')
          .eq('id', session.user.id)
          .maybeSingle();
        if (profileError) console.error('[auth-callback] profile load failed:', profileError.message);
        // Password-recovery sessions must reach /reset-password even when the
        // account also happens to be an admin.
        if (afterAuth === '/reset-password' || hashParams.get('type') === 'recovery') {
          window.location.replace('/reset-password');
        } else if (isAdminTeamMember(profile as Profile | null)) {
          window.location.replace('/admin');
        } else {
          window.location.replace(afterAuth?.startsWith('/') && !afterAuth.startsWith('/admin') ? afterAuth : '/');
        }
      } else {
        setErr('لم تكتمل عملية الدخول. أعد المحاولة من صفحة الدخول.');
      }
    })();
  }, []);

  if (err) {
    return (
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="max-w-md text-center text-sm text-red-500">{err}</p>
        <Link to="/login" className="btn-primary">العودة لتسجيل الدخول</Link>
      </div>
    );
  }

  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center">
      <p className="text-slate-500">جارٍ إكمال تسجيل الدخول…</p>
    </div>
  );
}
