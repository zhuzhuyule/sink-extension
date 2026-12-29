import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import {
  computeRangeTimestamps,
  SinkApiClient,
} from '@src/services/sink-api';
import { useAppState, useToast } from '@src/state/store';
import type {
  LinkCounters,
  LinkSortOrder,
  LinkStatusFilter,
  PopupLinksViewMode,
  SinkInstance,
  SinkLink,
  StatsRangePreset,
  TagSummary,
  ViewDataPoint,
} from '@src/types/sink';
import { copyToClipboard } from '@src/util';
import { openOptionsPage } from '@src/util/browser';
import {
  buildShortUrl,
  formatRelativeTime,
  formatShortLinkCopy,
  isLinkExpired,
} from '@src/util/url';
import { AnimatedCollapse } from '@src/components/AnimatedCollapse';
import { SparklineChart } from '@src/components/Charts';
import { Favicon } from '@src/components/Favicon';
import {
  IconChart,
  IconCheck,
  IconClock,
  IconCopy,
  IconEdit,
  IconExternal,
  IconGrid,
  IconLock,
  IconMarkdown,
  IconPin,
  IconQr,
  IconRefresh,
  IconSearch,
  IconShield,
  IconSpinner,
  IconTable,
  IconTag,
  IconTrash,
  IconX,
} from '@src/components/Icons';

interface CompactLinksListProps {
  instance: SinkInstance;
  links: SinkLink[];
  availableTags: TagSummary[];
  isRefreshing: boolean;
  inPopup?: boolean;
  onRefresh: () => void;
  onEdit: (link: SinkLink) => void;
  onDeleted: (slug: string) => void;
  onOpenQr: (text: string, label?: string) => void;
}

