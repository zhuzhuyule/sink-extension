import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { SinkApiClient } from '@src/services/sink-api';
import { consumePendingAction } from '@src/services/storage';
import { useAppState, useToast } from '@src/state/store';
import type { SinkLink, TagSummary } from '@src/types/sink';
import { copyToClipboard } from '@src/util';
import {
  applySidePanelActionBehavior,
  getActiveTab,
  openOptionsPage,
  openSidePanel,
  supportsSidePanel,
  supportsSidePanelBehavior,
} from '@src/util/browser';
import { isHttpUrl } from '@src/util/url';
import { mergeUniqueLinks } from '@src/util/useLinks';
import { InstanceSwitcher } from '@src/components/InstanceSwitcher';
import { LinkComposer } from '@src/components/LinkComposer';
import { OriginPermissionBanner } from '@src/components/OriginPermissionBanner';
import { QRStudioModal } from '@src/components/QRStudioModal';
import { QRStudioPanel } from '@src/components/QRStudioPanel';
import { QuickConnectCard } from '@src/components/QuickConnectCard';
import { SponsorModal } from '@src/components/SponsorModal';
import { Toast } from '@src/components/Toast';
import {
  IconBrandMark,
  IconExternal,
  IconHeart,
  IconLanguage,
  IconMoon,
  IconPin,
  IconSidePanel,
  IconSpinner,
  IconSun,
} from '@src/components/Icons';
import { CompactAnalyticsPanel } from './CompactAnalyticsPanel';
import { CompactLinksList } from './CompactLinksList';

interface CompactWorkspaceProps {
  mode: 'popup' | 'sidepanel';
}

type ViewTab = 'shorten' | 'qr' | 'links' | 'stats';

