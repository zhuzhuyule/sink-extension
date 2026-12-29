/* eslint-disable @typescript-eslint/no-explicit-any */
import { getDisplayHost, isHttpUrl, normalizeInstanceUrl } from '@src/util/url';

type AnyRecord = Record<string, any>;

const memoryStorage = new Map<string, any>();
const memoryListeners = new Set<
  (changes: Record<string, { oldValue?: any; newValue?: any }>, area: string) => void
>();

function getExtApi(): any | null {
  const g = globalThis as AnyRecord;
  if (g.browser?.storage?.local) return g.browser;
  if (g.chrome?.storage?.local) return g.chrome;
  return null;
}

function isFirefoxBrowserNamespace(api: any): boolean {
  const g = globalThis as AnyRecord;
  return Boolean(g.browser && api === g.browser);
}

export function isExtensionContext(): boolean {
  return getExtApi() !== null;
}

export function needsExtensionReload(): boolean {
  const api = getExtApi();
  if (!api?.runtime?.getManifest) return false;
  try {
    const manifest = api.runtime.getManifest();
    const perms = Array.isArray(manifest?.permissions) ? manifest.permissions : [];
    const hosts = Array.isArray(manifest?.host_permissions)
      ? manifest.host_permissions
      : [];
    const optionalHosts = Array.isArray(manifest?.optional_host_permissions)
      ? manifest.optional_host_permissions
      : [];
    return !perms.includes('scripting') || (hosts.length === 0 && optionalHosts.length === 0);
  } catch {
    return false;
  }
}

export function openExtensionsReloadPage(): void {
  const api = getExtApi();
  const target = isFirefoxBrowserNamespace(api)
    ? 'about:debugging#/runtime/this-firefox'
    : 'chrome://extensions';
  if (api?.tabs?.create) {
    api.tabs.create({ url: target, active: true });
    return;
  }
  if (typeof window !== 'undefined') {
    window.open(target, '_blank');
  }
}

export async function storageGet<T = AnyRecord>(
  keys: string | string[]
): Promise<Partial<T>> {
  const api = getExtApi();
  if (api?.storage?.local) {
    if (isFirefoxBrowserNamespace(api)) {
      try {
        const items = await api.storage.local.get(keys);
        return (items || {}) as Partial<T>;
      } catch {
        return {};
      }
    }
    return new Promise(resolve => {
      try {
        const result = api.storage.local.get(keys, (items: AnyRecord) => {
          resolve((items || {}) as Partial<T>);
        });
        if (result && typeof result.then === 'function') {
          result
            .then((items: AnyRecord) => resolve((items || {}) as Partial<T>))
            .catch(() => resolve({}));
        }
      } catch {
        resolve({});
      }
    });
  }
  const keyList = Array.isArray(keys) ? keys : [keys];
  const out: AnyRecord = {};
  for (const k of keyList) {
    if (memoryStorage.has(k)) {
      out[k] = memoryStorage.get(k);
    }
  }
  return out as Partial<T>;
}

export async function storageSet(items: AnyRecord): Promise<void> {
  const api = getExtApi();
  if (api?.storage?.local) {
    if (isFirefoxBrowserNamespace(api)) {
      try {
        await api.storage.local.set(items);
      } catch {
        // ignore storage errors
      }
      return;
    }
    return new Promise(resolve => {
      try {
        const result = api.storage.local.set(items, () => resolve());
        if (result && typeof result.then === 'function') {
          result.then(() => resolve()).catch(() => resolve());
        }
      } catch {
        resolve();
      }
    });
  }
  const changes: Record<string, { oldValue?: any; newValue?: any }> = {};
  for (const [k, v] of Object.entries(items)) {
    changes[k] = { oldValue: memoryStorage.get(k), newValue: v };
    memoryStorage.set(k, v);
  }
  memoryListeners.forEach(fn => fn(changes, 'local'));
}

