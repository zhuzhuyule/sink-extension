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
import { QuickConnectCard } from '@src/components/QuickConnectCard';
import { SponsorModal } from '@src/components/SponsorModal';
import { SupportDeveloperCard } from '@src/components/SupportDeveloperCard';
import { Toast } from '@src/components/Toast';
import {
  IconArrowLeft,
  IconBrandMark,
  IconChart,
  IconExternal,
  IconHeart,
  IconLanguage,
  IconLink,
  IconMoon,
  IconQr,
  IconSliders,
  IconSpinner,
  IconSun,
} from '@src/components/Icons';
import { AnalyticsStudio } from './AnalyticsStudio';
import { InstancesModal } from './InstancesPanel';
import { LinksManager } from './LinksManager';
import { PreferencesPanel } from './PreferencesPanel';

type Section = 'links' | 'analytics' | 'qr' | 'preferences' | 'instances';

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
  const [visitedSections, setVisitedSections] = useState<
    Record<'links' | 'analytics' | 'qr' | 'preferences', boolean>
  >(() => {
    const initial = readHashSection();
    const resolved = initial === 'instances' ? 'links' : initial;
    return {
      links: resolved === 'links',
      analytics: resolved === 'analytics',
      qr: resolved === 'qr',
      preferences: resolved === 'preferences',
    };
  });
  const [instancesModal, setInstancesModal] = useState<{
    open: boolean;
    mode: 'list' | 'add';
  }>({ open: false, mode: 'list' });
  const [analyticsSlug, setAnalyticsSlug] = useState('');
  const [tags, setTags] = useState<TagSummary[]>([]);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [hasMore, setHasMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [qrState, setQrState] = useState<{ open: boolean; text: string; label?: string }>({
    open: false,
    text: '',
  });
  const [qrStudioUrl, setQrStudioUrl] = useState('');
  const [sponsorOpen, setSponsorOpen] = useState(false);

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

  const navigate = useCallback((next: Section) => {
    setSection(next);
    if (next !== 'instances') {
      setVisitedSections(prev => (prev[next] ? prev : { ...prev, [next]: true }));
    }
    if (typeof window !== 'undefined') {
      window.location.hash = next;
    }
  }, []);

  const openInstancesModal = useCallback((mode: 'list' | 'add' = 'list') => {
    setInstancesModal({ open: true, mode });
  }, []);

  const closeInstancesModal = useCallback(() => {
    setInstancesModal(prev => ({ ...prev, open: false }));
    if (section === 'instances' && activeInstance) {
      navigate('links');
    }
  }, [section, activeInstance, navigate]);

  useEffect(() => {
    const onHash = () => {
      const next = readHashSection();
      setSection(next);
      if (next !== 'instances') {
        setVisitedSections(prev => (prev[next] ? prev : { ...prev, [next]: true }));
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Support #instances deep-link (e.g. opened from Popup switcher) as centered modal when connected
  useEffect(() => {
    if (!loaded) return;
    if (activeInstance && section === 'instances') {
      setInstancesModal({ open: true, mode: 'list' });
    } else if (!activeInstance && instancesModal.open) {
      setInstancesModal(prev => ({ ...prev, open: false }));
    }
  }, [loaded, activeInstance, section, instancesModal.open]);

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
    const resolved = section === 'instances' ? 'links' : section;
    setVisitedSections({
      links: resolved === 'links',
      analytics: resolved === 'analytics',
      qr: resolved === 'qr',
      preferences: resolved === 'preferences',
    });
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

  const toggleLocale = () =>
    updatePreferences({ locale: locale === 'zh-CN' ? 'en' : 'zh-CN' });

  const toggleTheme = () => {
    const isDark = document.documentElement.classList.contains('dark');
    updatePreferences({ theme: isDark ? 'light' : 'dark' });
  };

  // Loading splash
  if (!loaded) {
    return (
      <div className='flex min-h-screen items-center justify-center bg-[#F8FAFC] text-zinc-400 dark:bg-surface-dark'>
        <IconSpinner className='h-6 w-6 animate-spin' />
      </div>
    );
  }

  // Mode 1: Unconnected — Clean Full-Screen Centered Onboarding Stage (no disabled sidebar)
  if (!activeInstance) {
    const isSubTool = section === 'qr' || section === 'preferences';
    return (
      <div className='flex min-h-screen flex-col bg-[#F8FAFC] text-zinc-900 dark:bg-surface-dark dark:text-zinc-100'>
        <header className='sticky top-0 z-20 flex h-14 items-center justify-between border-b border-zinc-200/70 bg-white/85 px-6 backdrop-blur-md dark:border-zinc-800 dark:bg-surface-darkElevated/85'>
          <div className='flex items-center gap-2.5'>
            <IconBrandMark className='h-6 w-6 text-zinc-900 dark:text-zinc-100' />
            <span className='text-sm font-bold tracking-tight'>Sink</span>
            <span className='rounded-full border border-zinc-200/90 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium tabular-nums text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'>
              v2.1
            </span>
          </div>

          <div className='flex items-center gap-1.5'>
            {isSubTool && (
              <button
                type='button'
                onClick={() => navigate('links')}
                className='sink-btn-primary mr-1 px-2.5 py-1.5 text-xs'
              >
                <IconArrowLeft className='h-3.5 w-3.5' />
                {t('backToConnect')}
              </button>
            )}
            <button
              type='button'
              onClick={() => navigate(section === 'qr' ? 'links' : 'qr')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                section === 'qr'
                  ? 'bg-zinc-900 text-white dark:bg-emerald-600'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
              }`}
            >
              <IconQr className='h-3.5 w-3.5' />
              {t('offlineQrStudio')}
            </button>
            <button
              type='button'
              onClick={() => navigate(section === 'preferences' ? 'links' : 'preferences')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                section === 'preferences'
                  ? 'bg-zinc-900 text-white dark:bg-emerald-600'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
              }`}
            >
              <IconSliders className='h-3.5 w-3.5' />
              {t('navPreferences')}
            </button>
            <div className='mx-1 h-4 w-px bg-zinc-200 dark:bg-zinc-800' />
            <button
              type='button'
              onClick={toggleLocale}
              className='sink-btn-ghost px-2 text-xs font-medium'
            >
              <IconLanguage className='mr-1 h-3.5 w-3.5' />
              {locale === 'zh-CN' ? 'English' : '中文'}
            </button>
            <button
              type='button'
              onClick={() => setSponsorOpen(true)}
              className='sink-btn-ghost text-zinc-400 hover:bg-rose-50 hover:text-rose-500 dark:text-zinc-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400'
              title={t('sponsorCardTitle')}
              aria-label={t('sponsorCardTitle')}
            >
              <IconHeart className='h-4 w-4' />
            </button>
            <button
              type='button'
              onClick={toggleTheme}
              className='sink-btn-ghost'
              title={t('toggleTheme')}
            >
              <IconSun className='hidden h-4 w-4 dark:block' />
              <IconMoon className='block h-4 w-4 dark:hidden' />
            </button>
          </div>
        </header>

        {isSubTool ? (
          <main className='flex-1 overflow-y-scroll px-6 py-8'>
            <div className={section === 'qr' ? 'mx-auto w-full max-w-[820px]' : 'mx-auto w-full max-w-3xl'}>
              {section === 'qr' && (
                <div className='space-y-4'>
                  <h1 className='text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
                    {t('navQr')}
                  </h1>
                  <QRStudioPanel instance={null} links={[]} showBatchTab />
                </div>
              )}
              {section === 'preferences' && (
                <PreferencesPanel onOpenSponsor={() => setSponsorOpen(true)} />
              )}
            </div>
          </main>
        ) : (
          <main className='flex flex-1 flex-col items-center justify-center px-4 py-10'>
            <div className='w-full max-w-[440px]'>
              <QuickConnectCard onSuccess={() => navigate('links')} />
              <div className='mt-5 flex items-center justify-center gap-3 text-[11px] text-zinc-400'>
                <a
                  href={MY_GITHUB}
                  target='_blank'
                  rel='noreferrer'
                  className='transition-colors hover:text-zinc-600 dark:hover:text-zinc-300'
                >
                  sink-extension
                </a>
                <span>·</span>
                <a
                  href={UPSTREAM_SINK_GITHUB}
                  target='_blank'
                  rel='noreferrer'
                  className='transition-colors hover:text-zinc-600 dark:hover:text-zinc-300'
                >
                  Sink
                </a>
              </div>
            </div>
          </main>
        )}

        <SponsorModal open={sponsorOpen} onClose={() => setSponsorOpen(false)} />
        <Toast />
      </div>
    );
  }

  // Mode 2: Connected — Pure Business Navigation + Top-Left Workspace Identity Card
  const primaryNavItems: {
    id: 'links' | 'analytics' | 'qr';
    label: string;
    icon: typeof IconLink;
  }[] = [
    { id: 'links', label: t('navLinks'), icon: IconLink },
    { id: 'analytics', label: t('navAnalytics'), icon: IconChart },
    { id: 'qr', label: t('navQr'), icon: IconQr },
  ];

  const activeContentSection = section === 'instances' ? 'links' : section;

  return (
    <div className='flex h-screen overflow-hidden bg-[#F8FAFC] text-zinc-900 dark:bg-surface-dark dark:text-zinc-100'>
      {/* Sidebar */}
      <aside className='sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-zinc-200/90 bg-white px-3 py-4 dark:border-zinc-800 dark:bg-surface-darkElevated'>
        <div className='mb-3.5 flex items-center justify-between px-2'>
          <div className='flex items-center gap-2'>
            <IconBrandMark className='h-6 w-6 text-zinc-900 dark:text-zinc-100' />
            <span className='text-sm font-bold tracking-tight'>Sink</span>
          </div>
          <span className='rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'>
            v2.1
          </span>
        </div>

        {/* Workspace Identity Card (carries Instance Switcher & Management) */}
        <div className='mb-4'>
          <InstanceSwitcher
            variant='sidebar'
            instances={state.instances}
            activeInstance={activeInstance}
            onSelect={switchInstance}
            onAdd={() => openInstancesModal('add')}
            onManage={() => openInstancesModal('list')}
          />
        </div>

        {/* Primary Business Navigation */}
        <nav className='flex-1 space-y-1'>
          {primaryNavItems.map(item => {
            const Icon = item.icon;
            const active = activeContentSection === item.id;
            return (
              <button
                key={item.id}
                type='button'
                onClick={() => navigate(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium ${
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

        {/* Bottom Utility Stack */}
        <div className='space-y-1.5 border-t border-zinc-100 pt-3 dark:border-zinc-800'>
          <button
            type='button'
            onClick={() => navigate('preferences')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium ${
              activeContentSection === 'preferences'
                ? 'bg-zinc-900 text-white dark:bg-emerald-600 dark:text-white'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
            }`}
          >
            <IconSliders className='h-4 w-4' />
            <span>{t('navPreferences')}</span>
          </button>

          <a
            href={`${activeInstance.url}/dashboard/links`}
            target='_blank'
            rel='noreferrer'
            className='flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
          >
            <span>{t('openDashboard')}</span>
            <IconExternal className='h-3.5 w-3.5' />
          </a>

          <div className='pt-1'>
            <SupportDeveloperCard
              variant='sidebar'
              onOpenSponsor={() => setSponsorOpen(true)}
            />
          </div>

          <div className='flex items-center justify-between px-1 pt-1'>
            <button
              type='button'
              onClick={toggleLocale}
              className='sink-btn-ghost px-1.5 text-[11px] font-semibold'
            >
              <IconLanguage className='mr-1 h-3.5 w-3.5' />
              {locale === 'zh-CN' ? 'English' : '中文'}
            </button>
            <button
              type='button'
              onClick={toggleTheme}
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
            <a
              href={UPSTREAM_SINK_GITHUB}
              target='_blank'
              rel='noreferrer'
              className='hover:underline'
            >
              Sink
            </a>
          </div>
        </div>
      </aside>

      {/* Main Stage (Lazy Keep-Alive Sections, Centered Canvas, Always-On 0px Scroll Layer) */}
      <main className='h-screen flex-1 overflow-y-scroll px-6 py-6 lg:px-8'>
        <div
          className={`mx-auto w-full ${
            activeContentSection === 'qr'
              ? 'max-w-[820px]'
              : activeContentSection === 'preferences'
                ? 'max-w-3xl'
                : 'max-w-6xl'
          }`}
        >
          <OriginPermissionBanner
            instanceUrl={activeInstance.url}
            onGranted={() => fetchLinks()}
          />
        </div>

        {(activeContentSection === 'links' || visitedSections.links) && (
          <div
            hidden={activeContentSection !== 'links'}
            className='mx-auto w-full max-w-6xl'
          >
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
          </div>
        )}

        {(activeContentSection === 'analytics' || visitedSections.analytics) && (
          <div
            hidden={activeContentSection !== 'analytics'}
            className='mx-auto w-full max-w-6xl'
          >
            <AnalyticsStudio
              instance={activeInstance}
              links={activeLinks}
              initialSlug={analyticsSlug}
            />
          </div>
        )}

        {(activeContentSection === 'qr' || visitedSections.qr) && (
          <div
            hidden={activeContentSection !== 'qr'}
            className='mx-auto w-full max-w-[820px] space-y-4 py-2 lg:py-4'
          >
            <div>
              <h1 className='text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
                {t('navQr')}
              </h1>
            </div>
            <QRStudioPanel
              initialUrl={qrStudioUrl}
              instance={activeInstance}
              links={activeLinks}
              showBatchTab
              onShortLinkCreated={handleSaved}
            />
          </div>
        )}

        {(activeContentSection === 'preferences' || visitedSections.preferences) && (
          <div
            hidden={activeContentSection !== 'preferences'}
            className='mx-auto w-full max-w-3xl'
          >
            <PreferencesPanel onOpenSponsor={() => setSponsorOpen(true)} />
          </div>
        )}
      </main>

      <InstancesModal
        open={instancesModal.open}
        initialMode={instancesModal.mode}
        onClose={closeInstancesModal}
      />

      <QRStudioModal
        open={qrState.open}
        text={qrState.text}
        label={qrState.label}
        onClose={() => setQrState(prev => ({ ...prev, open: false }))}
        onCustomize={url => {
          setQrStudioUrl(url);
          navigate('qr');
        }}
      />
      <SponsorModal open={sponsorOpen} onClose={() => setSponsorOpen(false)} />
      <Toast />
    </div>
  );
};

export default Options;
