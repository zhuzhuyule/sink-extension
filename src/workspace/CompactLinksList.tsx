import { useEffect, useMemo, useState } from 'preact/hooks';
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
  SinkInstance,
  SinkLink,
  StatsRangePreset,
  TagSummary,
  ViewDataPoint,
} from '@src/types/sink';
import { copyToClipboard } from '@src/util';
import {
  buildShortUrl,
  formatRelativeTime,
  formatShortLinkCopy,
  isLinkExpired,
} from '@src/util/url';
import { SparklineChart } from '@src/components/Charts';
import { Favicon } from '@src/components/Favicon';
import {
  IconChart,
  IconCheck,
  IconClock,
  IconCopy,
  IconEdit,
  IconExternal,
  IconLock,
  IconMarkdown,
  IconQr,
  IconRefresh,
  IconSearch,
  IconSpinner,
  IconTrash,
} from '@src/components/Icons';

interface CompactLinksListProps {
  instance: SinkInstance;
  links: SinkLink[];
  availableTags: TagSummary[];
  isRefreshing: boolean;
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
  onRefresh,
  onEdit,
  onDeleted,
  onOpenQr,
}: CompactLinksListProps) => {
  const { t, locale } = useI18n();
  const { state } = useAppState();
  const { showToast } = useToast();
  const client = useMemo(() => new SinkApiClient(instance), [instance]);

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<LinkStatusFilter>('all');
  const [tagFilter, setTagFilter] = useState('');
  const [sort, setSort] = useState<LinkSortOrder>('newest');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [statsRange, setStatsRange] = useState<StatsRangePreset>('last7d');
  const [statsMap, setStatsMap] = useState<
    Record<string, { counters: LinkCounters | null; views: ViewDataPoint[]; loading: boolean }>
  >({});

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
          (link.comment || '').toLowerCase().includes(q) ||
          (link.tags || []).some(tg => tg.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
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
  }, [links, query, status, tagFilter, sort]);

  useEffect(() => {
    if (!expandedSlug) return;
    const link = links.find(l => l.slug === expandedSlug);
    if (!link) return;
    let cancelled = false;
    const cacheKey = `${expandedSlug}:${statsRange}`;
    setStatsMap(prev => ({
      ...prev,
      [cacheKey]: { counters: null, views: [], loading: true },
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
  }, [expandedSlug, statsRange, links, client]);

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
      showToast(t('copied'), 'success');
      setTimeout(() => setCopiedSlug(prev => (prev === link.slug ? null : prev)), 1600);
    });
  };

  const handleDelete = async (link: SinkLink) => {
    if (!window.confirm(t('confirmDeleteLink', { slug: link.slug }))) return;
    setDeletingSlug(link.slug);
    try {
      await client.deleteLink(link.slug);
      showToast(t('deletedToast'), 'success');
      onDeleted(link.slug);
    } catch {
      showToast(t('errUnknown'), 'error');
    } finally {
      setDeletingSlug(null);
    }
  };

  return (
    <div className='flex flex-col gap-2.5'>
      {/* Search + Refresh */}
      <div className='flex items-center gap-1.5'>
        <div className='relative flex-1'>
          <IconSearch className='pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400' />
          <input
            type='text'
            value={query}
            onInput={e => setQuery((e.target as HTMLInputElement).value)}
            placeholder={t('searchPlaceholder')}
            className='sink-input py-1.5 pl-8 text-xs'
          />
        </div>
        <button
          type='button'
          onClick={onRefresh}
          disabled={isRefreshing}
          title={t('refresh')}
          className='sink-btn-secondary h-[32px] w-[32px] p-0'
        >
          <IconRefresh className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Filters Row */}
      <div className='flex items-center gap-1.5'>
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
          onChange={e => setSort((e.target as HTMLSelectElement).value as LinkSortOrder)}
          className='sink-input ml-auto w-auto py-1 text-[11px]'
        >
          <option value='newest'>{t('sortNewest')}</option>
          <option value='oldest'>{t('sortOldest')}</option>
          <option value='az'>{t('sortAZ')}</option>
          <option value='za'>{t('sortZA')}</option>
          <option value='slugLength'>{t('sortLength')}</option>
        </select>
      </div>

      {/* Count */}
      <div className='flex items-center justify-between px-0.5 text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400'>
        <span>
          {filtered.length} / {links.length}
        </span>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className='rounded-xl border border-dashed border-zinc-200 py-10 text-center dark:border-zinc-800'>
          <p className='text-xs font-medium text-zinc-600 dark:text-zinc-400'>
            {t('noLinksTitle')}
          </p>
          <p className='mt-1 text-[11px] text-zinc-400'>{t('noLinksDesc')}</p>
        </div>
      ) : (
        <div className='space-y-2'>
          {filtered.map(link => {
            const shortUrl = buildShortUrl(instance.url, link.slug, link.domain);
            const expired = isLinkExpired(link.expiration);
            const isExpanded = expandedSlug === link.slug;
            const statsEntry = statsMap[`${link.slug}:${statsRange}`];

            return (
              <div
                key={link.id || link.slug}
                className='sink-card p-2.5 transition-colors hover:border-zinc-300 dark:hover:border-zinc-700'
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

                {/* Expandable Inline Sparkline Analytics */}
                {isExpanded && (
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
                    {statsEntry?.loading ? (
                      <div className='flex h-11 items-center justify-center'>
                        <IconSpinner className='h-4 w-4 animate-spin text-zinc-400' />
                      </div>
                    ) : (
                      <SparklineChart data={statsEntry?.views || []} height={42} />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