export async function storageRemove(keys: string | string[]): Promise<void> {
  const api = getExtApi();
  if (api?.storage?.local) {
    if (isFirefoxBrowserNamespace(api)) {
      try {
        await api.storage.local.remove(keys);
      } catch {
        // ignore storage errors
      }
      return;
    }
    return new Promise(resolve => {
      try {
        const result = api.storage.local.remove(keys, () => resolve());
        if (result && typeof result.then === 'function') {
          result.then(() => resolve()).catch(() => resolve());
        }
      } catch {
        resolve();
      }
    });
  }
  const keyList = Array.isArray(keys) ? keys : [keys];
  const changes: Record<string, { oldValue?: any; newValue?: any }> = {};
  for (const k of keyList) {
    if (memoryStorage.has(k)) {
      changes[k] = { oldValue: memoryStorage.get(k), newValue: undefined };
      memoryStorage.delete(k);
    }
  }
  if (Object.keys(changes).length > 0) {
    memoryListeners.forEach(fn => fn(changes, 'local'));
  }
}

export function addStorageListener(
  cb: (changes: Record<string, { oldValue?: any; newValue?: any }>, area: string) => void
): () => void {
  const api = getExtApi();
  if (api?.storage?.onChanged?.addListener) {
    api.storage.onChanged.addListener(cb);
    return () => {
      try {
        api.storage.onChanged.removeListener(cb);
      } catch {
        // ignore teardown errors
      }
    };
  }
  memoryListeners.add(cb);
  return () => memoryListeners.delete(cb);
}

export interface BrowserTab {
  id?: number;
  url?: string;
  title?: string;
  favIconUrl?: string;
  active?: boolean;
  windowId?: number;
}

export async function queryTabs(queryInfo: AnyRecord): Promise<BrowserTab[]> {
  const api = getExtApi();
  if (!api?.tabs?.query) return [];
  if (isFirefoxBrowserNamespace(api)) {
    try {
      const tabs = await api.tabs.query(queryInfo);
      return Array.isArray(tabs) ? tabs : [];
    } catch {
      return [];
    }
  }
  return new Promise(resolve => {
    try {
      const result = api.tabs.query(queryInfo, (tabs: BrowserTab[]) => {
        resolve(Array.isArray(tabs) ? tabs : []);
      });
      if (result && typeof result.then === 'function') {
        result
          .then((tabs: BrowserTab[]) => resolve(Array.isArray(tabs) ? tabs : []))
          .catch(() => resolve([]));
      }
    } catch {
      resolve([]);
    }
  });
}

export async function getActiveTab(): Promise<BrowserTab | null> {
  const tabs = await queryTabs({ active: true, currentWindow: true });
  return tabs[0] ?? null;
}

export function getOriginPattern(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return `${parsed.origin}/*`;
  } catch {
    return null;
  }
}

export async function hasOriginPermission(rawUrl: string): Promise<boolean> {
  const api = getExtApi();
  if (!api?.permissions?.contains) return true;
  const pattern = getOriginPattern(rawUrl);
  if (!pattern) return false;
  if (isFirefoxBrowserNamespace(api)) {
    try {
      return Boolean(await api.permissions.contains({ origins: [pattern] }));
    } catch {
      return false;
    }
  }
  return new Promise(resolve => {
    try {
      const result = api.permissions.contains(
        { origins: [pattern] },
        (granted: boolean) => resolve(Boolean(granted))
      );
      if (result && typeof result.then === 'function') {
        result
          .then((granted: boolean) => resolve(Boolean(granted)))
          .catch(() => resolve(false));
      }
    } catch {
      resolve(false);
    }
  });
}

export async function requestOriginPermission(rawUrl: string): Promise<boolean> {
  const api = getExtApi();
  if (!api?.permissions?.request) return true;
  const pattern = getOriginPattern(rawUrl);
  if (!pattern) return false;
  if (isFirefoxBrowserNamespace(api)) {
    try {
      return Boolean(await api.permissions.request({ origins: [pattern] }));
    } catch {
      return false;
    }
  }
  return new Promise(resolve => {
    try {
      const result = api.permissions.request(
        { origins: [pattern] },
        (granted: boolean) => resolve(Boolean(granted))
      );
      if (result && typeof result.then === 'function') {
        result
          .then((granted: boolean) => resolve(Boolean(granted)))
          .catch(() => resolve(false));
      }
    } catch {
      resolve(false);
    }
  });
}

