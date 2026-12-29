import { REQUEST_TIMEOUT_MS } from '@src/constant';
import type {
  CounterRow,
  HeatmapRow,
  InstanceProbeResult,
  LinkListResponse,
  LinkPayload,
  LinkSortOrder,
  LinkStatusFilter,
  LogEvent,
  MetricRow,
  OgSuggestion,
  PublicInstanceConfig,
  SinkInstance,
  SinkLink,
  StatsBucket,
  StatsDimension,
  StatsRangePreset,
  TagSummary,
  VerifyResponse,
  ViewDataPoint,
} from '@src/types/sink';
import { isExtensionContext, sendRuntimeMessage } from '@src/util/browser';
import {
  isMaskedLinkPassword,
  normalizeInstanceUrl,
  sanitizeSiteToken,
} from '@src/util/url';

export type SinkApiErrorCode =
  | 'unauthorized'
  | 'access'
  | 'notFound'
  | 'conflict'
  | 'rateLimited'
  | 'network'
  | 'decoding'
  | 'httpStatus';

export class SinkApiError extends Error {
  readonly code: SinkApiErrorCode;
  readonly status?: number;
  readonly detail?: string;

  constructor(
    code: SinkApiErrorCode,
    message: string,
    options?: { status?: number; detail?: string }
  ) {
    super(message);
    this.name = 'SinkApiError';
    this.code = code;
    this.status = options?.status;
    this.detail = options?.detail;
  }
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function toSafeInt(val: unknown): number {
  const num = Number(val);
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : 0;
}

function parseLink(raw: unknown): SinkLink | null {
  if (!isRecord(raw)) return null;
  const url = typeof raw.url === 'string' ? raw.url : '';
  const slug = typeof raw.slug === 'string' ? raw.slug : '';
  if (!url || !slug) return null;
  const now = Math.floor(Date.now() / 1000);
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : now;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
      ? raw.updatedAt
      : createdAt;

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : slug,
    url,
    slug,
    domain: typeof raw.domain === 'string' && raw.domain ? raw.domain : undefined,
    comment: typeof raw.comment === 'string' && raw.comment ? raw.comment : undefined,
    expiration:
      typeof raw.expiration === 'number' && Number.isFinite(raw.expiration)
        ? raw.expiration
        : undefined,
    title: typeof raw.title === 'string' && raw.title ? raw.title : undefined,
    description:
      typeof raw.description === 'string' && raw.description
        ? raw.description
        : undefined,
    image: typeof raw.image === 'string' && raw.image ? raw.image : undefined,
    favicon: typeof raw.favicon === 'string' && raw.favicon ? raw.favicon : undefined,
    apple: typeof raw.apple === 'string' && raw.apple ? raw.apple : undefined,
    google: typeof raw.google === 'string' && raw.google ? raw.google : undefined,
    cloaking: typeof raw.cloaking === 'boolean' ? raw.cloaking : undefined,
    redirectWithQuery:
      typeof raw.redirectWithQuery === 'boolean'
        ? raw.redirectWithQuery
        : undefined,
    disableOg: typeof raw.disableOg === 'boolean' ? raw.disableOg : undefined,
    proxy: typeof raw.proxy === 'boolean' ? raw.proxy : undefined,
    unsafe: typeof raw.unsafe === 'boolean' ? raw.unsafe : undefined,
    geo: isRecord(raw.geo)
      ? Object.fromEntries(
          Object.entries(raw.geo).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string'
          )
        )
      : undefined,
    tags: Array.isArray(raw.tags)
      ? raw.tags.filter((t): t is string => typeof t === 'string' && Boolean(t.trim()))
      : undefined,
    password:
      typeof raw.password === 'string' && raw.password ? raw.password : undefined,
    createdAt,
    updatedAt,
  };
}

