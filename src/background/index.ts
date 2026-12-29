import { STORAGE_KEY } from '@src/constant';
import { resolveLocale, translate } from '@src/i18n';
import { SinkApiClient } from '@src/services/sink-api';
import {
  getActiveInstanceState,
  loadAppState,
  setPendingAction,
  updateInstanceLinksCache,
  upsertInstance,
} from '@src/services/storage';
import {
  addStorageListener,
  applySidePanelActionBehavior,
  focusTab,
  getActiveTab,
  openOptionsPage,
  openSidePanel,
  probeDashboardTabToken,
  setActionBadge,
  showNotification,
  supportsSidePanel,
} from '@src/util/browser';
import {
  buildShortUrl,
  cleanTrackingParams,
  formatShortLinkCopy,
  getDisplayHost,
  isHttpUrl,
  normalizeComparableUrl,
} from '@src/util/url';

/* eslint-disable @typescript-eslint/no-explicit-any */
const ext = (globalThis as any).browser ?? (globalThis as any).chrome;
const isBrowserNamespace = Boolean(
  (globalThis as any).browser && ext === (globalThis as any).browser
);

const MENU_IDS = {
  SHORTEN_PAGE: 'sink-shorten-page',
  SHORTEN_LINK: 'sink-shorten-link',
  SHORTEN_SELECTION: 'sink-shorten-selection',
  CUSTOMIZE_LINK: 'sink-customize-link',
  DECODE_QR: 'sink-decode-qr',
  OPEN_SIDEPANEL: 'sink-open-sidepanel',
} as const;

async function rebuildContextMenus() {
  if (!ext?.contextMenus?.removeAll) return;
  const state = await loadAppState();
  const locale = resolveLocale(state.preferences.locale);

  if (isBrowserNamespace) {
    try {
      await ext.contextMenus.removeAll();
    } catch {
      // ignore menu teardown errors
    }
  } else {
    await new Promise<void>(resolve => {
      try {
        const r = ext.contextMenus.removeAll(() => resolve());
        if (r && typeof r.then === 'function') r.then(() => resolve()).catch(() => resolve());
      } catch {
        resolve();
      }
    });
  }

  const items: { id: string; title: string; contexts: string[] }[] = [
    {
      id: MENU_IDS.SHORTEN_PAGE,
      title: translate(locale, 'ctxShortenPage'),
      contexts: ['page'],
    },
    {
      id: MENU_IDS.SHORTEN_LINK,
      title: translate(locale, 'ctxShortenLink'),
      contexts: ['link'],
    },
    {
      id: MENU_IDS.SHORTEN_SELECTION,
      title: translate(locale, 'ctxShortenSelection'),
      contexts: ['selection'],
    },
    {
      id: MENU_IDS.CUSTOMIZE_LINK,
      title: translate(locale, 'ctxCustomizeLink'),
      contexts: ['link', 'image', 'video', 'audio'],
    },
    {
      id: MENU_IDS.DECODE_QR,
      title: translate(locale, 'ctxDecodeQr'),
      contexts: ['image'],
    },
  ];

  if (supportsSidePanel()) {
    items.push({
      id: MENU_IDS.OPEN_SIDEPANEL,
      title: translate(locale, 'ctxOpenSidePanel'),
      contexts: ['page', 'action'],
    });
  }

  for (const item of items) {
    try {
      ext.contextMenus.create(item);
    } catch {
      // Ignore duplicate menu ID races
    }
  }
}

async function updateBadgeForTab(tabId?: number, tabUrl?: string) {
  const { state, activeInstance } = await getActiveInstanceState();
  if (!state.preferences.showTabBadge || !activeInstance || !tabUrl || !isHttpUrl(tabUrl)) {
    await setActionBadge(tabId, '');
    return;
  }

  const cached = state.linksCache[activeInstance.id] || [];
  const cleaned = cleanTrackingParams(tabUrl).cleaned;
  const matched = cached.some(l => l.url === tabUrl || l.url === cleaned);
  await setActionBadge(tabId, matched ? '✓' : '', '#10b981');
}

async function tryOpenPopupOrOptions(fallbackHash?: string) {
  try {
    if (ext?.action?.openPopup) {
      await ext.action.openPopup();
      return;
    }
  } catch {
    // openPopup can throw outside a user gesture or when unsupported
  }
  if (fallbackHash) {
    openOptionsPage(fallbackHash);
  }
}