export async function revokeOriginPermission(rawUrl: string): Promise<boolean> {
  const api = getExtApi();
  if (!api?.permissions?.remove) return true;
  const pattern = getOriginPattern(rawUrl);
  if (!pattern) return false;
  if (isFirefoxBrowserNamespace(api)) {
    try {
      return Boolean(await api.permissions.remove({ origins: [pattern] }));
    } catch {
      return false;
    }
  }
  return new Promise(resolve => {
    try {
      const result = api.permissions.remove(
        { origins: [pattern] },
        (removed: boolean) => resolve(Boolean(removed))
      );
      if (result && typeof result.then === 'function') {
        result
          .then((removed: boolean) => resolve(Boolean(removed)))
          .catch(() => resolve(false));
      }
    } catch {
      resolve(false);
    }
  });
}

export async function requestDashboardSyncPermission(rawUrl: string): Promise<boolean> {
  const api = getExtApi();
  if (!api?.permissions?.request) return true;
  const pattern = getOriginPattern(rawUrl);
  if (!pattern) return false;

  const payload = { permissions: ['scripting'], origins: [pattern] };
  if (isFirefoxBrowserNamespace(api)) {
    try {
      return Boolean(await api.permissions.request(payload));
    } catch {
      return requestOriginPermission(rawUrl);
    }
  }

  return new Promise(resolve => {
    try {
      const result = api.permissions.request(payload, (granted: boolean) => {
        if (api.runtime?.lastError) {
          requestOriginPermission(rawUrl).then(resolve);
          return;
        }
        resolve(Boolean(granted));
      });
      if (result && typeof result.then === 'function') {
        result
          .then((granted: boolean) => resolve(Boolean(granted)))
          .catch(() => requestOriginPermission(rawUrl).then(resolve));
      }
    } catch {
      requestOriginPermission(rawUrl).then(resolve);
    }
  });
}

export interface DashboardTabCandidate {
  tabId: number;
  instanceUrl: string;
  host: string;
  tabUrl: string;
  title?: string;
}

export async function findOpenDashboardTabs(): Promise<DashboardTabCandidate[]> {
  const tabs = await queryTabs({});
  const seen = new Set<string>();
  const candidates: DashboardTabCandidate[] = [];

  for (const tab of tabs) {
    if (tab.id === undefined || !tab.url || !isHttpUrl(tab.url)) continue;
    try {
      const parsed = new URL(tab.url);
      if (!/^\/dashboard(\/|$)/i.test(parsed.pathname)) continue;
      const instanceUrl = normalizeInstanceUrl(tab.url);
      if (!instanceUrl || seen.has(instanceUrl)) continue;
      seen.add(instanceUrl);
      candidates.push({
        tabId: tab.id,
        instanceUrl,
        host: getDisplayHost(instanceUrl),
        tabUrl: tab.url,
        title: tab.title,
      });
    } catch {
      // ignore malformed URLs
    }
  }

  return candidates;
}

export interface DashboardProbeState {
  token: string;
  isCfAccessPage: boolean;
  isAuthedWithoutSiteToken: boolean;
}

