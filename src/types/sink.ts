export interface SinkLink {
  id: string;
  url: string;
  slug: string;
  domain?: string;
  comment?: string;
  expiration?: number;
  title?: string;
  description?: string;
  image?: string;
  favicon?: string;
  apple?: string;
  google?: string;
  cloaking?: boolean;
  redirectWithQuery?: boolean;
  disableOg?: boolean;
  proxy?: boolean;
  unsafe?: boolean;
  geo?: Record<string, string>;
  tags?: string[];
  password?: string;
  createdAt: number;
  updatedAt: number;
}

export interface LinkPayload {
  url: string;
  slug?: string;
  domain?: string;
  comment?: string;
  tags?: string[];
  expiration?: number;
  title?: string;
  description?: string;
  image?: string;
  favicon?: string;
  apple?: string;
  google?: string;
  cloaking?: boolean;
  redirectWithQuery?: boolean;
  disableOg?: boolean;
  proxy?: boolean;
  unsafe?: boolean;
  geo?: Record<string, string>;
  password?: string;
}

export type LinkStatusFilter = 'active' | 'expired' | 'all';
export type LinkSortOrder =
  | 'newest'
  | 'oldest'
  | 'mostVisited'
  | 'az'
  | 'za'
  | 'slugLength';
export type LinksViewMode = 'table' | 'card';
export type PopupLinksViewMode = 'table' | 'chip' | 'card';

export interface LinkListResponse {
  links: SinkLink[];
  listComplete: boolean;
  cursor?: string;
}

export interface TagSummary {
  name: string;
  count: number;
}

export interface PublicInstanceConfig {
  previewMode: boolean;
  slugDefaultLength: number;
  maxUrlLength: number;
  domains: string[];
  linkProxyEnabled: boolean;
}

export interface VerifyResponse {
  name?: string;
  url?: string;
  authMethod?: string;
  userID?: string;
  userEmail?: string;
  accessEnabled?: boolean;
  isAdmin?: boolean;
  disableOg?: boolean;
  redirectWithQuery?: boolean;
}

export interface OgSuggestion {
  title: string;
  description: string;
}

export interface LinkCounters {
  visits: number;
  visitors: number;
  referers: number;
}

export interface CounterRow extends LinkCounters {
  id?: string;
}

export interface ViewDataPoint {
  time: string;
  visits: number;
  visitors: number;
}

export interface MetricRow {
  name: string;
  count: number;
}

export interface HeatmapRow {
  weekday: number;
  hour: number;
  visits: number;
  visitors: number;
}

export interface LogEvent {
  id: string;
  timestamp: number;
  slug: string;
  url: string;
  referer: string;
  country: string;
  region: string;
  city: string;
  os: string;
  browser: string;
  device: string;
  deviceType: string;
  domain: string;
  utm_source: string;
  utm_campaign: string;
  language: string;
}

export type StatsBucket = 'minute' | 'hour' | 'day';
export type StatsRangePreset =
  | 'today'
  | 'last24h'
  | 'last7d'
  | 'last30d'
  | 'last90d';

export type StatsDimension =
  | 'slug'
  | 'country'
  | 'referer'
  | 'browser'
  | 'os'
  | 'deviceType'
  | 'utm_source'
  | 'domain';

export interface SinkInstance {
  id: string;
  name: string;
  url: string;
  token: string;
  cfAccessClientId?: string;
  cfAccessClientSecret?: string;
  customDomains?: string[];
  discoveredDomains?: string[];
  userEmail?: string;
  isAdmin?: boolean;
  linkProxyEnabled?: boolean;
  maxUrlLength?: number;
  disableOg?: boolean;
  redirectWithQuery?: boolean;
  lastVerifiedAt?: number;
  legacyMode?: boolean;
}

export interface UtmParams {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
}

export interface UtmPreset {
  id: string;
  name: string;
  params: UtmParams;
}

export type LocalePreference = 'auto' | 'en' | 'zh-CN';
export type ResolvedLocale = 'en' | 'zh-CN';
export type ThemePreference = 'system' | 'light' | 'dark';
export type CopyFormat = 'url' | 'markdown' | 'html';

export interface ExtensionPreferences {
  locale: LocalePreference;
  theme: ThemePreference;
  autoCopyOnCreate: boolean;
  autoCleanTracking: boolean;
  showTabBadge: boolean;
  openInSidePanel: boolean;
  linksViewMode: LinksViewMode;
  popupLinksViewMode: PopupLinksViewMode;
  popupLinksSort: LinkSortOrder;
  autoShowInlineQr: boolean;
  pinnedSlugsByInstance: Record<string, string[]>;
  defaultCopyFormat: CopyFormat;
  defaultDomainByInstance: Record<string, string>;
  utmPresets: UtmPreset[];
}

export interface PendingAction {
  type: 'shorten' | 'edit' | 'copy' | 'decode-qr';
  url?: string;
  title?: string;
  copyText?: string;
  message?: string;
  createdAt: number;
}

export interface AppStorageState {
  version: 2;
  instances: SinkInstance[];
  activeInstanceId: string | null;
  linksCache: Record<string, SinkLink[]>;
  preferences: ExtensionPreferences;
  pendingAction?: PendingAction | null;
}

export interface InstanceProbeResult {
  verify: VerifyResponse | null;
  config: PublicInstanceConfig | null;
  legacyMode: boolean;
}