function unwrapLinkEnvelope(data: unknown): SinkLink {
  if (isRecord(data) && isRecord(data.link)) {
    const parsed = parseLink(data.link);
    if (parsed) return parsed;
  }
  const direct = parseLink(data);
  if (direct) return direct;
  throw new SinkApiError('decoding', 'Unexpected link response format');
}

function extractRows(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) {
    return data.filter(isRecord);
  }
  if (isRecord(data)) {
    if (Array.isArray(data.data)) return data.data.filter(isRecord);
    if (Array.isArray(data.links)) return data.links.filter(isRecord);
    if (Array.isArray(data.results)) return data.results.filter(isRecord);
  }
  return [];
}

function extractErrorMessage(data: unknown, fallback: string): string {
  if (isRecord(data)) {
    if (typeof data.statusMessage === 'string' && data.statusMessage) {
      return data.statusMessage;
    }
    if (typeof data.message === 'string' && data.message) {
      return data.message;
    }
    if (typeof data.statusText === 'string' && data.statusText) {
      return data.statusText;
    }
  }
  return fallback;
}

function mapSortParam(sort?: LinkSortOrder): 'newest' | 'oldest' | 'az' | 'za' {
  switch (sort) {
    case 'oldest':
      return 'oldest';
    case 'az':
    case 'slugLength':
      return 'az';
    case 'za':
      return 'za';
    case 'mostVisited':
    case 'newest':
    default:
      return 'newest';
  }
}

export function isEndpointUnavailableError(error: unknown): boolean {
  return (
    error instanceof SinkApiError &&
    (error.status === 404 || error.status === 405 || error.status === 501)
  );
}

export function computeRangeTimestamps(preset: StatsRangePreset): {
  startAt: number;
  endAt: number;
  unit: StatsBucket;
} {
  const now = new Date();
  const endAt = Math.floor(now.getTime() / 1000);
  switch (preset) {
    case 'today': {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return { startAt: Math.floor(start.getTime() / 1000), endAt, unit: 'hour' };
    }
    case 'last24h':
      return { startAt: endAt - 24 * 3600, endAt, unit: 'hour' };
    case 'last7d':
      return { startAt: endAt - 7 * 24 * 3600, endAt, unit: 'day' };
    case 'last90d':
      return { startAt: endAt - 90 * 24 * 3600, endAt, unit: 'day' };
    case 'last30d':
    default:
      return { startAt: endAt - 30 * 24 * 3600, endAt, unit: 'day' };
  }
}

export function getClientTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function formatDateBucketParts(
  ms: number,
  timeZone: string
): { y: string; m: string; d: string; h: string } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(ms));
    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = p.value;
    }
    const hour = map.hour === '24' ? '00' : map.hour || '00';
    return {
      y: map.year || '1970',
      m: map.month || '01',
      d: map.day || '01',
      h: hour,
    };
  } catch {
    const dt = new Date(ms);
    return {
      y: String(dt.getUTCFullYear()),
      m: String(dt.getUTCMonth() + 1).padStart(2, '0'),
      d: String(dt.getUTCDate()).padStart(2, '0'),
      h: String(dt.getUTCHours()).padStart(2, '0'),
    };
  }
}

/**
 * Expands sparse `/api/stats/views` buckets into a contiguous calendar/hourly series
 * so zero-visit days or hours render accurately as 0 instead of misleading straight lines.
 */
