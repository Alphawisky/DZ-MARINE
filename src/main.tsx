import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { UiProvider } from '@/lib/i18n';
import { AuthProvider } from '@/lib/auth';
import { initErrorReporting } from '@/lib/errorReporting';

// Reports uncaught errors to Sentry when VITE_SENTRY_DSN is configured;
// no-op otherwise (see src/lib/errorReporting.ts).
initErrorReporting();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UiProvider>
      <AuthProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AuthProvider>
    </UiProvider>
  </StrictMode>
);
