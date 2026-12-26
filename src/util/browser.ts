/* eslint-disable @typescript-eslint/no-explicit-any */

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
}