export async function probeDashboardTabToken(
  tabId: number
): Promise<DashboardProbeState | null> {
  const api = getExtApi();
  if (!api?.scripting?.executeScript) return null;

  const readTokenScript = () => {
    try {
      const token = (
        window.localStorage.getItem('SinkSiteToken') ||
        window.localStorage.getItem('sink_site_token') ||
        ''
      ).trim();
      const host = window.location.hostname || '';
      const path = window.location.pathname || '';
      const isCfAccessPage =
        host.endsWith('.cloudflareaccess.com') ||
        path.startsWith('/cdn-cgi/access');
      const hasPasswordInput = Boolean(
        document.querySelector('input[type="password"]')
      );
      const isAuthedWithoutSiteToken =
        !token &&
        !isCfAccessPage &&
        !hasPasswordInput &&
        /^\/dashboard\/(links|analytics|settings)/i.test(path);
      return { token, isCfAccessPage, isAuthedWithoutSiteToken };
    } catch {
      return {
        token: '',
        isCfAccessPage: false,
        isAuthedWithoutSiteToken: false,
      };
    }
  };

  if (isFirefoxBrowserNamespace(api)) {
    try {
      const results = await api.scripting.executeScript({
        target: { tabId },
        func: readTokenScript,
      });
      return (results?.[0]?.result as DashboardProbeState) ?? null;
    } catch {
      return null;
    }
  }

  return new Promise(resolve => {
    try {
      const result = api.scripting.executeScript(
        { target: { tabId }, func: readTokenScript },
        (results: Array<{ result?: DashboardProbeState }>) => {
          if (api.runtime?.lastError) {
            resolve(null);
            return;
          }
          resolve(results?.[0]?.result ?? null);
        }
      );
      if (result && typeof result.then === 'function') {
        result
          .then((results: Array<{ result?: DashboardProbeState }>) =>
            resolve(results?.[0]?.result ?? null)
          )
          .catch(() => resolve(null));
      }
    } catch {
      resolve(null);
    }
  });
}

export async function getCurrentExtensionTab(): Promise<BrowserTab | null> {
  const api = getExtApi();
  if (!api?.tabs?.getCurrent) return null;
  if (isFirefoxBrowserNamespace(api)) {
    try {
      return (await api.tabs.getCurrent()) ?? null;
    } catch {
      return null;
    }
  }
  return new Promise(resolve => {
    try {
      const result = api.tabs.getCurrent((tab?: BrowserTab) => resolve(tab ?? null));
      if (result && typeof result.then === 'function') {
        result.then((tab?: BrowserTab) => resolve(tab ?? null)).catch(() => resolve(null));
      }
    } catch {
      resolve(null);
    }
  });
}

export async function focusTab(tabId?: number): Promise<void> {
  if (tabId === undefined) return;
  const api = getExtApi();
  if (!api?.tabs?.update) return;
  try {
    const updated = await new Promise<BrowserTab | null>(resolve => {
      if (isFirefoxBrowserNamespace(api)) {
        api.tabs
          .update(tabId, { active: true })
          .then((t: BrowserTab) => resolve(t ?? null))
          .catch(() => resolve(null));
        return;
      }
      const res = api.tabs.update(tabId, { active: true }, (t?: BrowserTab) =>
        resolve(t ?? null)
      );
      if (res && typeof res.then === 'function') {
        res.then((t?: BrowserTab) => resolve(t ?? null)).catch(() => resolve(null));
      }
    });
    if (updated?.windowId !== undefined && api.windows?.update) {
      api.windows.update(updated.windowId, { focused: true });
    }
  } catch {
    // ignore closed tab
  }
}

export async function openOrFocusTab(
  url: string,
  existingTabId?: number
): Promise<BrowserTab | null> {
  const api = getExtApi();
  if (existingTabId !== undefined && api?.tabs?.update) {
    await focusTab(existingTabId);
    return { id: existingTabId, url, active: true };
  }
  if (!api?.tabs?.create) {
    if (typeof window !== 'undefined') {
      window.open(url, '_blank');
    }
    return null;
  }
  if (isFirefoxBrowserNamespace(api)) {
    try {
      return (await api.tabs.create({ url, active: true })) ?? null;
    } catch {
      return null;
    }
  }
  return new Promise(resolve => {
    try {
      const res = api.tabs.create({ url, active: true }, (tab?: BrowserTab) =>
        resolve(tab ?? null)
      );
      if (res && typeof res.then === 'function') {
        res.then((tab?: BrowserTab) => resolve(tab ?? null)).catch(() => resolve(null));
      }
    } catch {
      resolve(null);
    }
  });
}

