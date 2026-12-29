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

export function isLocalHostInput(hostPart: string): boolean {
  const trimmed = (hostPart || '').trim();
  return /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[::1\])(:\d+)?(\/|$)/i.test(
    trimmed
  );
}

export function normalizeInstanceUrl(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    const isLocal = isLocalHostInput(candidate);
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

export interface ParsedInstanceUrlInput {
  protocol: 'https' | 'http';
  hostInput: string;
  normalizedUrl: string;
  hasExplicitProtocol: boolean;
}

export function cleanHostInput(raw: string): string {
  let host = (raw || '').trim();
  while (/^https?:\/\//i.test(host)) {
    host = host.replace(/^https?:\/\//i, '');
  }
  host = host.replace(/[?#].*$/, '');
  host = host
    .replace(/\/dashboard(\/.*)?$/i, '')
    .replace(/\/api(\/.*)?$/i, '')
    .replace(/\/+$/, '');
  return host;
}

export function parseInstanceUrlInput(
  raw: string,
  preferredProtocol: 'https' | 'http' = 'https'
): ParsedInstanceUrlInput {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return {
      protocol: preferredProtocol,
      hostInput: '',
      normalizedUrl: '',
      hasExplicitProtocol: false,
    };
  }

  let explicitProto: 'https' | 'http' | null = null;
  let rest = trimmed;
  while (/^(https?):\/\//i.test(rest)) {
    const match = rest.match(/^(https?):\/\//i);
    if (match) {
      explicitProto = match[1].toLowerCase() === 'http' ? 'http' : 'https';
      rest = rest.slice(match[0].length);
    }
  }

  const hasExplicitProtocol = explicitProto !== null;
  const shouldCleanPath =
    hasExplicitProtocol || /\/(?:dashboard|api)(?:\/|$|\?|#)/i.test(rest);
  const hostInput = shouldCleanPath ? cleanHostInput(rest) : rest;
  const protocol: 'https' | 'http' =
    explicitProto ?? (isLocalHostInput(hostInput) ? 'http' : preferredProtocol);

  const normalizedUrl = hostInput
    ? normalizeInstanceUrl(`${protocol}://${hostInput}`)
    : '';

  return {
    protocol,
    hostInput,
    normalizedUrl,
    hasExplicitProtocol,
  };
}

export interface SmartConnectParsed {
  name?: string;
  url?: string;
  token?: string;
  cfAccessClientId?: string;
  cfAccessClientSecret?: string;
  customDomains?: string[];
  matchedFields: number;
}

function stripQuotes(val: string): string {
  return val.trim().replace(/^["'`]+|["'`]+$/g, '').trim();
}

export function sanitizeSiteToken(raw: string): string {
  let cleaned = (raw || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleaned) return '';
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  cleaned = cleaned.replace(/^bearer\s+/i, '').trim();
  return cleaned;
}

export function parseSmartConnectInput(rawText: string): SmartConnectParsed | null {
  const text = (rawText || '').trim();
  if (!text) return null;

  const result: SmartConnectParsed = { matchedFields: 0 };
  let isStructured = false;

  // 1. JSON payload
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const obj = JSON.parse(text) as Record<string, unknown>;
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const rawUrl = obj.url ?? obj.origin ?? obj.instanceUrl;
        const rawToken = obj.token ?? obj.siteToken ?? obj.password;
        if (typeof rawUrl === 'string' && rawUrl.trim()) {
          const norm = normalizeInstanceUrl(rawUrl);
          if (norm) result.url = norm;
        }
        if (typeof rawToken === 'string' && rawToken.trim()) {
          result.token = rawToken.trim();
        }
        if (typeof obj.name === 'string' && obj.name.trim()) {
          result.name = obj.name.trim();
        }
        if (typeof obj.cfAccessClientId === 'string' && obj.cfAccessClientId.trim()) {
          result.cfAccessClientId = obj.cfAccessClientId.trim();
        }
        if (
          typeof obj.cfAccessClientSecret === 'string' &&
          obj.cfAccessClientSecret.trim()
        ) {
          result.cfAccessClientSecret = obj.cfAccessClientSecret.trim();
        }
        if (Array.isArray(obj.customDomains)) {
          const list = obj.customDomains
            .filter((d): d is string => typeof d === 'string' && Boolean(d.trim()))
            .map(d => d.trim());
          if (list.length > 0) result.customDomains = list;
        }
        isStructured = true;
      }
    } catch {
      // Not valid JSON, continue to other parsers
    }
  }

  // 2. sink://connect?... shareable URI
  if (!isStructured && /^sink:\/\/connect\b/i.test(text)) {
    try {
      const parsed = new URL(text);
      const rawUrl = parsed.searchParams.get('url') || parsed.searchParams.get('origin');
      const rawToken =
        parsed.searchParams.get('token') || parsed.searchParams.get('siteToken');
      const name = parsed.searchParams.get('name');
      const cfId =
        parsed.searchParams.get('cfId') ||
        parsed.searchParams.get('cfAccessClientId');
      const cfSecret =
        parsed.searchParams.get('cfSecret') ||
        parsed.searchParams.get('cfAccessClientSecret');
      const domains = parsed.searchParams.get('domains');

      if (rawUrl) {
        const norm = normalizeInstanceUrl(rawUrl);
        if (norm) result.url = norm;
      }
      if (rawToken?.trim()) result.token = rawToken.trim();
      if (name?.trim()) result.name = name.trim();
      if (cfId?.trim()) result.cfAccessClientId = cfId.trim();
      if (cfSecret?.trim()) result.cfAccessClientSecret = cfSecret.trim();
      if (domains?.trim()) {
        result.customDomains = domains
          .split(',')
          .map(d => d.trim())
          .filter(Boolean);
      }
      isStructured = true;
    } catch {
      // ignore invalid sink:// URI
    }
  }

  // 3. Credentials-in-URL format: https://<token>@s.example.com
  if (!isStructured && /^https?:\/\/[^/\s]+@[^/\s]+/i.test(text) && !/\s/.test(text)) {
    const parsed = safeParseUrl(text);
    if (parsed && (parsed.username || parsed.password)) {
      const extractedToken = decodeURIComponent(
        parsed.password || parsed.username
      ).trim();
      const cleanOriginUrl = normalizeInstanceUrl(
        `${parsed.protocol}//${parsed.host}${parsed.pathname}`
      );
      if (extractedToken && cleanOriginUrl) {
        result.url = cleanOriginUrl;
        result.token = extractedToken;
        isStructured = true;
      }
    }
  }

  // 4. Key-value / .env / wrangler / curl / Cloudflare Access header lines
  if (!isStructured) {
    const cfIdMatch = text.match(
      /cf[-_]access[-_]client[-_]id\s*[:=]\s*["']?([^\s"'\\,;]+)["']?/i
    );
    if (cfIdMatch?.[1]) {
      result.cfAccessClientId = stripQuotes(cfIdMatch[1]);
      isStructured = true;
    }

    const cfSecretMatch = text.match(
      /cf[-_]access[-_]client[-_]secret\s*[:=]\s*["']?([^\s"'\\,;]+)["']?/i
    );
    if (cfSecretMatch?.[1]) {
      result.cfAccessClientSecret = stripQuotes(cfSecretMatch[1]);
      isStructured = true;
    }

    const envTokenMatch = text.match(
      /\b(?:NUXT_SITE_TOKEN|SINK_SITE_TOKEN|SITE_TOKEN)\s*[:=]\s*["']?([^\s"'#;\\]+)["']?/i
    );
    if (envTokenMatch?.[1]) {
      result.token = stripQuotes(envTokenMatch[1]);
      isStructured = true;
    } else {
      const bearerMatch = text.match(
        /authorization\s*:\s*bearer\s+["']?([^\s"'\\]+)["']?/i
      );
      if (bearerMatch?.[1]) {
        result.token = stripQuotes(bearerMatch[1]);
        isStructured = true;
      }
    }

    const envUrlMatch = text.match(
      /\b(?:NUXT_PUBLIC_SITE_URL|SINK_URL|INSTANCE_URL)\s*[:=]\s*["']?(https?:\/\/[^\s"'#;\\]+|[a-z0-9.-]+\.[a-z]{2,}[^\s"'#;\\]*)["']?/i
    );
    if (envUrlMatch?.[1]) {
      const norm = normalizeInstanceUrl(stripQuotes(envUrlMatch[1]));
      if (norm) {
        result.url = norm;
        isStructured = true;
      }
    } else if (isStructured || /[\r\n]|\bcurl\b/i.test(text)) {
      const anyUrlMatch = text.match(/https?:\/\/[^\s"'<>\\]+/i);
      if (anyUrlMatch?.[0]) {
        const norm = normalizeInstanceUrl(anyUrlMatch[0]);
        if (norm) result.url = norm;
      }
    }
  }

  let count = 0;
  if (result.url) count += 1;
  if (result.token) count += 1;
  if (result.name) count += 1;
  if (result.cfAccessClientId) count += 1;
  if (result.cfAccessClientSecret) count += 1;
  if (result.customDomains && result.customDomains.length > 0) count += 1;
  result.matchedFields = count;

  if (count === 0) return null;
  if (!isStructured && count < 2) return null;
  return result;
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

export const LINK_PASSWORD_MASK_PREFIX = '__SINK_MASKED__';

export function isMaskedLinkPassword(password?: string | null): boolean {
  return Boolean(password && password.startsWith(LINK_PASSWORD_MASK_PREFIX));
}

export function formatMaskedPasswordHint(password?: string | null): string {
  if (!isMaskedLinkPassword(password)) return '';
  return password!.slice(LINK_PASSWORD_MASK_PREFIX.length) || '••••••••';
}

export const RESERVED_SINK_SLUGS = new Set(['dashboard', 'api', '_docs', 'cdn-cgi']);

export function isReservedSinkSlug(slug: string): boolean {
  return RESERVED_SINK_SLUGS.has(slug.trim().toLowerCase());
}

export function normalizeComparableUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  const parsed = safeParseUrl(trimmed);
  if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
    return trimmed;
  }
  if (!parsed.search && !parsed.hash) {
    if (parsed.pathname === '/') {
      return `${parsed.protocol}//${parsed.host}`;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.protocol}//${parsed.host}${cleanPath}`;
  }
  return parsed.toString();
}
