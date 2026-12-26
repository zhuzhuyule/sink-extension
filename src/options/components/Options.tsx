import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { MY_GITHUB, UPSTREAM_SINK_GITHUB } from '@src/constant';
import { useI18n } from '@src/i18n';
import { SinkApiClient } from '@src/services/sink-api';
import { useAppState } from '@src/state/store';
import type { SinkLink, TagSummary } from '@src/types/sink';
import { mergeUniqueLinks } from '@src/util/useLinks';
import { InstanceSwitcher } from '@src/components/InstanceSwitcher';
import { OriginPermissionBanner } from '@src/components/OriginPermissionBanner';
import { QRStudioModal } from '@src/components/QRStudioModal';
import { QRStudioPanel } from '@src/components/QRStudioPanel';
import { Toast } from '@src/components/Toast';
import {
  IconBrandMark,
  IconChart,
  IconExternal,
  IconLanguage,
  IconLink,
  IconMoon,
  IconQr,
  IconServer,
  IconSliders,
  IconSpinner,
  IconSun,
} from '@src/components/Icons';
import { AnalyticsStudio } from './AnalyticsStudio';
import { InstancesPanel } from './InstancesPanel';
import { LinksManager } from './LinksManager';
import { PreferencesPanel } from './PreferencesPanel';

type Section = 'links' | 'analytics' | 'qr' | 'instances' | 'preferences';

function readHashSection(): Section {
  if (typeof window === 'undefined') return 'links';
  const raw = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (
    raw === 'analytics' ||
    raw === 'qr' ||
    raw === 'instances' ||
    raw === 'preferences' ||
    raw === 'links'
  ) {
    return raw;
  }
  return 'links';
}

