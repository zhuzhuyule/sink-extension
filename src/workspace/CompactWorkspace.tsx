import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { SinkApiClient } from '@src/services/sink-api';
import { consumePendingAction } from '@src/services/storage';
import { useAppState, useToast } from '@src/state/store';
import type { SinkLink, TagSummary } from '@src/types/sink';
import { copyToClipboard } from '@src/util';
import {
  getActiveTab,
  openOptionsPage,
  openSidePanel,
  supportsSidePanel,
} from '@src/util/browser';
import { isHttpUrl } from '@src/util/url';
import { mergeUniqueLinks } from '@src/util/useLinks';
import { InstanceSwitcher } from '@src/components/InstanceSwitcher';
import { LinkComposer } from '@src/components/LinkComposer';
import { OriginPermissionBanner } from '@src/components/OriginPermissionBanner';
import { QRStudioModal } from '@src/components/QRStudioModal';
import { QRStudioPanel } from '@src/components/QRStudioPanel';
import { QuickConnectCard } from '@src/components/QuickConnectCard';
import { Toast } from '@src/components/Toast';
import {
  IconBrandMark,
  IconLanguage,
  IconMoon,
  IconSettings,
  IconSidePanel,
  IconSpinner,
  IconSun,
} from '@src/components/Icons';
import { BatchTabsPanel } from './BatchTabsPanel';
import { CompactAnalyticsPanel } from './CompactAnalyticsPanel';
import { CompactLinksList } from './CompactLinksList';

interface CompactWorkspaceProps {
  mode: 'popup' | 'sidepanel';
}

type ViewTab = 'shorten' | 'qr' | 'links' | 'stats' | 'batch';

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

  const client = useMemo(
    () => (activeInstance ? new SinkApiClient(activeInstance) : null),
    [activeInstance]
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
        setTab('qr');
        return;
      }

      if (pending?.url && isHttpUrl(pending.url)) {
        setInitialUrl(pending.url);
        setInitialTitle(pending.title || '');
        setTab('shorten');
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

  const handleBatchCreated = async (created: SinkLink[]) => {
    if (!activeInstance) return;
    const merged = mergeUniqueLinks(activeLinks, created);
    await setLinksForInstance(activeInstance.id, merged);
  };

  const handleLinkDeleted = async (slug: string) => {
    if (!activeInstance) return;
    await setLinksForInstance(
      activeInstance.id,
      activeLinks.filter(l => l.slug !== slug)
    );
  };

  const shellClass =
    mode === 'popup'
      ? 'sink-popup-body flex flex-col bg-zinc-50 dark:bg-surface-dark'
      : 'sink-sidepanel-body flex min-h-screen w-full flex-col bg-zinc-50 dark:bg-surface-dark';

  const tabs: { id: ViewTab; label: string }[] = [
    { id: 'shorten', label: t('tabShorten') },
    { id: 'qr', label: t('tabQr') },
    { id: 'links', label: activeInstance ? `${t('tabLinks')} (${activeLinks.length})` : t('tabLinks') },
    { id: 'stats', label: t('tabStats') },
    { id: 'batch', label: t('tabBatch') },
  ];

  return (
    <div className={shellClass}>
      {/* Sticky Header */}
      <header className='sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-zinc-200/80 bg-white/90 px-3.5 py-2.5 backdrop-blur-md dark:border-zinc-800 dark:bg-surface-darkElevated/90'>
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
          <button
            type='button'
            onClick={() => openOptionsPage('links')}
            title={t('openDashboard')}
            className='sink-btn-ghost'
          >
            <IconSettings className='h-4 w-4' />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className='flex-1 overflow-y-auto p-3.5'>
        {!loaded ? (
          <div className='flex items-center justify-center py-16 text-zinc-400'>
            <IconSpinner className='h-5 w-5 animate-spin' />
          </div>
        ) : (
          <div className='space-y-3'>
            {activeInstance && (
              <OriginPermissionBanner
                instanceUrl={activeInstance.url}
                onGranted={refreshLinksAndTags}
              />
            )}

            {/* Always-available 5-tab Segmented Navigation */}
            <div className='flex gap-0.5 overflow-x-auto rounded-xl bg-zinc-200/70 p-1 dark:bg-zinc-800/80'>
              {tabs.map(item => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => {
                      if (item.id !== 'shorten') setEditingLink(null);
                      if (item.id === 'qr' && !decodeImageUrl) setQrMode('generate');
                      setTab(item.id);
                    }}
                    className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-medium transition-all ${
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

            {tab === 'qr' && (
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
                  setTab('shorten');
                }}
              />
            )}

            {tab === 'stats' && (
              <CompactAnalyticsPanel
                instance={activeInstance}
                links={activeLinks}
                onOpenQr={(text, label) => setQrState({ open: true, text, label })}
                onGoConnect={() => setTab('shorten')}
              />
            )}

            {tab === 'shorten' &&
              (activeInstance ? (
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
                />
              ) : (
                <QuickConnectCard compact onSuccess={() => setTab('shorten')} />
              ))}

            {tab === 'links' &&
              (activeInstance ? (
                <CompactLinksList
                  instance={activeInstance}
                  links={activeLinks}
                  availableTags={tags}
                  isRefreshing={refreshing}
                  onRefresh={refreshLinksAndTags}
                  onEdit={link => {
                    setEditingLink(link);
                    setTab('shorten');
                  }}
                  onDeleted={handleLinkDeleted}
                  onOpenQr={(text, label) => setQrState({ open: true, text, label })}
                />
              ) : (
                <QuickConnectCard compact onSuccess={() => setTab('links')} />
              ))}

            {tab === 'batch' &&
              (activeInstance ? (
                <BatchTabsPanel
                  instance={activeInstance}
                  onBatchCreated={handleBatchCreated}
                />
              ) : (
                <QuickConnectCard compact onSuccess={() => setTab('batch')} />
              ))}
          </div>
        )}
      </main>

      <QRStudioModal
        open={qrState.open}
        text={qrState.text}
        label={qrState.label}
        onClose={() => setQrState(prev => ({ ...prev, open: false }))}
      />
      <Toast />
    </div>
  );
};