export function fillTrendViewsSeries(
  rows: ViewDataPoint[],
  unit: StatsBucket,
  startAt: number,
  endAt: number,
  timeZone?: string
): ViewDataPoint[] {
  if (
    rows.length === 0 ||
    unit === 'minute' ||
    !Number.isFinite(startAt) ||
    !Number.isFinite(endAt) ||
    endAt <= startAt
  ) {
    return rows;
  }

  const tz = timeZone || getClientTimeZone();
  const sample = rows[0].time.trim();
  const isDay = unit === 'day';

  // Only fill standard ISO-like YYYY-MM-DD / YYYY-MM-DD HH buckets
  if (!/^\d{4}-\d{2}-\d{2}/.test(sample)) {
    return rows;
  }

  const usesT = sample.length >= 11 && sample[10] === 'T';
  const hasColonMin = !isDay && /:\d{2}/.test(sample.slice(10));

  const lookup = new Map<string, { visits: number; visitors: number }>();
  for (const row of rows) {
    const clean = row.time.trim();
    const key = isDay
      ? clean.slice(0, 10)
      : clean.slice(0, 13).replace('T', ' ');
    const prev = lookup.get(key);
    lookup.set(key, {
      visits: (prev?.visits ?? 0) + row.visits,
      visitors: (prev?.visitors ?? 0) + row.visitors,
    });
  }

  const stepMs = isDay ? 86_400_000 : 3_600_000;
  const maxPoints = isDay ? 95 : 48;
  const startMs = startAt * 1000;
  const endMs = endAt * 1000;

  const filled: ViewDataPoint[] = [];
  const seen = new Set<string>();

  for (
    let cursor = startMs;
    cursor <= endMs + stepMs / 2 && filled.length < maxPoints;
    cursor += stepMs
  ) {
    const clamped = cursor > endMs ? endMs : cursor;
    const { y, m, d, h } = formatDateBucketParts(clamped, tz);
    const key = isDay ? `${y}-${m}-${d}` : `${y}-${m}-${d} ${h}`;
    if (seen.has(key)) {
      if (cursor >= endMs) break;
      continue;
    }
    seen.add(key);

    const formattedTime = isDay
      ? `${y}-${m}-${d}`
      : `${y}-${m}-${d}${usesT ? 'T' : ' '}${h}${hasColonMin ? ':00' : ''}`;
    const hit = lookup.get(key);
    filled.push({
      time: formattedTime,
      visits: hit?.visits ?? 0,
      visitors: hit?.visitors ?? 0,
    });

    if (cursor >= endMs) break;
  }

  return filled.length > 0 ? filled : rows;
}

function buildPayload(payload: LinkPayload, isEdit: boolean): Record<string, unknown> {
  const body: Record<string, unknown> = {
    url: payload.url.trim(),
  };

  // On create, omitting blank slug lets upstream Sink auto-generate a nanoid slug
  if (payload.slug && payload.slug.trim()) {
    body.slug = payload.slug.trim();
  } else if (isEdit) {
    body.slug = '';
  }

  const stringFields: (keyof LinkPayload)[] = [
    'domain',
    'comment',
    'title',
    'description',
    'image',
    'favicon',
    'apple',
    'google',
  ];
  for (const field of stringFields) {
    const val = payload[field];
    if (typeof val === 'string' && val.trim()) {
      body[field] = val.trim();
    }
  }

  if (typeof payload.password === 'string') {
    if (!isMaskedLinkPassword(payload.password)) {
      if (payload.password.trim()) {
        body.password = payload.password.trim();
      } else if (isEdit && payload.password === '') {
        // Explicit empty string removes existing password protection on PUT /api/link/edit
        body.password = '';
      }
    }
  }

  if (typeof payload.expiration === 'number' && Number.isFinite(payload.expiration)) {
    body.expiration = payload.expiration;
  }

  const boolFields: (keyof LinkPayload)[] = [
    'cloaking',
    'redirectWithQuery',
    'disableOg',
    'proxy',
    'unsafe',
  ];
  for (const field of boolFields) {
    if (typeof payload[field] === 'boolean') {
      body[field] = payload[field];
    }
  }

  if (Array.isArray(payload.tags)) {
    const cleanTags = Array.from(
      new Set(
        payload.tags
          .map(t => t.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 10)
      )
    );
    if (cleanTags.length > 0 || isEdit) {
      body.tags = cleanTags;
    }
  }

  if (payload.geo && Object.keys(payload.geo).length > 0) {
    body.geo = payload.geo;
  } else if (isEdit && payload.geo) {
    body.geo = {};
  }

  return body;
}