function extractUrlFromSelection(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const directMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (directMatch && isHttpUrl(directMatch[0])) {
    return directMatch[0].replace(/[),.;!?]+$/, '');
  }
  const firstToken = trimmed.split(/\s+/)[0]?.replace(/^[("'<\[]+|[)"'\]>,.;!?]+$/g, '');
  if (firstToken && /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s]*)?$/i.test(firstToken)) {
    const candidate = `https://${firstToken}`;
    if (isHttpUrl(candidate)) return candidate;
  }
  return null;
}

async function copyTextInTab(
  tabId: number | undefined,
  text: string
): Promise<boolean> {
  if (tabId === undefined || !ext?.scripting?.executeScript) return false;
  const copyFn = async (value: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {
      // Fallback to execCommand below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  try {
    if (isBrowserNamespace) {
      const results = await ext.scripting.executeScript({
        target: { tabId },
        func: copyFn,
        args: [text],
      });
      return Boolean(results?.[0]?.result);
    }
    return await new Promise<boolean>(resolve => {
      try {
        const maybePromise = ext.scripting.executeScript(
          { target: { tabId }, func: copyFn, args: [text] },
          (results: any[]) => {
            if (ext.runtime?.lastError) {
              resolve(false);
              return;
            }
            resolve(Boolean(results?.[0]?.result));
          }
        );
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise
            .then((results: any[]) => resolve(Boolean(results?.[0]?.result)))
            .catch(() => resolve(false));
        }
      } catch {
        resolve(false);
      }
    });
  } catch {
    return false;
  }
}

async function quickShortenUrl(rawUrl: string, title?: string, tabId?: number) {
  const { state, activeInstance } = await getActiveInstanceState();
  const locale = resolveLocale(state.preferences.locale);

  if (!activeInstance) {
    showNotification(
      translate(locale, 'appName'),
      translate(locale, 'notifNoInstance')
    );
    openOptionsPage('instances');
    return;
  }

  if (!isHttpUrl(rawUrl)) return;

  const targetUrl = state.preferences.autoCleanTracking
    ? cleanTrackingParams(rawUrl).cleaned
    : rawUrl;

  const client = new SinkApiClient(activeInstance);
  const cached = state.linksCache[activeInstance.id] || [];

  try {
    const comparableTarget = normalizeComparableUrl(targetUrl);
    let existing =
      cached.find(l => normalizeComparableUrl(l.url) === comparableTarget) || null;
    if (!existing) {
      const remoteHits = await client.findLinksByUrl(targetUrl, cached);
      existing = remoteHits[0] || null;
    }

    const defaultDomain =
      state.preferences.defaultDomainByInstance[activeInstance.id] || undefined;
    const link =
      existing ??
      (await client.createLink({
        url: targetUrl,
        domain: defaultDomain,
        disableOg: activeInstance.disableOg,
        redirectWithQuery: activeInstance.redirectWithQuery,
      }));
    const shortUrl = buildShortUrl(activeInstance.url, link.slug, link.domain);
    const copyText = formatShortLinkCopy(
      shortUrl,
      state.preferences.defaultCopyFormat,
      title || link.title
    );

    if (!existing) {
      const nextLinks = [link, ...cached.filter(l => l.slug !== link.slug)];
      await updateInstanceLinksCache(activeInstance.id, nextLinks);
    }

    const msg = existing
      ? `${translate(locale, 'notifExisting')}: ${shortUrl}`
      : `${translate(locale, 'notifShortened')}: ${shortUrl}`;

    const copiedInTab = await copyTextInTab(tabId, copyText);

    await setActionBadge(tabId, '✓', '#10b981');
    showNotification(translate(locale, 'appName'), msg);

    if (!copiedInTab) {
      await setPendingAction({
        type: 'copy',
        url: targetUrl,
        title,
        copyText,
        message: msg,
        createdAt: Date.now(),
      });
      await tryOpenPopupOrOptions();
    }
  } catch {
    showNotification(
      translate(locale, 'appName'),
      translate(locale, 'notifFailed')
    );
  }
}

async function syncSidePanelBehavior() {
  const state = await loadAppState();
  await applySidePanelActionBehavior(Boolean(state.preferences.openInSidePanel));
}

if (ext?.runtime?.onInstalled?.addListener) {
  ext.runtime.onInstalled.addListener(() => {
    rebuildContextMenus();
    void syncSidePanelBehavior();
  });
}

if (ext?.runtime?.onStartup?.addListener) {
  ext.runtime.onStartup.addListener(() => {
    rebuildContextMenus();
    void syncSidePanelBehavior();
  });
}