const Options = () => {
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

  const [section, setSection] = useState<Section>(readHashSection);
  const [analyticsSlug, setAnalyticsSlug] = useState('');
  const [tags, setTags] = useState<TagSummary[]>([]);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [hasMore, setHasMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [qrState, setQrState] = useState<{ open: boolean; text: string; label?: string }>({
    open: false,
    text: '',
  });

  const client = useMemo(
    () => (activeInstance ? new SinkApiClient(activeInstance) : null),
    [activeInstance]
  );

  const navigate = (next: Section) => {
    setSection(next);
    if (typeof window !== 'undefined') {
      window.location.hash = next;
    }
  };

  useEffect(() => {
    const onHash = () => setSection(readHashSection());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (
      loaded &&
      !activeInstance &&
      section !== 'instances' &&
      section !== 'preferences' &&
      section !== 'qr'
    ) {
      navigate('instances');
    }
  }, [loaded, activeInstance, section]);

  const fetchLinks = useCallback(
    async (nextCursor?: string, append = false) => {
      if (!activeInstance || !client) return;
      setRefreshing(true);
      try {
        const [listRes, tagsRes] = await Promise.allSettled([
          client.listLinks({
            limit: 100,
            cursor: nextCursor,
            status: 'all',
            sort: 'newest',
          }),
          append ? Promise.resolve(tags) : client.listTags(activeLinks),
        ]);

        if (listRes.status === 'fulfilled') {
          const merged = append
            ? mergeUniqueLinks(activeLinks, listRes.value.links)
            : listRes.value.links;
          await setLinksForInstance(activeInstance.id, merged);
          setCursor(listRes.value.cursor);
          setHasMore(!listRes.value.listComplete && Boolean(listRes.value.cursor));
        }
        if (tagsRes.status === 'fulfilled') {
          setTags(tagsRes.value);
        }
      } finally {
        setRefreshing(false);
      }
    },
    [activeInstance, client, activeLinks, tags, setLinksForInstance]
  );

  useEffect(() => {
    if (activeInstance && client) {
      fetchLinks();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInstance?.id]);

  const handleSaved = async (saved: SinkLink) => {
    if (!activeInstance) return;
    await setLinksForInstance(activeInstance.id, mergeUniqueLinks(activeLinks, [saved]));
  };

  const handleDeletedMany = async (slugs: string[]) => {
    if (!activeInstance) return;
    const drop = new Set(slugs);
    await setLinksForInstance(
      activeInstance.id,
      activeLinks.filter(l => !drop.has(l.slug))
    );
  };

  const navItems: {
    id: Section;
    label: string;
    icon: typeof IconLink;
    requiresInstance?: boolean;
  }[] = [
    { id: 'links', label: t('navLinks'), icon: IconLink, requiresInstance: true },
    { id: 'analytics', label: t('navAnalytics'), icon: IconChart, requiresInstance: true },
    { id: 'qr', label: t('navQr'), icon: IconQr },
    { id: 'instances', label: t('navInstances'), icon: IconServer },
    { id: 'preferences', label: t('navPreferences'), icon: IconSliders },
  ];

  return (
    <div className='flex min-h-screen bg-zinc-50 text-zinc-900 dark:bg-surface-dark dark:text-zinc-100'>
      {/* Sidebar */}
      <aside className='sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-zinc-200 bg-white px-3 py-4 dark:border-zinc-800 dark:bg-surface-darkElevated'>
        <div className='mb-4 flex items-center gap-2.5 px-2'>
          <IconBrandMark className='h-7 w-7 text-zinc-900 dark:text-zinc-100' />
          <div>
            <div className='text-sm font-bold leading-tight tracking-tight'>Sink</div>
            <div className='text-[10px] text-zinc-400'>Extension v2.1</div>
          </div>
        </div>

        {activeInstance && (
          <div className='mb-4 px-1'>
            <InstanceSwitcher
              instances={state.instances}
              activeInstance={activeInstance}
              onSelect={switchInstance}
              onAdd={() => navigate('instances')}
            />
          </div>
        )}

        <nav className='flex-1 space-y-1'>
          {navItems.map(item => {
            const Icon = item.icon;
            const active = section === item.id;
            const disabled = item.requiresInstance && !activeInstance;
            return (
              <button
                key={item.id}
                type='button'
                disabled={disabled}
                onClick={() => navigate(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-emerald-600 dark:text-white'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className='h-4 w-4' />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className='space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800'>
          {activeInstance && (
            <a
              href={`${activeInstance.url}/dashboard/links`}
              target='_blank'
              rel='noreferrer'
              className='flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
            >
              <span>Web Dashboard</span>
              <IconExternal className='h-3.5 w-3.5' />
            </a>
          )}
          <div className='flex items-center justify-between px-1'>
            <button
              type='button'
              onClick={() =>
                updatePreferences({ locale: locale === 'zh-CN' ? 'en' : 'zh-CN' })
              }
              className='sink-btn-ghost px-1.5 text-[11px] font-semibold'
            >
              <IconLanguage className='mr-1 h-3.5 w-3.5' />
              {locale === 'zh-CN' ? 'English' : '中文'}
            </button>
            <button
              type='button'
              onClick={() => {
                const isDark = document.documentElement.classList.contains('dark');
                updatePreferences({ theme: isDark ? 'light' : 'dark' });
              }}
              className='sink-btn-ghost'
              title={t('toggleTheme')}
            >
              <IconSun className='hidden h-4 w-4 dark:block' />
              <IconMoon className='block h-4 w-4 dark:hidden' />
            </button>
          </div>
          <div className='flex items-center justify-between px-2 text-[10px] text-zinc-400'>
            <a href={MY_GITHUB} target='_blank' rel='noreferrer' className='hover:underline'>
              sink-extension
            </a>
            <a href={UPSTREAM_SINK_GITHUB} target='_blank' rel='noreferrer' className='hover:underline'>
              Sink
            </a>
          </div>
        </div>
      </aside>

      {/* Main Stage */}
      <main className='flex-1 overflow-y-auto px-6 py-6 lg:px-8'>
        <div className='mx-auto max-w-6xl'>
          {!loaded ? (
            <div className='flex items-center justify-center py-24 text-zinc-400'>
              <IconSpinner className='h-6 w-6 animate-spin' />
            </div>
          ) : (
            <>
              {activeInstance && section !== 'instances' && (
                <OriginPermissionBanner
                  instanceUrl={activeInstance.url}
                  onGranted={() => fetchLinks()}
                />
              )}

              {section === 'links' && activeInstance && (
                <LinksManager
                  instance={activeInstance}
                  links={activeLinks}
                  availableTags={tags}
                  isRefreshing={refreshing}
                  hasMore={hasMore}
                  onRefresh={() => fetchLinks()}
                  onLoadMore={() => fetchLinks(cursor, true)}
                  onSaved={handleSaved}
                  onDeletedMany={handleDeletedMany}
                  onOpenQr={(text, label) => setQrState({ open: true, text, label })}
                  onInspectAnalytics={slug => {
                    setAnalyticsSlug(slug);
                    navigate('analytics');
                  }}
                />
              )}

              {section === 'analytics' && activeInstance && (
                <AnalyticsStudio
                  instance={activeInstance}
                  links={activeLinks}
                  initialSlug={analyticsSlug}
                />
              )}

              {section === 'qr' && (
                <div className='space-y-4'>
                  <div>
                    <h1 className='text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
                      {t('navQr')}
                    </h1>
                  </div>
                  <div className='max-w-3xl'>
                    <QRStudioPanel
                      instance={activeInstance}
                      links={activeLinks}
                      showBatchTab
                      onShortLinkCreated={handleSaved}
                    />
                  </div>
                </div>
              )}

              {section === 'instances' && <InstancesPanel />}

              {section === 'preferences' && <PreferencesPanel />}
            </>
          )}
        </div>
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

export default Options;
