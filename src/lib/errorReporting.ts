/**
 * Minimal, dependency-free Sentry error reporter (Sentry Envelope API).
 *
 * Why no @sentry/react SDK here: this keeps the bundle free of a new
 * dependency while still delivering real production error reporting.
 * When `VITE_SENTRY_DSN` is set (see `.env.example`), uncaught errors are
 * POSTed to the Sentry ingest endpoint; otherwise everything is a no-op
 * and errors keep the existing localStorage-only behaviour in
 * `ErrorBoundary`. The official SDK can replace this module later without
 * touching callers (`reportError` / `initErrorReporting` keep their shape).
 *
 * The DSN public key is not a secret (it is meant to be embedded in
 * client code), but keep the real DSN in `.env` / Vercel env vars, never
 * hard-coded here.
 */

export type SentryConfig = {
  host: string;
  projectId: string;
  publicKey: string;
};

const CLIENT_NAME = 'dzmarine.reporter';
const CLIENT_VERSION = '1.0.0';

/** Parses `https://<publicKey>@<host>/<projectId>`; null when absent/malformed. */
export function parseSentryDsn(dsn: string | undefined | null): SentryConfig | null {
  if (!dsn) return null;
  const match = /^https:\/\/([^@]+)@([^/]+)\/(\d+)\/?$/.exec(dsn.trim());
  if (!match) return null;
  return { publicKey: match[1], host: match[2], projectId: match[3] };
}

export type SentryFrame = {
  filename: string;
  function?: string;
  lineno?: number;
  colno?: number;
  in_app?: boolean;
};

/** Parses V8-style stack lines into Sentry frames, oldest first. */
export function parseStackTrace(stack: string | undefined): SentryFrame[] {
  if (!stack) return [];
  const frames: SentryFrame[] = [];
  for (const line of stack.split('\n')) {
    const trimmed = line.trim();
    const match = /^at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(trimmed);
    if (!match) continue;
    const [, fn, filename, lineno, colno] = match;
    frames.push({
      filename,
      function: fn && fn !== 'Object.<anonymous>' ? fn : undefined,
      lineno: Number(lineno),
      colno: Number(colno),
      in_app: !filename.includes('node_modules') && !filename.startsWith('chrome-extension'),
    });
  }
  return frames.reverse();
}

function newEventId(): string {
  const cryptoObj = globalThis.crypto as Crypto | undefined;
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID().replace(/-/g, '');
  let id = '';
  for (let i = 0; i < 32; i++) id += Math.floor(Math.random() * 16).toString(16);
  return id;
}

/**
 * Builds the 3-line Sentry envelope for one error event. Exported for tests;
 * callers should use `reportError` instead.
 */
export function buildSentryEnvelope(
  config: SentryConfig,
  error: unknown,
  extra?: Record<string, unknown>,
): string {
  const eventId = newEventId();
  const err = error instanceof Error ? error : new Error(String(error));
  const event: Record<string, unknown> = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    logger: 'dzmarine',
    environment: (import.meta.env?.MODE as string | undefined) ?? 'production',
    exception: {
      values: [
        {
          type: err.name || 'Error',
          value: err.message,
          stacktrace: { frames: parseStackTrace(err.stack) },
        },
      ],
    },
    ...(extra ? { extra } : {}),
  };
  const eventJson = JSON.stringify(event);
  const header = JSON.stringify({
    event_id: eventId,
    sent_at: new Date().toISOString(),
    sdk: { name: CLIENT_NAME, version: CLIENT_VERSION },
  });
  const itemHeader = JSON.stringify({
    type: 'event',
    content_type: 'application/json',
    length: new TextEncoder().encode(eventJson).length,
  });
  return `${header}\n${itemHeader}\n${eventJson}`;
}

let config: SentryConfig | null = null;
let installed = false;

/**
 * Enables reporting when a valid DSN is provided (defaults to the
 * `VITE_SENTRY_DSN` env var). Installs window error handlers once.
 * Returns true when reporting is enabled, false otherwise.
 */
export function initErrorReporting(
  dsn: string | undefined = import.meta.env.VITE_SENTRY_DSN as string | undefined,
): boolean {
  config = parseSentryDsn(dsn);
  if (!config) return false;
  if (installed || typeof window === 'undefined') return true;
  installed = true;
  window.addEventListener('error', (event) => {
    reportError(event.error ?? new Error(event.message), { source: 'window.onerror' });
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportError(event.reason, { source: 'unhandledrejection' });
  });
  return true;
}

export function isErrorReportingEnabled(): boolean {
  return config !== null;
}

/**
 * Sends one error to Sentry. Safe to call anywhere: no-op when reporting
 * is off, and never throws — reporting must never break the app.
 */
export function reportError(error: unknown, extra?: Record<string, unknown>): void {
  if (!config) return;
  try {
    const envelope = buildSentryEnvelope(config, error, extra);
    void fetch(`https://${config.host}/api/${config.projectId}/envelope/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=${CLIENT_NAME}/${CLIENT_VERSION}, sentry_key=${config.publicKey}`,
      },
      body: envelope,
      keepalive: true,
    }).catch(() => {
      /* Reporting failures are invisible by design. */
    });
  } catch {
    /* Reporting must never break the app. */
  }
}