if (ext?.contextMenus?.onClicked?.addListener) {
  ext.contextMenus.onClicked.addListener(async (info: any, tab: any) => {
    if (info.menuItemId === MENU_IDS.SHORTEN_PAGE && tab?.url) {
      await quickShortenUrl(tab.url, tab.title, tab.id);
    } else if (info.menuItemId === MENU_IDS.SHORTEN_LINK && info.linkUrl) {
      await quickShortenUrl(info.linkUrl, undefined, tab?.id);
    } else if (info.menuItemId === MENU_IDS.SHORTEN_SELECTION) {
      const extracted = extractUrlFromSelection(info.selectionText);
      if (extracted) {
        await quickShortenUrl(extracted, tab?.title, tab?.id);
      } else {
        const state = await loadAppState();
        const locale = resolveLocale(state.preferences.locale);
        showNotification(
          translate(locale, 'appName'),
          translate(locale, 'urlRequired')
        );
      }
    } else if (info.menuItemId === MENU_IDS.CUSTOMIZE_LINK) {
      const targetUrl = info.linkUrl || info.srcUrl || tab?.url;
      if (targetUrl) {
        await setPendingAction({
          type: 'shorten',
          url: targetUrl,
          title: tab?.title,
          createdAt: Date.now(),
        });
        await tryOpenPopupOrOptions('links');
      }
    } else if (info.menuItemId === MENU_IDS.DECODE_QR && info.srcUrl) {
      await setPendingAction({
        type: 'decode-qr',
        url: info.srcUrl,
        createdAt: Date.now(),
      });
      await tryOpenPopupOrOptions('qr');
    } else if (info.menuItemId === MENU_IDS.OPEN_SIDEPANEL) {
      await openSidePanel(tab?.windowId);
    }
  });
}

if (ext?.commands?.onCommand?.addListener) {
  ext.commands.onCommand.addListener(async (command: string) => {
    if (command === 'open-sidepanel') {
      const activeTab = await getActiveTab();
      await openSidePanel(activeTab?.windowId);
      return;
    }
    if (command === 'quick-shorten') {
      const activeTab = await getActiveTab();
      if (activeTab?.url) {
        await quickShortenUrl(activeTab.url, activeTab.title, activeTab.id);
      }
    }
  });
}

if (ext?.tabs?.onActivated?.addListener) {
  ext.tabs.onActivated.addListener(async (activeInfo: { tabId: number }) => {
    try {
      const tab = await ext.tabs.get(activeInfo.tabId);
      await updateBadgeForTab(tab?.id, tab?.url);
    } catch {
      // Ignore closed tab errors
    }
  });
}

if (ext?.tabs?.onUpdated?.addListener) {
  ext.tabs.onUpdated.addListener(
    async (tabId: number, changeInfo: { url?: string; status?: string }, tab: any) => {
      if (tab?.active && (changeInfo.url || changeInfo.status === 'complete')) {
        await updateBadgeForTab(tabId, changeInfo.url || tab.url);
      }
    }
  );
}

let lastLocalePref = '';
let lastOpenInSidePanelPref: boolean | null = null;
addStorageListener((changes, area) => {
  if (area !== 'local' || !changes[STORAGE_KEY]?.newValue) return;
  const next = changes[STORAGE_KEY].newValue;
  const nextLocale = next?.preferences?.locale || 'auto';
  if (nextLocale !== lastLocalePref) {
    lastLocalePref = nextLocale;
    rebuildContextMenus();
  }
  const nextSidePanel = Boolean(next?.preferences?.openInSidePanel);
  if (nextSidePanel !== lastOpenInSidePanelPref) {
    lastOpenInSidePanelPref = nextSidePanel;
    void applySidePanelActionBehavior(nextSidePanel);
  }
  getActiveTab().then(tab => {
    if (tab?.id !== undefined) {
      updateBadgeForTab(tab.id, tab.url);
    }
  });
});

// Background watcher for Web Dashboard 1-click login sync (survives Popup close)
const activeDashboardWatchers = new Map<number, ReturnType<typeof setInterval>>();

function clearDashboardWatcher(tabId: number) {
  const timer = activeDashboardWatchers.get(tabId);
  if (timer) {
    clearInterval(timer);
    activeDashboardWatchers.delete(tabId);
  }
}