export class SinkApiClient {
  readonly baseUrl: string;
  readonly token: string;
  readonly cfAccessClientId?: string;
  readonly cfAccessClientSecret?: string;
  private readonly fetchImpl: typeof fetch;
  private readonly isCustomFetch: boolean;

  constructor(
    instance: Pick<
      SinkInstance,
      'url' | 'token' | 'cfAccessClientId' | 'cfAccessClientSecret'
    >,
    fetchImpl?: typeof fetch
  ) {
    this.baseUrl = normalizeInstanceUrl(instance.url);
    this.token = sanitizeSiteToken(instance.token);
    this.cfAccessClientId = instance.cfAccessClientId?.trim() || undefined;
    this.cfAccessClientSecret = instance.cfAccessClientSecret?.trim() || undefined;
    this.isCustomFetch = Boolean(fetchImpl);
    this.fetchImpl = fetchImpl ?? fetch;
  }

  private buildHeaders(hasJsonBody: boolean): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (hasJsonBody) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    if (this.cfAccessClientId && this.cfAccessClientSecret) {
      headers['CF-Access-Client-Id'] = this.cfAccessClientId;
      headers['CF-Access-Client-Secret'] = this.cfAccessClientSecret;
    }
    return headers;
  }

  private buildUrl(
    path: string,
    query?: Record<string, string | number | undefined>
  ): string {
    const url = new URL(`${this.baseUrl}/${path.replace(/^\/+/, '')}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v === undefined || v === '') continue;
        url.searchParams.set(k, String(v));
      }
    }
    return url.toString();
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PUT',
    path: string,
    options?: {
      query?: Record<string, string | number | undefined>;
      body?: unknown;
      signal?: AbortSignal;
    }
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const onExternalAbort = () => controller.abort();
    if (options?.signal) {
      if (options.signal.aborted) {
        clearTimeout(timer);
        throw new DOMException('Aborted', 'AbortError');
      }
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const targetUrl = this.buildUrl(path, options?.query);
    const headers = this.buildHeaders(options?.body !== undefined);
    const serializedBody =
      options?.body !== undefined ? JSON.stringify(options.body) : undefined;
    const canUseExtensionFallback =
      !this.isCustomFetch && isExtensionContext();

    const executeFetch = async (
      credentials: RequestCredentials
    ): Promise<{ ok: boolean; status: number; contentType: string; text: string }> => {
      const response = await this.fetchImpl(targetUrl, {
        method,
        headers,
        body: serializedBody,
        credentials,
        signal: controller.signal,
      });
      return {
        ok: response.ok,
        status: response.status,
        contentType: (response.headers.get('content-type') || '').toLowerCase(),
        text: await response.text(),
      };
    };

    try {
      let res: { ok: boolean; status: number; contentType: string; text: string };
      try {
        res = await executeFetch('omit');
      } catch (primaryErr) {
        if (!canUseExtensionFallback || options?.signal?.aborted || controller.signal.aborted) {
          throw primaryErr;
        }
        try {
          res = await executeFetch('include');
        } catch {
          const proxied = await sendRuntimeMessage<{
            ok?: boolean;
            status?: number;
            contentType?: string;
            text?: string;
            networkError?: string;
          }>({
            type: 'sink:proxy-fetch',
            url: targetUrl,
            method,
            headers,
            body: serializedBody,
          });
          if (proxied && typeof proxied.status === 'number') {
            res = {
              ok: Boolean(proxied.ok),
              status: proxied.status,
              contentType: (proxied.contentType || '').toLowerCase(),
              text: proxied.text || '',
            };
          } else {
            throw primaryErr;
          }
        }
      }

      // If Cloudflare edge / WAF / Access requires browser cookies (e.g. cf_clearance / CF_Authorization), retry with credentials: include
      if (
        canUseExtensionFallback &&
        !options?.signal?.aborted &&
        (res.status === 401 ||
          res.status === 403 ||
          res.contentType.includes('text/html') ||
          /^\s*<(?:!doctype|html)\b/i.test(res.text))
      ) {
        try {
          const withCreds = await executeFetch('include');
          if (
            withCreds.ok &&
            !withCreds.contentType.includes('text/html') &&
            !/^\s*<(?:!doctype|html)\b/i.test(withCreds.text)
          ) {
            res = withCreds;
          }
        } catch {
          // Keep original response if credentialed retry fails
        }
      }

      const { contentType, text } = res;

      if (
        contentType.includes('text/html') ||
        /^\s*<(?:!doctype|html)\b/i.test(text)
      ) {
        throw new SinkApiError(
          'access',
          'Received HTML login page instead of JSON (check URL or Cloudflare Access credentials)',
          { status: res.status }
        );
      }

      let parsed: unknown = null;
      if (text.trim()) {
        try {
          parsed = JSON.parse(text);
        } catch {
          if (res.ok) {
            throw new SinkApiError('decoding', 'Invalid JSON response from Sink server', {
              status: res.status,
            });
          }
        }
      }

      if (!res.ok) {
        const msg = extractErrorMessage(parsed, `HTTP ${res.status}`);
        if (res.status === 401 || res.status === 403) {
          throw new SinkApiError('unauthorized', msg, {
            status: res.status,
            detail: msg,
          });
        }
        if (res.status === 404) {
          throw new SinkApiError('notFound', msg, {
            status: 404,
            detail: msg,
          });
        }
        if (res.status === 409) {
          throw new SinkApiError('conflict', msg, {
            status: 409,
            detail: msg,
          });
        }
        if (res.status === 429) {
          throw new SinkApiError('rateLimited', msg, {
            status: 429,
            detail: msg,
          });
        }
        throw new SinkApiError('httpStatus', msg, {
          status: res.status,
          detail: msg,
        });
      }

      return (parsed ?? {}) as T;
    } catch (error) {
      if (error instanceof SinkApiError) throw error;
      if (options?.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      if (controller.signal.aborted) {
        throw new SinkApiError('network', 'Request timed out');
      }
      throw new SinkApiError(
        'network',
        error instanceof Error ? error.message : 'Unable to reach Sink server'
      );
    } finally {
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  async verify(signal?: AbortSignal): Promise<VerifyResponse> {
    const data = await this.request<Record<string, unknown>>('GET', 'api/verify', {
      signal,
    });
    return {
      name: typeof data.name === 'string' ? data.name : undefined,
      url: typeof data.url === 'string' ? data.url : undefined,
      authMethod: typeof data.authMethod === 'string' ? data.authMethod : undefined,
      userID: typeof data.userID === 'string' ? data.userID : undefined,
      userEmail: typeof data.userEmail === 'string' ? data.userEmail : undefined,
      accessEnabled:
        typeof data.accessEnabled === 'boolean' ? data.accessEnabled : undefined,
      isAdmin: typeof data.isAdmin === 'boolean' ? data.isAdmin : undefined,
      disableOg: typeof data.disableOg === 'boolean' ? data.disableOg : undefined,
      redirectWithQuery:
        typeof data.redirectWithQuery === 'boolean'
          ? data.redirectWithQuery
          : undefined,
    };
  }

  async getConfig(signal?: AbortSignal): Promise<PublicInstanceConfig> {
    const data = await this.request<Record<string, unknown>>('GET', 'api/config', {
      signal,
    });
    return {
      previewMode: Boolean(data.previewMode),
      slugDefaultLength: toSafeInt(data.slugDefaultLength) || 6,
      maxUrlLength: toSafeInt(data.maxUrlLength) || 2048,
      domains: Array.isArray(data.domains)
        ? data.domains.filter((d): d is string => typeof d === 'string' && Boolean(d.trim()))
        : [],
      linkProxyEnabled: Boolean(data.linkProxyEnabled),
    };
  }

  async probeInstance(signal?: AbortSignal): Promise<InstanceProbeResult> {
    let verify: VerifyResponse | null = null;
    let config: PublicInstanceConfig | null = null;
    let legacyMode = false;

    const [verifyResult, configResult] = await Promise.allSettled([
      this.verify(signal),
      this.getConfig(signal),
    ]);

    if (configResult.status === 'fulfilled') {
      config = configResult.value;
    }

    if (verifyResult.status === 'fulfilled') {
      verify = verifyResult.value;
    } else if (isEndpointUnavailableError(verifyResult.reason)) {
      // Fallback for older Sink servers lacking /api/verify
      legacyMode = true;
      await this.listLinks({ limit: 1, signal });
    } else {
      throw verifyResult.reason;
    }

    return { verify, config, legacyMode };
  }

  async listLinks(params?: {
    limit?: number;
    cursor?: string;
    status?: LinkStatusFilter;
    sort?: LinkSortOrder;
    tag?: string;
    domain?: string;
    signal?: AbortSignal;
  }): Promise<LinkListResponse> {
    const data = await this.request<Record<string, unknown>>('GET', 'api/link/list', {
      query: {
        limit: params?.limit ?? 100,
        cursor: params?.cursor,
        status: params?.status ?? 'all',
        sort: mapSortParam(params?.sort),
        tag: params?.tag,
        domain: params?.domain,
      },
      signal: params?.signal,
    });
    if (!Array.isArray(data.links)) {
      throw new SinkApiError('decoding', 'Expected links array from /api/link/list');
    }
    const links = data.links
      .map(parseLink)
      .filter((item): item is SinkLink => item !== null);
    return {
      links,
      listComplete: Boolean(data.list_complete ?? data.listComplete ?? true),
      cursor: typeof data.cursor === 'string' && data.cursor ? data.cursor : undefined,
    };
  }

  async searchLinks(
    params: {
      q?: string;
      slug?: string;
      tag?: string;
      domain?: string;
      status?: LinkStatusFilter;
      limit?: number;
      signal?: AbortSignal;
    },
    fallbackLinks?: SinkLink[]
  ): Promise<SinkLink[]> {
    try {
      const data = await this.request<unknown>('GET', 'api/link/search', {
        query: {
          q: params.q,
          slug: params.slug,
          tag: params.tag,
          domain: params.domain,
          status: params.status ?? 'all',
          limit: params.limit ?? 100,
        },
        signal: params.signal,
      });
      return extractRows(data)
        .map(row => parseLink(isRecord(row.link) ? row.link : row))
        .filter((item): item is SinkLink => item !== null);
    } catch (error) {
      if (isEndpointUnavailableError(error) && fallbackLinks) {
        const q = (params.q || '').trim().toLowerCase();
        return fallbackLinks.filter(link => {
          if (params.tag && !link.tags?.includes(params.tag)) return false;
          if (params.domain && link.domain !== params.domain) return false;
          if (!q) return true;
          return (
            link.slug.toLowerCase().includes(q) ||
            link.url.toLowerCase().includes(q) ||
            (link.comment || '').toLowerCase().includes(q) ||
            (link.tags || []).some(t => t.toLowerCase().includes(q))
          );
        });
      }
      throw error;
    }
  }

  async findLinksByUrl(
    url: string,
    fallbackLinks?: SinkLink[],
    signal?: AbortSignal
  ): Promise<SinkLink[]> {
    try {
      const data = await this.request<unknown>('POST', 'api/link/search', {
        body: { url: url.trim(), limit: 10 },
        signal,
      });
      return extractRows(data)
        .map(row => parseLink(isRecord(row.link) ? row.link : row))
        .filter((item): item is SinkLink => item !== null);
    } catch (error) {
      if (isEndpointUnavailableError(error)) {
        const target = url.trim();
        return (fallbackLinks || []).filter(link => link.url === target);
      }
      throw error;
    }
  }

  async queryLink(slug: string, signal?: AbortSignal): Promise<SinkLink> {
    const data = await this.request<unknown>('GET', 'api/link/query', {
      query: { slug },
      signal,
    });
    return unwrapLinkEnvelope(data);
  }

  async createLink(payload: LinkPayload): Promise<SinkLink> {
    const data = await this.request<unknown>('POST', 'api/link/create', {
      body: buildPayload(payload, false),
    });
    return unwrapLinkEnvelope(data);
  }

  async editLink(payload: LinkPayload): Promise<SinkLink> {
    const data = await this.request<unknown>('PUT', 'api/link/edit', {
      body: buildPayload(payload, true),
    });
    return unwrapLinkEnvelope(data);
  }

  async deleteLink(slug: string, deleteAssets = false): Promise<void> {
    await this.request<unknown>('POST', 'api/link/delete', {
      body: deleteAssets ? { slug, deleteAssets: true } : { slug },
    });
  }

  async listTags(
    fallbackLinks?: SinkLink[],
    signal?: AbortSignal
  ): Promise<TagSummary[]> {
    try {
      const data = await this.request<unknown>('GET', 'api/link/tags', { signal });
      const rawList = Array.isArray(data)
        ? data
        : isRecord(data) && Array.isArray(data.tags)
          ? data.tags
          : [];
      return rawList
        .filter(isRecord)
        .map(item => ({
          name: typeof item.name === 'string' ? item.name : '',
          count: toSafeInt(item.count),
        }))
        .filter(t => Boolean(t.name))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    } catch (error) {
      if (isEndpointUnavailableError(error)) {
        const counts = new Map<string, number>();
        for (const link of fallbackLinks || []) {
          for (const tag of link.tags || []) {
            counts.set(tag, (counts.get(tag) || 0) + 1);
          }
        }
        return Array.from(counts.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      }
      throw error;
    }
  }

  async generateAiSlug(url: string, signal?: AbortSignal): Promise<string> {
    const data = await this.request<Record<string, unknown>>('GET', 'api/link/ai', {
      query: { url: url.trim() },
      signal,
    });
    if (typeof data.slug === 'string' && data.slug.trim()) {
      return data.slug.trim();
    }
    throw new SinkApiError('decoding', 'AI slug response did not contain a slug');
  }

  async generateAiOg(
    url: string,
    locale?: string,
    signal?: AbortSignal
  ): Promise<OgSuggestion> {
    const data = await this.request<Record<string, unknown>>('GET', 'api/link/og-ai', {
      query: { url: url.trim(), locale },
      signal,
    });
    return {
      title: typeof data.title === 'string' ? data.title.trim() : '',
      description: typeof data.description === 'string' ? data.description.trim() : '',
    };
  }

  async getCounters(params?: {
    ids?: string[];
    startAt?: number;
    endAt?: number;
    slug?: string;
    signal?: AbortSignal;
  }): Promise<CounterRow[]> {
    const data = await this.request<unknown>('GET', 'api/stats/counters', {
      query: {
        id: params?.ids?.length ? params.ids.join(',') : undefined,
        slug: params?.slug,
        startAt: params?.startAt,
        endAt: params?.endAt,
      },
      signal: params?.signal,
    });
    return extractRows(data).map(row => ({
      id: typeof row.id === 'string' ? row.id : undefined,
      visits: toSafeInt(row.visits),
      visitors: toSafeInt(row.visitors),
      referers: toSafeInt(row.referers),
    }));
  }

  async getViews(params: {
    unit: StatsBucket;
    startAt: number;
    endAt: number;
    id?: string;
    slug?: string;
    timezone?: string;
    signal?: AbortSignal;
  }): Promise<ViewDataPoint[]> {
    const tz = params.timezone ?? getClientTimeZone();
    const data = await this.request<unknown>('GET', 'api/stats/views', {
      query: {
        unit: params.unit,
        clientTimezone: tz,
        startAt: params.startAt,
        endAt: params.endAt,
        id: params.id,
        slug: params.slug,
      },
      signal: params.signal,
    });
    const parsedRows = extractRows(data).map(row => ({
      time:
        typeof row.time === 'string'
          ? row.time
          : typeof row.time === 'number'
            ? String(row.time)
            : '',
      visits: toSafeInt(row.visits),
      visitors: toSafeInt(row.visitors),
    }));
    return fillTrendViewsSeries(
      parsedRows,
      params.unit,
      params.startAt,
      params.endAt,
      tz
    );
  }

  async getMetrics(params: {
    type: StatsDimension;
    startAt: number;
    endAt: number;
    limit?: number;
    id?: string;
    slug?: string;
    signal?: AbortSignal;
  }): Promise<MetricRow[]> {
    const data = await this.request<unknown>('GET', 'api/stats/metrics', {
      query: {
        type: params.type,
        startAt: params.startAt,
        endAt: params.endAt,
        limit: params.limit ?? 10,
        id: params.id,
        slug: params.slug,
      },
      signal: params.signal,
    });
    return extractRows(data).map(row => ({
      name:
        typeof row.name === 'string'
          ? row.name
          : typeof row.name === 'number'
            ? String(row.name)
            : '',
      count: toSafeInt(row.count),
    }));
  }

  async getHeatmap(params: {
    startAt: number;
    endAt: number;
    id?: string;
    slug?: string;
    timezone?: string;
    signal?: AbortSignal;
  }): Promise<HeatmapRow[] | null> {
    try {
      const data = await this.request<unknown>('GET', 'api/stats/heatmap', {
        query: {
          clientTimezone: params.timezone ?? getClientTimeZone(),
          startAt: params.startAt,
          endAt: params.endAt,
          id: params.id,
          slug: params.slug,
        },
        signal: params.signal,
      });
      return extractRows(data).map(row => ({
        weekday: toSafeInt(row.weekday),
        hour: toSafeInt(row.hour),
        visits: toSafeInt(row.visits),
        visitors: toSafeInt(row.visitors),
      }));
    } catch (error) {
      if (isEndpointUnavailableError(error)) return null;
      throw error;
    }
  }

  async getLogEvents(params?: {
    startAt?: number;
    endAt?: number;
    limit?: number;
    slug?: string;
    signal?: AbortSignal;
  }): Promise<LogEvent[] | null> {
    try {
      const data = await this.request<unknown>('GET', 'api/logs/events', {
        query: {
          startAt: params?.startAt,
          endAt: params?.endAt,
          limit: params?.limit ?? 25,
          slug: params?.slug,
        },
        signal: params?.signal,
      });
      return extractRows(data).map((row, idx) => ({
        id: typeof row.id === 'string' && row.id ? row.id : `evt_${idx}`,
        timestamp: Number(row.timestamp || 0),
        slug: typeof row.slug === 'string' ? row.slug : '',
        url: typeof row.url === 'string' ? row.url : '',
        referer: typeof row.referer === 'string' ? row.referer : '',
        country: typeof row.country === 'string' ? row.country : '',
        region: typeof row.region === 'string' ? row.region : '',
        city: typeof row.city === 'string' ? row.city : '',
        os: typeof row.os === 'string' ? row.os : '',
        browser: typeof row.browser === 'string' ? row.browser : '',
        device: typeof row.device === 'string' ? row.device : '',
        deviceType: typeof row.deviceType === 'string' ? row.deviceType : '',
        domain: typeof row.domain === 'string' ? row.domain : '',
        utm_source: typeof row.utm_source === 'string' ? row.utm_source : '',
        utm_campaign: typeof row.utm_campaign === 'string' ? row.utm_campaign : '',
        language: typeof row.language === 'string' ? row.language : '',
      }));
    } catch (error) {
      if (isEndpointUnavailableError(error)) return null;
      throw error;
    }
  }
}
