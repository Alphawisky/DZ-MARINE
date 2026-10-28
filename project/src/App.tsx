import { lazy, Suspense, type ReactNode } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import ErrorBoundary from '@/components/ErrorBoundary';
import PageLoader from '@/components/PageLoader';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { usePageMeta } from '@/lib/seo';

const Layout = lazy(() => import('@/components/Layout'));
const AdminLayout = lazy(() => import('@/components/AdminLayout'));
const Home = lazy(() => import('@/pages/Home'));
const Listings = lazy(() => import('@/pages/Listings'));
const ListingDetail = lazy(() => import('@/pages/ListingDetail'));
const CreateListing = lazy(() => import('@/pages/CreateListing'));
const EditListing = lazy(() => import('@/pages/EditListing'));
const Stores = lazy(() => import('@/pages/Stores'));
const StorePage = lazy(() => import('@/pages/StorePage'));
const MyStore = lazy(() => import('@/pages/MyStore'));
const Directory = lazy(() => import('@/pages/Directory'));
const Login = lazy(() => import('@/pages/Login'));
const Signup = lazy(() => import('@/pages/Signup'));
const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'));
const ResetPassword = lazy(() => import('@/pages/ResetPassword'));
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const MyListings = lazy(() => import('@/pages/MyListings'));
const Favorites = lazy(() => import('@/pages/Favorites'));
const Settings = lazy(() => import('@/pages/Settings'));
const Plans = lazy(() => import('@/pages/Plans'));
const Messages = lazy(() => import('@/pages/Messages'));
const Admin = lazy(() => import('@/pages/Admin'));
const AuthCallback = lazy(() => import('@/pages/AuthCallback'));
const Privacy = lazy(() => import('@/pages/Privacy'));
const Terms = lazy(() => import('@/pages/Terms'));
const NotFound = lazy(() => import('@/pages/NotFound'));

/** Marks a route as non-indexable and gives it a meaningful document title. */
function NoIndex({ titleKey, children }: { titleKey: string; children: ReactNode }) {
  const { t } = useUi();
  usePageMeta({ title: `${t(titleKey)} — DZ Marine`, noindex: true });
  return <>{children}</>;
}

/** Sends logged-out visitors to the login page; returns them here after signing in. */
function RequireAuth({ children }: { children: ReactNode }) {
  const { profile, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!profile) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Admin />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Route>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/listings" element={<Listings />} />
            <Route path="/listings/:id" element={<ListingDetail />} />
            <Route
              path="/create-listing"
              element={
                <NoIndex titleKey="create.title">
                  <RequireAuth><CreateListing /></RequireAuth>
                </NoIndex>
              }
            />
            <Route
              path="/listings/:id/edit"
              element={
                <NoIndex titleKey="dashboard.edit">
                  <RequireAuth><EditListing /></RequireAuth>
                </NoIndex>
              }
            />
            <Route path="/stores" element={<Stores />} />
            <Route path="/stores/:slug" element={<StorePage />} />
            <Route
              path="/my-store"
              element={<NoIndex titleKey="dashboard.myStore"><MyStore /></NoIndex>}
            />
            <Route path="/directory" element={<Directory />} />
            <Route
              path="/favorites"
              element={<NoIndex titleKey="dashboard.favorites"><Favorites /></NoIndex>}
            />
            <Route
              path="/login"
              element={<NoIndex titleKey="auth.login"><Login /></NoIndex>}
            />
            <Route
              path="/signup"
              element={<NoIndex titleKey="auth.signup"><Signup /></NoIndex>}
            />
            <Route
              path="/forgot-password"
              element={<NoIndex titleKey="auth.forgotTitle"><ForgotPassword /></NoIndex>}
            />
            <Route
              path="/reset-password"
              element={<NoIndex titleKey="auth.resetTitle"><ResetPassword /></NoIndex>}
            />
            <Route
              path="/dashboard"
              element={<NoIndex titleKey="dashboard.title"><Dashboard /></NoIndex>}
            >
              <Route index element={<MyListings />} />
              <Route path="favorites" element={<Navigate to="/favorites" replace />} />
              <Route path="settings" element={<Settings />} />
              <Route path="plans" element={<Plans />} />
            </Route>
            <Route
              path="/messages"
              element={<NoIndex titleKey="msg.title"><Messages /></NoIndex>}
            />
            <Route
              path="/messages/:id"
              element={<NoIndex titleKey="msg.title"><Messages /></NoIndex>}
            />
            <Route path="/auth/callback" element={<NoIndex titleKey="auth.login"><AuthCallback /></NoIndex>} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="*" element={<NoIndex titleKey="error.title"><NotFound /></NoIndex>} />
          </Route>
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