async function tabStillExists(tabId: number): Promise<boolean> {
  if (!ext?.tabs?.get) return true;
  try {
    if (isBrowserNamespace) {
      const t = await ext.tabs.get(tabId);
      return Boolean(t);
    }
    return await new Promise<boolean>(resolve => {
      const r = ext.tabs.get(tabId, (t: any) => {
        if (ext.runtime?.lastError || !t) resolve(false);
        else resolve(true);
      });
      if (r && typeof r.then === 'function') {
        r.then((t: any) => resolve(Boolean(t))).catch(() => resolve(false));
      }
    });
  } catch {
    return false;
  }
}

function startDashboardLoginWatcher(payload: {
  tabId: number;
  openerTabId?: number;
  instanceUrl: string;
  instanceName?: string;
  customDomains?: string[];
  cfAccessClientId?: string;
  cfAccessClientSecret?: string;
}) {
  const { tabId, openerTabId, instanceUrl } = payload;
  clearDashboardWatcher(tabId);

  let attempts = 0;
  let busy = false;
  const MAX_ATTEMPTS = 75;

  const poll = async () => {
    if (busy) return;
    busy = true;
    attempts += 1;

    try {
      if (attempts > MAX_ATTEMPTS || !(await tabStillExists(tabId))) {
        clearDashboardWatcher(tabId);
        return;
      }

      const probe = await probeDashboardTabToken(tabId);
      if (!probe) return;

      if (probe.isAuthedWithoutSiteToken) {
        clearDashboardWatcher(tabId);
        return;
      }

      if (!probe.token) return;

      clearDashboardWatcher(tabId);

      const client = new SinkApiClient({
        url: instanceUrl,
        token: probe.token,
        cfAccessClientId: payload.cfAccessClientId,
        cfAccessClientSecret: payload.cfAccessClientSecret,
      });

      const verified = await client.probeInstance();
      await upsertInstance(
        {
          name: payload.instanceName?.trim() || getDisplayHost(instanceUrl) || 'Sink',
          url: instanceUrl,
          token: probe.token,
          cfAccessClientId: payload.cfAccessClientId,
          cfAccessClientSecret: payload.cfAccessClientSecret,
          customDomains: payload.customDomains || [],
          discoveredDomains: verified.config?.domains || [],
          userEmail: verified.verify?.userEmail,
          isAdmin: verified.verify?.isAdmin,
          linkProxyEnabled: verified.config?.linkProxyEnabled,
          maxUrlLength: verified.config?.maxUrlLength,
          disableOg: verified.verify?.disableOg,
          redirectWithQuery: verified.verify?.redirectWithQuery,
          legacyMode: verified.legacyMode,
          lastVerifiedAt: Math.floor(Date.now() / 1000),
        },
        true
      );

      const state = await loadAppState();
      const locale = resolveLocale(state.preferences.locale);
      showNotification(
        translate(locale, 'appName'),
        `${translate(locale, 'connected')}: ${getDisplayHost(instanceUrl)}`
      );

      if (openerTabId !== undefined) {
        await focusTab(openerTabId);
      }
    } catch {
      // Keep waiting until timeout or valid token
    } finally {
      busy = false;
    }
  };

  void poll();
  const timer = setInterval(() => {
    void poll();
  }, 1200);
  activeDashboardWatchers.set(tabId, timer);
}

if (ext?.runtime?.onMessage?.addListener) {
  ext.runtime.onMessage.addListener((msg: any, _sender: any, sendResponse: any) => {
    if (msg?.type === 'sink:proxy-fetch' && typeof msg.url === 'string') {
      fetch(msg.url, {
        method: msg.method || 'GET',
        headers: msg.headers || {},
        body: msg.body,
        credentials: 'include',
      })
        .then(async response => {
          const text = await response.text();
          sendResponse?.({
            ok: response.ok,
            status: response.status,
            contentType: response.headers.get('content-type') || '',
            text,
          });
        })
        .catch((err: unknown) => {
          sendResponse?.({
            networkError: err instanceof Error ? err.message : 'Network error',
          });
        });
      return true;
    }
    if (
      msg?.type === 'sink:watch-dashboard-login' &&
      typeof msg.tabId === 'number' &&
      typeof msg.instanceUrl === 'string'
    ) {
      startDashboardLoginWatcher(msg);
      sendResponse?.({ ok: true });
      return false;
    }
    if (msg?.type === 'sink:cancel-dashboard-watch' && typeof msg.tabId === 'number') {
      clearDashboardWatcher(msg.tabId);
      sendResponse?.({ ok: true });
      return false;
    }
    return false;
  });
}

// Initialize menu and side panel behavior on worker cold start as well
rebuildContextMenus();
void syncSidePanelBehavior();