export const CompactLinksList = ({
  instance,
  links,
  availableTags,
  isRefreshing,
  inPopup = false,
  onRefresh,
  onEdit,
  onDeleted,
  onOpenQr,
}: CompactLinksListProps) => {
  const { t, locale } = useI18n();
  const { state, updatePreferences } = useAppState();
  const { showToast } = useToast();
  const client = useMemo(
    () => new SinkApiClient(instance),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      instance.url,
      instance.token,
      instance.cfAccessClientId,
      instance.cfAccessClientSecret,
    ]
  );

  const viewMode: PopupLinksViewMode =
    state.preferences.popupLinksViewMode || 'table';
  const sort: LinkSortOrder = state.preferences.popupLinksSort || 'newest';
  const pinnedList = state.preferences.pinnedSlugsByInstance?.[instance.id] || [];
  const pinnedSet = useMemo(() => new Set(pinnedList), [pinnedList]);

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<LinkStatusFilter>('all');
  const [tagFilter, setTagFilter] = useState('');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [detailSlug, setDetailSlug] = useState<string | null>(null);
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [statsRange, setStatsRange] = useState<StatsRangePreset>('last7d');
  const [statsMap, setStatsMap] = useState<
    Record<string, { counters: LinkCounters | null; views: ViewDataPoint[]; loading: boolean }>
  >({});

  // Keep last opened link content visible while collapse animation plays
  const lastDetailLinkRef = useRef<SinkLink | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return links
      .filter(link => {
        if (status === 'active' && isLinkExpired(link.expiration)) return false;
        if (status === 'expired' && !isLinkExpired(link.expiration)) return false;
        if (tagFilter && !(link.tags || []).includes(tagFilter)) return false;
        if (!q) return true;
        return (
          link.slug.toLowerCase().includes(q) ||
          link.url.toLowerCase().includes(q) ||
          (link.title || '').toLowerCase().includes(q) ||
          (link.comment || '').toLowerCase().includes(q) ||
          (link.tags || []).some(tg => tg.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const ap = pinnedSet.has(a.slug) ? 1 : 0;
        const bp = pinnedSet.has(b.slug) ? 1 : 0;
        if (ap !== bp) return bp - ap;
        switch (sort) {
          case 'oldest':
            return (a.createdAt || 0) - (b.createdAt || 0);
          case 'az':
            return a.slug.localeCompare(b.slug);
          case 'za':
            return b.slug.localeCompare(a.slug);
          case 'slugLength':
            return a.slug.length - b.slug.length || a.slug.localeCompare(b.slug);
          case 'newest':
          default:
            return (b.createdAt || 0) - (a.createdAt || 0);
        }
      });
  }, [links, query, status, tagFilter, sort, pinnedSet]);

  const activeDetailLink = useMemo(
    () => (detailSlug ? links.find(l => l.slug === detailSlug) || null : null),
    [detailSlug, links]
  );
  if (activeDetailLink) {
    lastDetailLinkRef.current = activeDetailLink;
  }
  const renderedDetailLink = activeDetailLink || lastDetailLinkRef.current;

  const activeStatsSlug = detailSlug || expandedSlug;

  useEffect(() => {
    if (!activeStatsSlug) return;
    const link = links.find(l => l.slug === activeStatsSlug);
    if (!link) return;
    const cacheKey = `${activeStatsSlug}:${statsRange}`;
    if (statsMap[cacheKey] && !statsMap[cacheKey].loading) return;

    let cancelled = false;
    setStatsMap(prev => ({
      ...prev,
      [cacheKey]: {
        counters: prev[cacheKey]?.counters ?? null,
        views: prev[cacheKey]?.views ?? [],
        loading: true,
      },
    }));

    const { startAt, endAt, unit } = computeRangeTimestamps(statsRange);
    Promise.allSettled([
      client.getCounters({ ids: [link.id], slug: link.slug, startAt, endAt }),
      client.getViews({ unit, startAt, endAt, id: link.id, slug: link.slug }),
    ]).then(([cRes, vRes]) => {
      if (cancelled) return;
      setStatsMap(prev => ({
        ...prev,
        [cacheKey]: {
          counters: cRes.status === 'fulfilled' && cRes.value[0] ? cRes.value[0] : null,
          views: vRes.status === 'fulfilled' ? vRes.value : [],
          loading: false,
        },
      }));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStatsSlug, statsRange, links, client]);

  const handleViewModeChange = (next: PopupLinksViewMode) => {
    if (next === viewMode) return;
    void updatePreferences({ popupLinksViewMode: next });
  };

  const handleSortChange = (next: LinkSortOrder) => {
    void updatePreferences({ popupLinksSort: next });
  };

  const handleTogglePin = (slug: string) => {
    const current = state.preferences.pinnedSlugsByInstance?.[instance.id] || [];
    const exists = current.includes(slug);
    const nextSlugs = exists
      ? current.filter(s => s !== slug)
      : [slug, ...current];
    void updatePreferences({
      pinnedSlugsByInstance: {
        ...(state.preferences.pinnedSlugsByInstance || {}),
        [instance.id]: nextSlugs,
      },
    });
  };

  const handleCopy = (link: SinkLink, fmt?: 'url' | 'markdown') => {
    const shortUrl = buildShortUrl(instance.url, link.slug, link.domain);
    const out = formatShortLinkCopy(
      shortUrl,
      fmt ?? state.preferences.defaultCopyFormat,
      link.title
    );
    copyToClipboard(out, ok => {
      if (!ok) return;
      setCopiedSlug(link.slug);
      showToast(`${t('copied')}: /${link.slug}`, 'success');
      setTimeout(() => setCopiedSlug(prev => (prev === link.slug ? null : prev)), 1500);
    });
  };

  const handleContextCopy = (e: MouseEvent, link: SinkLink) => {
    e.preventDefault();
    handleCopy(link, 'url');
  };

  const handleDelete = async (link: SinkLink) => {
    if (!window.confirm(t('confirmDeleteLink', { slug: link.slug }))) return;
    setDeletingSlug(link.slug);
    try {
      await client.deleteLink(link.slug);
      showToast(t('deletedToast'), 'success');
      if (detailSlug === link.slug) setDetailSlug(null);
      if (expandedSlug === link.slug) setExpandedSlug(null);
      onDeleted(link.slug);
    } catch {
      showToast(t('errUnknown'), 'error');
    } finally {
      setDeletingSlug(null);
    }
  };

  const detailStatsEntry = renderedDetailLink
    ? statsMap[`${renderedDetailLink.slug}:${statsRange}`]
    : undefined;

  return (
    <div className='flex flex-col gap-2'>
      {/* Row 1: Search + 3-Mode Switcher (Table / Tags / Cards) + Refresh */}
      <div className='flex items-center gap-1.5'>
        <div className='relative flex-1'>
          <IconSearch className='pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400' />
          <input
            type='text'
            value={query}
            onInput={e => setQuery((e.target as HTMLInputElement).value)}
            placeholder={t('searchPlaceholder')}
            className='sink-input py-1.5 pl-8 pr-7 text-xs'
          />
          {query && (
            <button
              type='button'
              onClick={() => setQuery('')}
              aria-label={t('clear')}
              className='absolute right-1.5 top-1.5 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
            >
              <IconX className='h-3 w-3' />
            </button>
          )}
        </div>

        <div
          role='group'
          aria-label='Popup Links View Mode'
          className='inline-flex shrink-0 rounded-lg border border-zinc-200 bg-zinc-100/90 p-0.5 dark:border-zinc-700 dark:bg-zinc-800/80'
        >
          {(
            [
              { id: 'table', label: t('viewTable'), icon: IconTable },
              { id: 'chip', label: t('viewChip'), icon: IconTag },
              { id: 'card', label: t('viewCard'), icon: IconGrid },
            ] as const
          ).map(item => {
            const Icon = item.icon;
            const active = viewMode === item.id;
            return (
              <button
                key={item.id}
                type='button'
                onClick={() => handleViewModeChange(item.id)}
                aria-pressed={active}
                title={item.label}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                  active
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className='h-3 w-3' />
                <span className='hidden min-[460px]:inline'>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type='button'
          onClick={onRefresh}
          disabled={isRefreshing}
          title={t('refresh')}
          className='sink-btn-secondary h-[32px] w-[32px] shrink-0 p-0'
        >
          <IconRefresh className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Row 2: Quick Filters + Count + Workspace Jump */}
      <div className='flex flex-wrap items-center gap-1.5'>
        <select
          value={status}
          onChange={e => setStatus((e.target as HTMLSelectElement).value as LinkStatusFilter)}
          className='sink-input w-auto py-1 text-[11px]'
        >
          <option value='all'>{t('statusAll')}</option>
          <option value='active'>{t('statusActive')}</option>
          <option value='expired'>{t('statusExpired')}</option>
        </select>

        {availableTags.length > 0 && (
          <select
            value={tagFilter}
            onChange={e => setTagFilter((e.target as HTMLSelectElement).value)}
            className='sink-input max-w-[115px] py-1 text-[11px]'
          >
            <option value=''>{t('filterByTag')}</option>
            {availableTags.map(tg => (
              <option key={tg.name} value={tg.name}>
                #{tg.name} ({tg.count})
              </option>
            ))}
          </select>
        )}

        <select
          value={sort}
          onChange={e => handleSortChange((e.target as HTMLSelectElement).value as LinkSortOrder)}
          className='sink-input w-auto py-1 text-[11px]'
        >
          <option value='newest'>{t('sortNewest')}</option>
          <option value='oldest'>{t('sortOldest')}</option>
          <option value='az'>{t('sortAZ')}</option>
          <option value='za'>{t('sortZA')}</option>
          <option value='slugLength'>{t('sortLength')}</option>
        </select>

        <div className='ml-auto flex items-center gap-2 text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400'>
          <span>
            {filtered.length} / {links.length}
          </span>
          {inPopup && (
            <button
              type='button'
              onClick={() => openOptionsPage('links')}
              className='font-medium text-emerald-700 hover:text-emerald-600 dark:text-emerald-400 dark:hover:text-emerald-300'
            >
              {t('manageInWorkspace')}
            </button>
          )}
        </div>
      </div>

      {/* Smooth Expandable Link Detail Card (opened on click in Table / Tag-Chip mode) */}
      <AnimatedCollapse open={Boolean(activeDetailLink && viewMode !== 'card')}>
        {renderedDetailLink && (() => {
          const dLink = renderedDetailLink;
          const dShortUrl = buildShortUrl(instance.url, dLink.slug, dLink.domain);
          const dExpired = isLinkExpired(dLink.expiration);
          const dPinned = pinnedSet.has(dLink.slug);

          return (
            <div className='sink-card space-y-2.5 border-emerald-200/90 bg-white p-3 shadow-sm dark:border-emerald-800/60 dark:bg-surface-darkElevated'>
              {/* Detail Header */}
              <div className='flex items-start justify-between gap-2'>
                <div className='flex min-w-0 items-center gap-2'>
                  <Favicon url={dLink.url} size='md' />
                  <div className='min-w-0'>
                    <div className='flex items-center gap-1.5'>
                      <button
                        type='button'
                        onClick={() => handleCopy(dLink, 'url')}
                        title={t('copyUrl')}
                        className='truncate font-mono text-xs font-semibold text-zinc-900 hover:text-emerald-600 dark:text-zinc-100 dark:hover:text-emerald-400'
                      >
                        {dLink.domain ? `${dLink.domain}/${dLink.slug}` : `/${dLink.slug}`}
                      </button>
                      {copiedSlug === dLink.slug && (
                        <IconCheck className='h-3.5 w-3.5 shrink-0 text-emerald-600' />
                      )}
                      <span className='text-[10px] text-zinc-400 tabular-nums'>
                        {formatRelativeTime(dLink.createdAt, locale)}
                      </span>
                    </div>
                    <p className='text-[10px] font-medium text-zinc-400'>
                      {t('linkDetails')}
                    </p>
                  </div>
                </div>

                <div className='flex shrink-0 items-center gap-1'>
                  <button
                    type='button'
                    onClick={() => handleTogglePin(dLink.slug)}
                    title={dPinned ? t('unpinLink') : t('pinLink')}
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors ${
                      dPinned
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/70'
                        : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <IconPin className='h-3 w-3' />
                    <span>{dPinned ? t('unpinLink') : t('pinLink')}</span>
                  </button>
                  <button
                    type='button'
                    onClick={() => setDetailSlug(null)}
                    aria-label={t('close')}
                    className='sink-btn-ghost p-1'
                  >
                    <IconX className='h-3.5 w-3.5' />
                  </button>
                </div>
              </div>

              {/* Destination URL & Note */}
              <div className='rounded-lg bg-zinc-50 px-2.5 py-2 dark:bg-zinc-900/70'>
                <a
                  href={dLink.url}
                  target='_blank'
                  rel='noreferrer'
                  className='block break-all font-mono text-[11px] text-zinc-700 hover:text-emerald-700 dark:text-zinc-300 dark:hover:text-emerald-400'
                >
                  {dLink.url}
                </a>
                {dLink.comment && (
                  <p className='mt-1 text-[11px] text-zinc-500 dark:text-zinc-400'>
                    {dLink.comment}
                  </p>
                )}
              </div>

              {/* Status & Tags */}
              {(dExpired || dLink.password || dLink.cloaking || (dLink.tags && dLink.tags.length > 0)) && (
                <div className='flex flex-wrap items-center gap-1'>
                  {dExpired && (
                    <span className='inline-flex items-center gap-0.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300'>
                      <IconClock className='h-2.5 w-2.5' />
                      {t('expiredBadge')}
                    </span>
                  )}
                  {dLink.password && (
                    <span className='inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'>
                      <IconLock className='h-2.5 w-2.5' />
                      {t('protectedBadge')}
                    </span>
                  )}
                  {dLink.cloaking && (
                    <span className='inline-flex items-center gap-0.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'>
                      <IconShield className='h-2.5 w-2.5' />
                      {t('cloakedBadge')}
                    </span>
                  )}
                  {(dLink.tags || []).map(tg => (
                    <button
                      key={tg}
                      type='button'
                      onClick={() => setTagFilter(prev => (prev === tg ? '' : tg))}
                      className='rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                    >
                      #{tg}
                    </button>
                  ))}
                </div>
              )}

              {/* Live Visit Stats & Sparkline */}
              <div className='rounded-lg bg-zinc-50 p-2 dark:bg-zinc-900/70'>
                <div className='mb-1.5 flex items-center justify-between'>
                  <div className='flex items-center gap-3 text-[11px] tabular-nums'>
                    <span>
                      <span className='text-zinc-400'>{t('visits')} </span>
                      <b>{detailStatsEntry?.counters?.visits ?? '—'}</b>
                    </span>
                    <span>
                      <span className='text-zinc-400'>{t('visitors')} </span>
                      <b>{detailStatsEntry?.counters?.visitors ?? '—'}</b>
                    </span>
                    <span>
                      <span className='text-zinc-400'>{t('referrers')} </span>
                      <b>{detailStatsEntry?.counters?.referers ?? '—'}</b>
                    </span>
                  </div>
                  <div className='flex gap-0.5 rounded-md bg-zinc-200/70 p-0.5 text-[10px] dark:bg-zinc-800'>
                    {(['last24h', 'last7d', 'last30d'] as const).map(r => (
                      <button
                        key={r}
                        type='button'
                        onClick={() => setStatsRange(r)}
                        className={`rounded px-1.5 py-0.5 font-medium ${
                          statsRange === r
                            ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-100'
                            : 'text-zinc-500'
                        }`}
                      >
                        {r === 'last24h' ? '24h' : r === 'last7d' ? '7d' : '30d'}
                      </button>
                    ))}
                  </div>
                </div>
                {detailStatsEntry?.loading && !detailStatsEntry.views.length ? (
                  <div className='flex h-9 items-center justify-center'>
                    <IconSpinner className='h-3.5 w-3.5 animate-spin text-zinc-400' />
                  </div>
                ) : (
                  <SparklineChart data={detailStatsEntry?.views || []} height={36} />
                )}
              </div>

              {/* Detail Actions */}
              <div className='flex items-center justify-between gap-1 border-t border-zinc-100 pt-2 dark:border-zinc-800'>
                <div className='flex items-center gap-1'>
                  <button
                    type='button'
                    onClick={() => handleCopy(dLink, 'url')}
                    className='sink-btn-primary whitespace-nowrap px-2.5 py-1 text-[11px]'
                  >
                    <IconCopy className='h-3 w-3' />
                    <span>{t('copy')}</span>
                  </button>
                  <button
                    type='button'
                    onClick={() => handleCopy(dLink, 'markdown')}
                    title={t('copyMarkdown')}
                    className='sink-btn-secondary p-1.5'
                  >
                    <IconMarkdown className='h-3.5 w-3.5' />
                  </button>
                  <button
                    type='button'
                    onClick={() => onOpenQr(dShortUrl, dLink.slug)}
                    title={t('qrCode')}
                    className='sink-btn-secondary p-1.5'
                  >
                    <IconQr className='h-3.5 w-3.5' />
                  </button>
                  <a
                    href={dShortUrl}
                    target='_blank'
                    rel='noreferrer'
                    title={t('open')}
                    className='sink-btn-secondary p-1.5'
                  >
                    <IconExternal className='h-3.5 w-3.5' />
                  </a>
                </div>
                <div className='flex items-center gap-1'>
                  <button
                    type='button'
                    onClick={() => onEdit(dLink)}
                    className='sink-btn-secondary px-2 py-1 text-[11px]'
                  >
                    <IconEdit className='h-3 w-3' />
                    <span>{t('edit')}</span>
                  </button>
                  <button
                    type='button'
                    onClick={() => handleDelete(dLink)}
                    disabled={deletingSlug === dLink.slug}
                    title={t('delete')}
                    className='sink-btn-ghost p-1.5 hover:text-red-600 dark:hover:text-red-400'
                  >
                    {deletingSlug === dLink.slug ? (
                      <IconSpinner className='h-3.5 w-3.5 animate-spin' />
                    ) : (
                      <IconTrash className='h-3.5 w-3.5' />
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </AnimatedCollapse>

      {/* Main Content Area: Empty | Compact Table | Tag-Chip Stream | Cards */}
      {filtered.length === 0 ? (
        <div className='rounded-xl border border-dashed border-zinc-200 py-10 text-center dark:border-zinc-800'>
          <p className='text-xs font-medium text-zinc-600 dark:text-zinc-400'>
            {t('noLinksTitle')}
          </p>
          <p className='mt-1 text-[11px] text-zinc-400'>{t('noLinksDesc')}</p>
        </div>
      ) : viewMode === 'table' ? (
        <div className='sink-card overflow-hidden'>
          <table className='w-full table-fixed border-collapse text-left text-xs'>
            <thead className='border-b border-zinc-200/80 bg-zinc-50/90 text-[10.5px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400'>
              <tr>
                <th className='w-[36%] px-2.5 py-1.5'>{t('colShortLink')}</th>
                <th className='px-2 py-1.5'>{t('colDestination')}</th>
                <th className='w-[78px] px-2 py-1.5 text-right'>{t('actions')}</th>
              </tr>
            </thead>
            <tbody className='divide-y divide-zinc-100 dark:divide-zinc-800/80'>
              {filtered.map(link => {
                const shortUrl = buildShortUrl(instance.url, link.slug, link.domain);
                const pinned = pinnedSet.has(link.slug);
                const selected = detailSlug === link.slug;
                const expired = isLinkExpired(link.expiration);

                return (
                  <tr
                    key={link.slug}
                    onClick={() =>
                      setDetailSlug(prev => (prev === link.slug ? null : link.slug))
                    }
                    onContextMenu={e => handleContextCopy(e, link)}
                    title={`${shortUrl}\n${link.url}\n${t('chipModeHint')}`}
                    className={`cursor-pointer transition-colors ${
                      selected
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                    }`}
                  >
                    <td className='px-2.5 py-2 align-middle'>
                      <div className='flex min-w-0 items-center gap-1.5'>
                        <Favicon url={link.url} size='sm' />
                        <span className='truncate font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100'>
                          /{link.slug}
                        </span>
                        {pinned && (
                          <IconPin className='h-2.5 w-2.5 shrink-0 text-emerald-600 dark:text-emerald-400' />
                        )}
                        {expired && (
                          <span className='h-1.5 w-1.5 shrink-0 rounded-full bg-red-500' />
                        )}
                        {copiedSlug === link.slug && (
                          <IconCheck className='h-3 w-3 shrink-0 text-emerald-600' />
                        )}
                      </div>
                    </td>
                    <td className='px-2 py-2 align-middle'>
                      <div className='truncate text-[11px] text-zinc-500 dark:text-zinc-400'>
                        {link.url.replace(/^https?:\/\//i, '')}
                      </div>
                    </td>
                    <td
                      className='px-2 py-1.5 text-right align-middle'
                      onClick={e => e.stopPropagation()}
                    >
                      <div className='inline-flex items-center gap-0.5'>
                        <button
                          type='button'
                          onClick={() => handleCopy(link, 'url')}
                          title={t('copyUrl')}
                          className='sink-btn-ghost p-1'
                        >
                          {copiedSlug === link.slug ? (
                            <IconCheck className='h-3 w-3 text-emerald-600' />
                          ) : (
                            <IconCopy className='h-3 w-3' />
                          )}
                        </button>
                        <button
                          type='button'
                          onClick={() => onOpenQr(shortUrl, link.slug)}
                          title={t('qrCode')}
                          className='sink-btn-ghost p-1'
                        >
                          <IconQr className='h-3 w-3' />
                        </button>
                        <button
                          type='button'
                          onClick={() => handleTogglePin(link.slug)}
                          title={pinned ? t('unpinLink') : t('pinLink')}
                          className={`sink-btn-ghost p-1 ${
                            pinned ? 'text-emerald-600 dark:text-emerald-400' : ''
                          }`}
                        >
                          <IconPin className='h-3 w-3' />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : viewMode === 'chip' ? (
        <div className='space-y-2'>
          <p className='px-0.5 text-[10.5px] text-zinc-400'>
            {t('chipModeHint')}
          </p>
          <div className='flex flex-wrap gap-1.5'>
            {filtered.map(link => {
              const shortUrl = buildShortUrl(instance.url, link.slug, link.domain);
              const pinned = pinnedSet.has(link.slug);
              const selected = detailSlug === link.slug;
              const expired = isLinkExpired(link.expiration);
              const isCopied = copiedSlug === link.slug;

              return (
                <button
                  key={link.slug}
                  type='button'
                  onClick={() =>
                    setDetailSlug(prev => (prev === link.slug ? null : link.slug))
                  }
                  onContextMenu={e => handleContextCopy(e, link)}
                  title={`${shortUrl}\n${link.url}${link.comment ? `\n${link.comment}` : ''}\n${t('chipModeHint')}`}
                  className={`inline-flex max-w-[175px] items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-[background-color,border-color,transform] duration-150 active:scale-[0.97] ${
                    selected
                      ? 'border-zinc-900 bg-zinc-900 text-white shadow-sm dark:border-emerald-500 dark:bg-emerald-600'
                      : pinned
                        ? 'border-emerald-300/90 bg-emerald-50/75 text-emerald-950 hover:border-emerald-400 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100'
                        : 'border-zinc-200/90 bg-white text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-700/80 dark:bg-surface-darkElevated dark:text-zinc-200 dark:hover:border-zinc-600'
                  }`}
                >
                  <Favicon url={link.url} size='sm' className='!h-4 !w-4 !rounded' />
                  <span className='truncate font-mono text-[11.5px]'>/{link.slug}</span>
                  {isCopied ? (
                    <IconCheck
                      className={`h-3 w-3 shrink-0 ${
                        selected ? 'text-emerald-300' : 'text-emerald-600'
                      }`}
                    />
                  ) : pinned ? (
                    <IconPin
                      className={`h-2.5 w-2.5 shrink-0 ${
                        selected ? 'text-emerald-300' : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    />
                  ) : expired ? (
                    <span className='h-1.5 w-1.5 shrink-0 rounded-full bg-red-500' />
                  ) : link.password ? (
                    <IconLock className='h-2.5 w-2.5 shrink-0 opacity-70' />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className='space-y-2'>
          {filtered.map(link => {
            const shortUrl = buildShortUrl(instance.url, link.slug, link.domain);
            const expired = isLinkExpired(link.expiration);
            const pinned = pinnedSet.has(link.slug);
            const isExpanded = expandedSlug === link.slug;
            const statsEntry = statsMap[`${link.slug}:${statsRange}`];

            return (
              <div
                key={link.slug}
                onContextMenu={e => handleContextCopy(e, link)}
                className={`sink-card p-2.5 transition-colors ${
                  pinned
                    ? 'border-emerald-200/90 dark:border-emerald-800/70'
                    : 'hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <div className='flex items-start gap-2.5'>
                  <Favicon url={link.url} size='md' className='mt-0.5' />
                  <div className='min-w-0 flex-1'>
                    <div className='flex items-center gap-1.5'>
                      <button
                        type='button'
                        onClick={() => handleCopy(link, 'url')}
                        className='truncate font-mono text-xs font-semibold text-zinc-900 hover:text-emerald-600 dark:text-zinc-100 dark:hover:text-emerald-400'
                      >
                        /{link.slug}
                      </button>
                      {pinned && (
                        <IconPin className='h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400' />
                      )}
                      {expired && (
                        <span className='inline-flex items-center gap-0.5 rounded bg-red-100 px-1 py-0.2 text-[10px] font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300'>
                          <IconClock className='h-2.5 w-2.5' />
                          {t('expiredBadge')}
                        </span>
                      )}
                      {link.password && (
                        <span className='inline-flex items-center rounded bg-amber-100 px-1 py-0.2 text-[10px] text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'>
                          <IconLock className='h-2.5 w-2.5' />
                        </span>
                      )}
                      <span className='ml-auto shrink-0 text-[10px] text-zinc-400 tabular-nums'>
                        {formatRelativeTime(link.createdAt, locale)}
                      </span>
                    </div>
                    <p className='mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400'>
                      {link.url}
                    </p>
                    {(link.tags?.length || link.comment) && (
                      <div className='mt-1.5 flex flex-wrap items-center gap-1'>
                        {(link.tags || []).slice(0, 4).map(tg => (
                          <button
                            key={tg}
                            type='button'
                            onClick={() => setTagFilter(tg)}
                            className='rounded bg-zinc-100 px-1.5 py-0.2 text-[10px] font-medium text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                          >
                            #{tg}
                          </button>
                        ))}
                        {link.comment && (
                          <span className='truncate text-[10px] italic text-zinc-400'>
                            {link.comment}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Strip */}
                <div className='mt-2 flex items-center justify-between border-t border-zinc-100 pt-1.5 dark:border-zinc-800/80'>
                  <div className='flex items-center gap-0.5'>
                    <button
                      type='button'
                      onClick={() => handleCopy(link, 'url')}
                      title={t('copyUrl')}
                      className='sink-btn-ghost p-1 text-xs'
                    >
                      {copiedSlug === link.slug ? (
                        <IconCheck className='h-3.5 w-3.5 text-emerald-600' />
                      ) : (
                        <IconCopy className='h-3.5 w-3.5' />
                      )}
                    </button>
                    <button
                      type='button'
                      onClick={() => handleCopy(link, 'markdown')}
                      title={t('copyMarkdown')}
                      className='sink-btn-ghost p-1'
                    >
                      <IconMarkdown className='h-3.5 w-3.5' />
                    </button>
                    <button
                      type='button'
                      onClick={() => onOpenQr(shortUrl, link.slug)}
                      title={t('qrCode')}
                      className='sink-btn-ghost p-1'
                    >
                      <IconQr className='h-3.5 w-3.5' />
                    </button>
                    <a
                      href={shortUrl}
                      target='_blank'
                      rel='noreferrer'
                      title={t('open')}
                      className='sink-btn-ghost p-1'
                    >
                      <IconExternal className='h-3.5 w-3.5' />
                    </a>
                    <button
                      type='button'
                      onClick={() => handleTogglePin(link.slug)}
                      title={pinned ? t('unpinLink') : t('pinLink')}
                      className={`sink-btn-ghost p-1 ${
                        pinned ? 'text-emerald-600 dark:text-emerald-400' : ''
                      }`}
                    >
                      <IconPin className='h-3.5 w-3.5' />
                    </button>
                  </div>

                  <div className='flex items-center gap-0.5'>
                    <button
                      type='button'
                      onClick={() =>
                        setExpandedSlug(prev => (prev === link.slug ? null : link.slug))
                      }
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors ${
                        isExpanded
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <IconChart className='h-3 w-3' />
                      {t('analyticsToggle')}
                    </button>
                    <button
                      type='button'
                      onClick={() => onEdit(link)}
                      title={t('edit')}
                      className='sink-btn-ghost p-1'
                    >
                      <IconEdit className='h-3.5 w-3.5' />
                    </button>
                    <button
                      type='button'
                      onClick={() => handleDelete(link)}
                      disabled={deletingSlug === link.slug}
                      title={t('delete')}
                      className='sink-btn-ghost p-1 hover:text-red-600 dark:hover:text-red-400'
                    >
                      {deletingSlug === link.slug ? (
                        <IconSpinner className='h-3.5 w-3.5 animate-spin' />
                      ) : (
                        <IconTrash className='h-3.5 w-3.5' />
                      )}
                    </button>
                  </div>
                </div>

                {/* Smooth Expandable Inline Sparkline Analytics */}
                <AnimatedCollapse open={isExpanded}>
                  <div className='mt-2 rounded-lg bg-zinc-50 p-2 dark:bg-zinc-900/70'>
                    <div className='mb-1.5 flex items-center justify-between'>
                      <div className='flex items-center gap-3 text-[11px] tabular-nums'>
                        <span>
                          <span className='text-zinc-400'>{t('visits')} </span>
                          <b>{statsEntry?.counters?.visits ?? '—'}</b>
                        </span>
                        <span>
                          <span className='text-zinc-400'>{t('visitors')} </span>
                          <b>{statsEntry?.counters?.visitors ?? '—'}</b>
                        </span>
                        <span>
                          <span className='text-zinc-400'>{t('referrers')} </span>
                          <b>{statsEntry?.counters?.referers ?? '—'}</b>
                        </span>
                      </div>
                      <div className='flex gap-0.5 rounded-md bg-zinc-200/70 p-0.5 text-[10px] dark:bg-zinc-800'>
                        {(['last24h', 'last7d', 'last30d'] as const).map(r => (
                          <button
                            key={r}
                            type='button'
                            onClick={() => setStatsRange(r)}
                            className={`rounded px-1.5 py-0.5 font-medium ${
                              statsRange === r
                                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-100'
                                : 'text-zinc-500'
                            }`}
                          >
                            {r === 'last24h' ? '24h' : r === 'last7d' ? '7d' : '30d'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {statsEntry?.loading && !statsEntry.views.length ? (
                      <div className='flex h-11 items-center justify-center'>
                        <IconSpinner className='h-4 w-4 animate-spin text-zinc-400' />
                      </div>
                    ) : (
                      <SparklineChart data={statsEntry?.views || []} height={42} />
                    )}
                  </div>
                </AnimatedCollapse>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
