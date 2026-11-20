import { Component, type ErrorInfo, type ReactNode } from 'react';
import ErrorFallback from '@/components/ErrorFallback';
import { reportError } from '@/lib/errorReporting';

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * Catches rendering errors so a single broken page cannot blank the whole app.
 * The last error is kept in localStorage to make support/debugging easier.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[DZ Marine] render error', error, info.componentStack);
    // Production reporting (Sentry) when VITE_SENTRY_DSN is configured;
    // no-op otherwise. Reporting never throws.
    reportError(error, { componentStack: info.componentStack });
    try {
      localStorage.setItem(
        'dzmarine:last-error',
        JSON.stringify({
          message: error.message,
          stack: error.stack,
          componentStack: info.componentStack,
          at: new Date().toISOString(),
        })
      );
    } catch {
      /* storage may be unavailable */
    }
  }

  render() {
    if (this.state.error) {
      return <ErrorFallback onRetry={() => this.setState({ error: null })} />;
    }
    return this.props.children;
  }
}
