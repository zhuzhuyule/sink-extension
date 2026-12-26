import { STORAGE_KEY } from '@src/constant';
import { resolveLocale, translate } from '@src/i18n';
import { SinkApiClient } from '@src/services/sink-api';
import {
  getActiveInstanceState,
  loadAppState,
  setPendingAction,
  updateInstanceLinksCache,
} from '@src/services/storage';
import {
  addStorageListener,
  getActiveTab,
  openOptionsPage,
  openSidePanel,
  setActionBadge,
  showNotification,
  supportsSidePanel,
} from '@src/util/browser';
import {
  buildShortUrl,
  cleanTrackingParams,
  formatShortLinkCopy,
  isHttpUrl,
} from '@src/util/url';

/* eslint-disable @typescript-eslint/no-explicit-any */
const ext = (globalThis as any).browser ?? (globalThis as any).chrome;
const isBrowserNamespace = Boolean(
  (globalThis as any).browser && ext === (globalThis as any).browser
);

const MENU_IDS = {
  SHORTEN_PAGE: 'sink-shorten-page',
  SHORTEN_LINK: 'sink-shorten-link',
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
    let existing = cached.find(l => l.url === targetUrl) || null;
    if (!existing) {
      const remoteHits = await client.findLinksByUrl(targetUrl, cached);
      existing = remoteHits[0] || null;
    }

    const link = existing ?? (await client.createLink({ url: targetUrl }));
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

    await setPendingAction({
      type: 'copy',
      url: targetUrl,
      title,
      copyText,
      message: msg,
      createdAt: Date.now(),
    });

    await setActionBadge(tabId, '✓', '#10b981');
    showNotification(translate(locale, 'appName'), msg);
    await tryOpenPopupOrOptions();
  } catch {
    showNotification(
      translate(locale, 'appName'),
      translate(locale, 'notifFailed')
    );
  }
}

if (ext?.runtime?.onInstalled?.addListener) {
  ext.runtime.onInstalled.addListener(() => {
    rebuildContextMenus();
  });
}

if (ext?.runtime?.onStartup?.addListener) {
  ext.runtime.onStartup.addListener(() => {
    rebuildContextMenus();
  });
}

if (ext?.contextMenus?.onClicked?.addListener) {
  ext.contextMenus.onClicked.addListener(async (info: any, tab: any) => {
    if (info.menuItemId === MENU_IDS.SHORTEN_PAGE && tab?.url) {
      await quickShortenUrl(tab.url, tab.title, tab.id);
    } else if (info.menuItemId === MENU_IDS.SHORTEN_LINK && info.linkUrl) {
      await quickShortenUrl(info.linkUrl, undefined, tab?.id);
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
addStorageListener((changes, area) => {
  if (area !== 'local' || !changes[STORAGE_KEY]?.newValue) return;
  const next = changes[STORAGE_KEY].newValue;
  const nextLocale = next?.preferences?.locale || 'auto';
  if (nextLocale !== lastLocalePref) {
    lastLocalePref = nextLocale;
    rebuildContextMenus();
  }
  getActiveTab().then(tab => {
    if (tab?.id !== undefined) {
      updateBadgeForTab(tab.id, tab.url);
    }
  });
});

// Initialize menu on worker cold start as well
rebuildContextMenus();