export async function sendRuntimeMessage<T = AnyRecord>(
  message: AnyRecord
): Promise<T | null> {
  const api = getExtApi();
  if (!api?.runtime?.sendMessage) return null;
  if (isFirefoxBrowserNamespace(api)) {
    try {
      return (await api.runtime.sendMessage(message)) as T;
    } catch {
      return null;
    }
  }
  return new Promise(resolve => {
    try {
      const res = api.runtime.sendMessage(message, (reply?: T) => {
        if (api.runtime?.lastError) {
          resolve(null);
          return;
        }
        resolve(reply ?? null);
      });
      if (res && typeof res.then === 'function') {
        res.then((reply?: T) => resolve(reply ?? null)).catch(() => resolve(null));
      }
    } catch {
      resolve(null);
    }
  });
}

export function getRuntimeUrl(path: string): string {
  const api = getExtApi();
  if (api?.runtime?.getURL) {
    return api.runtime.getURL(path);
  }
  return `/${path.replace(/^\/+/, '')}`;
}

export function openOptionsPage(hash?: string): void {
  const target = getRuntimeUrl(`src/options/index.html${hash ? `#${hash}` : ''}`);
  const api = getExtApi();
  if (api?.tabs?.create) {
    api.tabs.create({ url: target });
    return;
  }
  if (typeof window !== 'undefined') {
    window.open(target, '_blank');
  }
}

export function supportsSidePanel(): boolean {
  const api = getExtApi();
  return Boolean(api?.sidePanel?.open || api?.sidebarAction?.open);
}

export function supportsSidePanelBehavior(): boolean {
  const api = getExtApi();
  return Boolean(api?.sidePanel?.setPanelBehavior);
}

export async function applySidePanelActionBehavior(
  openInSidePanel: boolean
): Promise<boolean> {
  const api = getExtApi();
  if (!api?.sidePanel?.setPanelBehavior) return false;
  try {
    await api.sidePanel.setPanelBehavior({
      openPanelOnActionClick: Boolean(openInSidePanel),
    });
    return true;
  } catch {
    return false;
  }
}

export async function openSidePanel(windowId?: number): Promise<boolean> {
  const api = getExtApi();
  try {
    if (api?.sidePanel?.open) {
      let targetWindowId = windowId;
      if (targetWindowId === undefined) {
        const tab = await getActiveTab();
        targetWindowId = tab?.windowId;
      }
      if (targetWindowId !== undefined) {
        await api.sidePanel.open({ windowId: targetWindowId });
        return true;
      }
    }
    if (api?.sidebarAction?.open) {
      await api.sidebarAction.open();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function setActionBadge(
  tabId: number | undefined,
  text: string,
  color = '#10b981'
): Promise<void> {
  const api = getExtApi();
  if (!api?.action?.setBadgeText) return;
  try {
    await api.action.setBadgeText({ tabId, text });
    if (text && api.action.setBadgeBackgroundColor) {
      await api.action.setBadgeBackgroundColor({ tabId, color });
    }
  } catch {
    // Tab may already be closed
  }
}

export function showNotification(title: string, message: string): void {
  const api = getExtApi();
  if (!api?.notifications?.create) return;
  try {
    api.notifications.create({
      type: 'basic',
      iconUrl: getRuntimeUrl('icon128.png'),
      title,
      message,
    });
  } catch {
    // Notifications may be unavailable in test environments
  }
}

export function getBrowserLanguage(): string {
  const api = getExtApi();
  if (api?.i18n?.getUILanguage) {
    return api.i18n.getUILanguage();
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language;
  }
  return 'en';
}

export function clearMemoryStorageForTests(): void {
  memoryStorage.clear();
  memoryListeners.clear();
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem('sink_v2_sync_snapshot');
    } catch {
      // ignore
    }
  }
}
