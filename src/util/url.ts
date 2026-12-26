import { TRACKING_PARAMS } from '@src/constant';
import type { CopyFormat, UtmParams } from '@src/types/sink';

const TRACKING_PARAM_SET = new Set<string>(TRACKING_PARAMS);

export function safeParseUrl(input: string): URL | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed);
  } catch {
    return null;
  }
}

export function isHttpUrl(input: string): boolean {
  const parsed = safeParseUrl(input);
  return parsed !== null && (parsed.protocol === 'http:' || parsed.protocol === 'https:');
}

export function normalizeInstanceUrl(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    const isLocal = /^(localhost|127\.0\.0\.1|\d+\.\d+\.\d+\.\d+)(:\d+)?(\/|$)/i.test(
      candidate
    );
    candidate = `${isLocal ? 'http' : 'https'}://${candidate}`;
  }

  const parsed = safeParseUrl(candidate);
  if (!parsed) return '';

  let pathname = parsed.pathname
    .replace(/\/dashboard(\/.*)?$/i, '')
    .replace(/\/api(\/.*)?$/i, '')
    .replace(/\/+$/, '');

  if (pathname === '/') pathname = '';
  return `${parsed.origin}${pathname}`;
}

export function buildShortUrl(
  instanceUrl: string,
  slug: string,
  domain?: string
): string {
  const cleanSlug = (slug || '').trim().replace(/^\/+/, '');
  const cleanDomain = (domain || '').trim();

  let base = normalizeInstanceUrl(instanceUrl);
  if (cleanDomain) {
    const domainUrl = normalizeInstanceUrl(cleanDomain);
    if (domainUrl) base = domainUrl;
  }

  if (!base) return cleanSlug ? `/${cleanSlug}` : '';
  return cleanSlug ? `${base}/${cleanSlug}` : base;
}

export function getDisplayHost(instanceUrl: string, domain?: string): string {
  const raw = (domain || '').trim() || instanceUrl;
  const parsed = safeParseUrl(normalizeInstanceUrl(raw));
  return parsed ? parsed.host : raw.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

export interface CleanUrlResult {
  cleaned: string;
  removedCount: number;
  removedKeys: string[];
}

export function cleanTrackingParams(rawUrl: string): CleanUrlResult {
  const parsed = safeParseUrl(rawUrl);
  if (!parsed || !parsed.search) {
    return { cleaned: rawUrl, removedCount: 0, removedKeys: [] };
  }

  const removedKeys: string[] = [];
  const toDelete: string[] = [];

  parsed.searchParams.forEach((_, key) => {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAM_SET.has(lower)) {
      if (!toDelete.includes(key)) {
        toDelete.push(key);
        removedKeys.push(key);
      }
    }
  });

  if (toDelete.length === 0) {
    return { cleaned: rawUrl, removedCount: 0, removedKeys: [] };
  }

  for (const key of toDelete) {
    parsed.searchParams.delete(key);
  }

  return {
    cleaned: parsed.toString(),
    removedCount: removedKeys.length,
    removedKeys,
  };
}

export function extractUtmParams(rawUrl: string): UtmParams {
  const parsed = safeParseUrl(rawUrl);
  if (!parsed) return {};
  const keys: (keyof UtmParams)[] = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_term',
    'utm_content',
  ];
  const out: UtmParams = {};
  for (const key of keys) {
    const val = parsed.searchParams.get(key);
    if (val) out[key] = val;
  }
  return out;
}

export function applyUtmParams(rawUrl: string, params: UtmParams): string {
  const parsed = safeParseUrl(rawUrl);
  if (!parsed) return rawUrl;
  const keys: (keyof UtmParams)[] = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_term',
    'utm_content',
  ];
  for (const key of keys) {
    const val = params[key]?.trim();
    if (val) {
      parsed.searchParams.set(key, val);
    } else {
      parsed.searchParams.delete(key);
    }
  }
  return parsed.toString();
}

const SLUG_ALPHABET = 'abcdefghijkmnopqrstuvwxyz23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateRandomSlug(length = 6): string {
  const safeLength = Math.max(4, Math.min(16, Math.floor(length)));
  const values = new Uint8Array(safeLength);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(values);
  } else {
    for (let i = 0; i < safeLength; i += 1) {
      values[i] = Math.floor(Math.random() * 256);
    }
  }
  let result = '';
  for (let i = 0; i < safeLength; i += 1) {
    result += SLUG_ALPHABET[values[i] % SLUG_ALPHABET.length];
  }
  return result;
}

export function getDomainHost(rawUrl: string): string {
  const parsed = safeParseUrl(rawUrl);
  if (!parsed) return '';
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
  return parsed.hostname;
}

export function getFaviconCandidates(rawUrl: string): string[] {
  const host = getDomainHost(rawUrl);
  if (!host) return [];
  return [
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`,
    `https://unavatar.io/${encodeURIComponent(host)}?fallback=false`,
  ];
}

export function formatShortLinkCopy(
  shortUrl: string,
  format: CopyFormat,
  title?: string
): string {
  const label = (title || shortUrl).replace(/[\r\n]+/g, ' ').trim();
  switch (format) {
    case 'markdown':
      return `[${label.replace(/[\[\]]/g, '')}](${shortUrl})`;
    case 'html': {
      const escapedLabel = label
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const escapedUrl = shortUrl.replace(/"/g, '&quot;');
      return `<a href="${escapedUrl}" target="_blank" rel="noopener noreferrer">${escapedLabel}</a>`;
    }
    case 'url':
    default:
      return shortUrl;
  }
}

export function formatRelativeTime(timestampSeconds: number, locale: 'en' | 'zh-CN'): string {
  if (!timestampSeconds) return '';
  const ms = timestampSeconds > 1e12 ? timestampSeconds : timestampSeconds * 1000;
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) return locale === 'zh-CN' ? '刚刚' : 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return locale === 'zh-CN' ? `${diffMin}分钟前` : `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return locale === 'zh-CN' ? `${diffHour}小时前` : `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return locale === 'zh-CN' ? `${diffDay}天前` : `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString(locale === 'zh-CN' ? 'zh-CN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: diffDay > 365 ? 'numeric' : undefined,
  });
}

export function isLinkExpired(expiration?: number): boolean {
  if (!expiration) return false;
  const expSec = expiration > 1e12 ? Math.floor(expiration / 1000) : expiration;
  return expSec <= Math.floor(Date.now() / 1000);
}

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

export function toCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
