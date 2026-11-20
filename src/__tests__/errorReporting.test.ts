import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildSentryEnvelope,
  initErrorReporting,
  isErrorReportingEnabled,
  parseSentryDsn,
  parseStackTrace,
  reportError,
} from '@/lib/errorReporting';

describe('parseSentryDsn', () => {
  it('parses a valid DSN', () => {
    expect(parseSentryDsn('https://abc123@o123456.ingest.sentry.io/7890123')).toEqual({
      publicKey: 'abc123',
      host: 'o123456.ingest.sentry.io',
      projectId: '7890123',
    });
  });

  it('rejects absent or malformed DSNs', () => {
    expect(parseSentryDsn(undefined)).toBeNull();
    expect(parseSentryDsn(null)).toBeNull();
    expect(parseSentryDsn('')).toBeNull();
    expect(parseSentryDsn('not-a-dsn')).toBeNull();
    expect(parseSentryDsn('https://only-host-no-key/123')).toBeNull();
  });
});

describe('parseStackTrace', () => {
  it('parses V8 frames and returns them oldest-first', () => {
    const frames = parseStackTrace(
      'Error: boom\n    at render (https://dzmarine.dz/assets/index.js:10:20)\n    at App (https://dzmarine.dz/assets/index.js:5:3)',
    );
    expect(frames).toHaveLength(2);
    expect(frames[0]).toMatchObject({
      filename: 'https://dzmarine.dz/assets/index.js',
      function: 'App',
      lineno: 5,
      colno: 3,
    });
    expect(frames[1]).toMatchObject({ function: 'render', lineno: 10, colno: 20 });
  });

  it('returns an empty array for missing stacks', () => {
    expect(parseStackTrace(undefined)).toEqual([]);
  });
});

describe('buildSentryEnvelope', () => {
  it('builds a valid 3-line envelope with matching event ids', () => {
    const config = parseSentryDsn('https://abc@o1.ingest.sentry.io/42');
    expect(config).not.toBeNull();
    const envelope = buildSentryEnvelope(config!, new Error('boom'), { where: 'test' });
    const [header, item, event] = envelope.split('\n');
    expect(JSON.parse(header).sdk.name).toBe('dzmarine.reporter');
    expect(JSON.parse(item).type).toBe('event');
    const parsed = JSON.parse(event);
    expect(parsed.level).toBe('error');
    expect(parsed.exception.values[0].value).toBe('boom');
    expect(parsed.extra).toEqual({ where: 'test' });
    expect(parsed.event_id).toBe(JSON.parse(header).event_id);
  });
});

describe('reportError', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does nothing when reporting was never initialized', () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    expect(isErrorReportingEnabled()).toBe(false);
    reportError(new Error('x'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('POSTs an envelope to the Sentry ingest endpoint when initialized', () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    expect(initErrorReporting('https://abc@o1.ingest.sentry.io/42')).toBe(true);
    expect(isErrorReportingEnabled()).toBe(true);
    reportError(new Error('boom'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, opts] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe('https://o1.ingest.sentry.io/api/42/envelope/');
    const headers = opts.headers as Record<string, string>;
    expect(headers['X-Sentry-Auth']).toContain('sentry_key=abc');
    expect(opts.body as string).toContain('boom');
  });
});