export const CompactWorkspace = ({ mode }: CompactWorkspaceProps) => {
  const { t, locale } = useI18n();
  const {
    state,
    loaded,
    activeInstance,
    activeLinks,
    switchInstance,
    setLinksForInstance,
    updatePreferences,
  } = useAppState();
  const { showToast } = useToast();

  const [tab, setTab] = useState<ViewTab>('shorten');
  const [visitedTabs, setVisitedTabs] = useState<Record<ViewTab, boolean>>({
    shorten: true,
    qr: false,
    links: false,
    stats: false,
  });
  const [initialUrl, setInitialUrl] = useState('');
  const [initialTitle, setInitialTitle] = useState('');
  const [qrMode, setQrMode] = useState<'generate' | 'decode'>('generate');
  const [decodeImageUrl, setDecodeImageUrl] = useState('');
  const [editingLink, setEditingLink] = useState<SinkLink | null>(null);
  const [tags, setTags] = useState<TagSummary[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [qrState, setQrState] = useState<{ open: boolean; text: string; label?: string }>({
    open: false,
    text: '',
  });
  const [sponsorOpen, setSponsorOpen] = useState(false);

  const selectTab = useCallback((next: ViewTab) => {
    setTab(next);
    setVisitedTabs(prev => (prev[next] ? prev : { ...prev, [next]: true }));
  }, []);

  const client = useMemo(
    () => (activeInstance ? new SinkApiClient(activeInstance) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      activeInstance?.url,
      activeInstance?.token,
      activeInstance?.cfAccessClientId,
      activeInstance?.cfAccessClientSecret,
    ]
  );

  const refreshLinksAndTags = useCallback(async () => {
    if (!activeInstance || !client) return;
    setRefreshing(true);
    try {
      const [listRes, tagsRes] = await Promise.allSettled([
        client.listLinks({ limit: 200, status: 'all', sort: 'newest' }),
        client.listTags(activeLinks),
      ]);
      if (listRes.status === 'fulfilled') {
        await setLinksForInstance(activeInstance.id, listRes.value.links);
      }
      if (tagsRes.status === 'fulfilled') {
        setTags(tagsRes.value);
      }
    } finally {
      setRefreshing(false);
    }
  }, [activeInstance, client, activeLinks, setLinksForInstance]);

  // Load active tab URL or pending background action (e.g. context menu / shortcut copy / decode-qr)
  useEffect(() => {
    let active = true;
    (async () => {
      const pending = await consumePendingAction();
      if (!active) return;

      if (pending?.copyText) {
        await copyToClipboard(pending.copyText);
        showToast(pending.message || t('copied'), 'success');
      }

      if (pending?.type === 'decode-qr' && pending.url) {
        setDecodeImageUrl(pending.url);
        setQrMode('decode');
        selectTab('qr');
        return;
      }

      if (pending?.url && isHttpUrl(pending.url)) {
        setInitialUrl(pending.url);
        setInitialTitle(pending.title || '');
        selectTab('shorten');
        return;
      }

      const activeTab = await getActiveTab();
      if (!active) return;
      if (activeTab?.url && isHttpUrl(activeTab.url)) {
        setInitialUrl(activeTab.url);
        setInitialTitle(activeTab.title || '');
      }
    })();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setEditingLink(null);
    setVisitedTabs({
      shorten: tab === 'shorten',
      qr: tab === 'qr',
      links: tab === 'links',
      stats: tab === 'stats',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInstance?.id]);

  useEffect(() => {
    if (activeInstance && client) {
      refreshLinksAndTags();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInstance?.id]);

  const handleToggleLocale = () => {
    const next = locale === 'zh-CN' ? 'en' : 'zh-CN';
    updatePreferences({ locale: next });
  };

  const handleToggleTheme = () => {
    const isDark = document.documentElement.classList.contains('dark');
    updatePreferences({ theme: isDark ? 'light' : 'dark' });
  };

  const handleLinkSaved = async (saved: SinkLink) => {
    if (!activeInstance) return;
    const merged = mergeUniqueLinks(activeLinks, [saved]);
    await setLinksForInstance(activeInstance.id, merged);
    setEditingLink(null);
  };

  const handleLinkDeleted = async (slug: string) => {
    if (!activeInstance) return;
    await setLinksForInstance(
      activeInstance.id,
      activeLinks.filter(l => l.slug !== slug)
    );
  };

  const handleTogglePinSidePanel = async () => {
    const next = !state.preferences.openInSidePanel;
    await updatePreferences({ openInSidePanel: next });
    await applySidePanelActionBehavior(next);
    showToast(
      next ? t('sidePanelPinnedToast') : t('sidePanelUnpinnedToast'),
      'success'
    );
  };

  const shellClass =
    mode === 'popup'
      ? `sink-popup-body flex flex-col bg-zinc-50 dark:bg-surface-dark ${
          sponsorOpen ? 'min-h-[480px]' : qrState.open ? 'min-h-[430px]' : ''
        }`
      : 'sink-sidepanel-body flex min-h-screen w-full flex-col bg-zinc-50 dark:bg-surface-dark';

  const tabs: { id: ViewTab; label: string }[] = [
    { id: 'shorten', label: t('tabShorten') },
    { id: 'qr', label: t('tabQr') },
    { id: 'links', label: activeInstance ? `${t('tabLinks')} (${activeLinks.length})` : t('tabLinks') },
    { id: 'stats', label: t('tabStats') },
  ];

  return (
    <div className={shellClass}>
      {/* Sticky Header */}
      <header className='sticky top-0 z-30 flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 bg-white/90 px-3.5 py-2.5 backdrop-blur-md dark:border-zinc-800 dark:bg-surface-darkElevated/90'>
        <div className='flex min-w-0 items-center gap-2'>
          <IconBrandMark className='h-6 w-6 shrink-0 text-zinc-900 dark:text-zinc-100' />
          {activeInstance ? (
            <InstanceSwitcher
              instances={state.instances}
              activeInstance={activeInstance}
              onSelect={switchInstance}
              onAdd={() => openOptionsPage('instances')}
            />
          ) : (
            <span className='text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
              Sink
            </span>
          )}
        </div>

        <div className='flex shrink-0 items-center gap-0.5'>
          <button
            type='button'
            onClick={handleToggleLocale}
            title={t('toggleLanguage')}
            className='sink-btn-ghost px-1.5 text-[11px] font-semibold'
          >
            <IconLanguage className='mr-0.5 h-3.5 w-3.5' />
            {locale === 'zh-CN' ? 'EN' : '中'}
          </button>
          <button
            type='button'
            onClick={handleToggleTheme}
            title={t('toggleTheme')}
            className='sink-btn-ghost'
          >
            <IconSun className='hidden h-4 w-4 dark:block' />
            <IconMoon className='block h-4 w-4 dark:hidden' />
          </button>
          {mode === 'popup' && supportsSidePanel() && (
            <button
              type='button'
              onClick={() => openSidePanel()}
              title={t('openSidePanel')}
              className='sink-btn-ghost'
            >
              <IconSidePanel className='h-4 w-4' />
            </button>
          )}
          {mode === 'sidepanel' && supportsSidePanelBehavior() && (
            <button
              type='button'
              onClick={handleTogglePinSidePanel}
              title={
                state.preferences.openInSidePanel
                  ? t('unpinSidePanelDefault')
                  : t('pinSidePanelDefault')
              }
              className={`inline-flex items-center justify-center rounded-md p-1.5 transition-colors ${
                state.preferences.openInSidePanel
                  ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
              }`}
            >
              <IconPin className='h-4 w-4' />
            </button>
          )}
          <button
            type='button'
            onClick={() => setSponsorOpen(true)}
            title={t('sponsorCardTitle')}
            aria-label={t('sponsorCardTitle')}
            className='sink-btn-ghost text-zinc-400 hover:bg-rose-50 hover:text-rose-500 dark:text-zinc-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400'
          >
            <IconHeart className='h-4 w-4' />
          </button>
          <button
            type='button'
            onClick={() =>
              openOptionsPage(
                tab === 'stats' ? 'analytics' : tab === 'qr' ? 'qr' : 'links'
              )
            }
            title={t('openWorkspaceTooltip')}
            className='ml-0.5 inline-flex items-center gap-1 rounded-lg border border-zinc-200/90 bg-zinc-50 px-2 py-1 text-[11px] font-semibold text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700'
          >
            <span>{t('openWorkspaceBtn')}</span>
            <IconExternal className='h-3 w-3 opacity-75' />
          </button>
        </div>
      </header>

      {/* Pinned 4-tab Segmented Navigation (never scrolls away) */}
      {loaded && (
        <div className='shrink-0 space-y-2 px-3.5 pt-2.5'>
          {activeInstance && (
            <OriginPermissionBanner
              instanceUrl={activeInstance.url}
              onGranted={refreshLinksAndTags}
            />
          )}

          <div className='grid grid-cols-4 gap-0.5 rounded-xl bg-zinc-200/70 p-1 dark:bg-zinc-800/80'>
            {tabs.map(item => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type='button'
                  onClick={() => {
                    if (item.id !== 'shorten') setEditingLink(null);
                    if (item.id === 'qr' && !decodeImageUrl) setQrMode('generate');
                    selectTab(item.id);
                  }}
                  className={`whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium ${
                    active
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content (always-on 0px scroll layer prevents scrollbar creation/removal flash) */}
      <main
        className={`min-h-0 overflow-y-scroll px-3.5 pb-3.5 pt-2.5 ${
          mode === 'popup' ? 'flex-auto' : 'flex-1'
        }`}
      >
        {!loaded ? (
          <div className='flex items-center justify-center py-16 text-zinc-400'>
            <IconSpinner className='h-5 w-5 animate-spin' />
          </div>
        ) : activeInstance ? (
          <div className='space-y-3'>
            {(tab === 'shorten' || visitedTabs.shorten) && (
              <div hidden={tab !== 'shorten'}>
                <LinkComposer
                  key={activeInstance.id}
                  instance={activeInstance}
                  existingLinks={activeLinks}
                  availableTags={tags}
                  initialUrl={initialUrl}
                  initialTitle={initialTitle}
                  editingLink={editingLink}
                  autoCleanOnInit={state.preferences.autoCleanTracking}
                  compact
                  onSaved={handleLinkSaved}
                  onCancelEdit={() => setEditingLink(null)}
                  onOpenQr={(text, label) => setQrState({ open: true, text, label })}
                  onCustomizeQr={url => {
                    setInitialUrl(url);
                    setQrMode('generate');
                    selectTab('qr');
                  }}
                />
              </div>
            )}

            {(tab === 'qr' || visitedTabs.qr) && (
              <div hidden={tab !== 'qr'}>
                <QRStudioPanel
                  initialMode={qrMode}
                  initialUrl={initialUrl}
                  initialTitle={initialTitle}
                  initialDecodeImageUrl={decodeImageUrl}
                  instance={activeInstance}
                  links={activeLinks}
                  onShortLinkCreated={handleLinkSaved}
                  onSendToShorten={url => {
                    setInitialUrl(url);
                    selectTab('shorten');
                  }}
                />
              </div>
            )}

            {(tab === 'links' || visitedTabs.links) && (
              <div hidden={tab !== 'links'}>
                <CompactLinksList
                  instance={activeInstance}
                  links={activeLinks}
                  availableTags={tags}
                  isRefreshing={refreshing}
                  inPopup={mode === 'popup'}
                  onRefresh={refreshLinksAndTags}
                  onEdit={link => {
                    setEditingLink(link);
                    selectTab('shorten');
                  }}
                  onDeleted={handleLinkDeleted}
                  onOpenQr={(text, label) => setQrState({ open: true, text, label })}
                />
              </div>
            )}

            {(tab === 'stats' || visitedTabs.stats) && (
              <div hidden={tab !== 'stats'}>
                <CompactAnalyticsPanel
                  instance={activeInstance}
                  links={activeLinks}
                  inPopup={mode === 'popup'}
                  onOpenQr={(text, label) => setQrState({ open: true, text, label })}
                  onGoConnect={() => selectTab('shorten')}
                />
              </div>
            )}
          </div>
        ) : (
          <div className='space-y-3'>
            {tab === 'qr' && (
              <QRStudioPanel
                initialMode={qrMode}
                initialUrl={initialUrl}
                initialTitle={initialTitle}
                initialDecodeImageUrl={decodeImageUrl}
                instance={null}
                links={[]}
                onShortLinkCreated={handleLinkSaved}
                onSendToShorten={url => {
                  setInitialUrl(url);
                  selectTab('shorten');
                }}
              />
            )}

            {tab === 'stats' && (
              <CompactAnalyticsPanel
                instance={null}
                links={[]}
                inPopup={mode === 'popup'}
                onOpenQr={(text, label) => setQrState({ open: true, text, label })}
                onGoConnect={() => selectTab('shorten')}
              />
            )}

            {(tab === 'shorten' || tab === 'links') && (
              <QuickConnectCard compact onSuccess={() => selectTab(tab)} />
            )}
          </div>
        )}
      </main>

      <QRStudioModal
        open={qrState.open}
        text={qrState.text}
        label={qrState.label}
        onClose={() => setQrState(prev => ({ ...prev, open: false }))}
        onCustomize={url => {
          setInitialUrl(url);
          setQrMode('generate');
          selectTab('qr');
        }}
      />
      <SponsorModal open={sponsorOpen} onClose={() => setSponsorOpen(false)} />
      <Toast />
    </div>
  );
};
