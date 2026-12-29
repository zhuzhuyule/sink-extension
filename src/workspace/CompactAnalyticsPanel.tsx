import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { getDemoAnalytics } from '@src/services/demo-analytics';
import { computeRangeTimestamps, SinkApiClient } from '@src/services/sink-api';
import { useToast } from '@src/state/store';
import type {
  LinkCounters,
  MetricRow,
  SinkInstance,
  SinkLink,
  StatsRangePreset,
  ViewDataPoint,
} from '@src/types/sink';
import { copyToClipboard } from '@src/util';
import { openOptionsPage } from '@src/util/browser';
import { buildShortUrl } from '@src/util/url';
import { AnimatedCollapse } from '@src/components/AnimatedCollapse';
import { TrendAreaChart } from '@src/components/Charts';
import { Favicon } from '@src/components/Favicon';
import {
  IconCopy,
  IconExternal,
  IconQr,
  IconRefresh,
  IconSparkles,
  IconSpinner,
  IconX,
} from '@src/components/Icons';

interface CompactAnalyticsPanelProps {
  instance: SinkInstance | null;
  links: SinkLink[];
  inPopup?: boolean;
  onOpenQr: (text: string, label?: string) => void;
  onGoConnect?: () => void;
}

export const CompactAnalyticsPanel = ({
  instance,
  links,
  inPopup = false,
  onOpenQr,
  onGoConnect,
}: CompactAnalyticsPanelProps) => {
  const { t } = useI18n();
  const { showToast } = useToast();
  const client = useMemo(
    () => (instance ? new SinkApiClient(instance) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      instance?.url,
      instance?.token,
      instance?.cfAccessClientId,
      instance?.cfAccessClientSecret,
    ]
  );

  const [range, setRange] = useState<StatsRangePreset>('last7d');
  const [selectedSlug, setSelectedSlug] = useState('');
  const [queriedLinks, setQueriedLinks] = useState<Record<string, SinkLink>>({});
  const [useDemo, setUseDemo] = useState(!instance);
  const [loading, setLoading] = useState(Boolean(instance));
  const [hasLoadedOnce, setHasLoadedOnce] = useState(!instance);
  const [counters, setCounters] = useState<LinkCounters>({
    visits: 0,
    visitors: 0,
    referers: 0,
  });
  const [views, setViews] = useState<ViewDataPoint[]>([]);
  const [topSlugs, setTopSlugs] = useState<MetricRow[]>([]);
  const [topCountries, setTopCountries] = useState<MetricRow[]>([]);
  const [topReferers, setTopReferers] = useState<MetricRow[]>([]);

  const lastSelectedSlugRef = useRef('');
  if (selectedSlug) {
    lastSelectedSlugRef.current = selectedSlug;
  }
  const renderedSlug = selectedSlug || lastSelectedSlugRef.current;

  useEffect(() => {
    setSelectedSlug('');
    setQueriedLinks({});
    if (!instance) {
      setUseDemo(true);
      setHasLoadedOnce(true);
    } else {
      setHasLoadedOnce(false);
    }
  }, [instance?.id]);

  const selectedLink = useMemo(() => {
    if (!selectedSlug) return null;
    return (
      links.find(l => l.slug === selectedSlug) ||
      queriedLinks[selectedSlug] ||
      null
    );
  }, [selectedSlug, links, queriedLinks]);

  const renderedLink = useMemo(() => {
    if (!renderedSlug) return null;
    return (
      links.find(l => l.slug === renderedSlug) ||
      queriedLinks[renderedSlug] ||
      null
    );
  }, [renderedSlug, links, queriedLinks]);

  // Fetch link metadata on demand if a hot slug isn't in local links cache
  useEffect(() => {
    if (!selectedSlug || useDemo || !client || selectedLink) return;
    let cancelled = false;
    client
      .queryLink(selectedSlug)
      .then(fetched => {
        if (cancelled) return;
        setQueriedLinks(prev => ({ ...prev, [selectedSlug]: fetched }));
      })
      .catch(() => {
        // Ignore if link was deleted or endpoint unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSlug, useDemo, client, selectedLink]);

  const loadData = useCallback(async () => {
    if (useDemo || !client) {
      const globalDemo = getDemoAnalytics(range);
      const activeDemo = selectedSlug
        ? getDemoAnalytics(range, selectedSlug)
        : globalDemo;
      setCounters(activeDemo.counters);
      setViews(activeDemo.views);
      setTopSlugs(globalDemo.metrics.slug.slice(0, 15));
      setTopCountries(activeDemo.metrics.country.slice(0, 10));
      setTopReferers(activeDemo.metrics.referer.slice(0, 10));
      setHasLoadedOnce(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { startAt, endAt, unit } = computeRangeTimestamps(range);
    const matched = selectedSlug
      ? links.find(l => l.slug === selectedSlug) || queriedLinks[selectedSlug]
      : undefined;
    const scopedFilter = {
      startAt,
      endAt,
      slug: selectedSlug || undefined,
      id: matched?.id,
    };

    try {
      const [cRes, vRes, sRes, coRes, rRes] = await Promise.allSettled([
        client.getCounters(scopedFilter),
        client.getViews({ ...scopedFilter, unit }),
        // Keep Top Links list unfiltered so users can freely switch between hot links
        client.getMetrics({ type: 'slug', startAt, endAt, limit: 15 }),
        client.getMetrics({ ...scopedFilter, type: 'country', limit: 10 }),
        client.getMetrics({ ...scopedFilter, type: 'referer', limit: 10 }),
      ]);
      setCounters(
        cRes.status === 'fulfilled' && cRes.value[0]
          ? cRes.value[0]
          : { visits: 0, visitors: 0, referers: 0 }
      );
      setViews(vRes.status === 'fulfilled' ? vRes.value : []);
      if (sRes.status === 'fulfilled') {
        setTopSlugs(sRes.value);
      }
      setTopCountries(coRes.status === 'fulfilled' ? coRes.value : []);
      setTopReferers(rRes.status === 'fulfilled' ? rRes.value : []);
    } finally {
      setHasLoadedOnce(true);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useDemo, client, range, selectedSlug]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const resolveShortUrl = (slug: string) => {
    const clean = slug.replace(/^\/+/, '');
    if (instance) {
      const match = links.find(l => l.slug === clean) || queriedLinks[clean];
      return buildShortUrl(instance.url, clean, match?.domain);
    }
    return `https://sink.cool/${clean}`;
  };

  const renderedShortUrl = renderedSlug ? resolveShortUrl(renderedSlug) : '';
  const renderedTargetUrl = renderedLink?.url || renderedShortUrl;

  return (
    <div className='space-y-2.5'>
      {/* Range & Demo Bar */}
      <div className='flex items-center justify-between gap-1.5'>
        <div className='flex rounded-lg bg-zinc-200/70 p-0.5 text-[11px] dark:bg-zinc-800/80'>
          {(
            [
              { id: 'last24h', label: '24h' },
              { id: 'last7d', label: '7d' },
              { id: 'last30d', label: '30d' },
            ] as const
          ).map(item => (
            <button
              key={item.id}
              type='button'
              onClick={() => setRange(item.id)}
              className={`rounded-md px-2 py-0.5 font-medium ${
                range === item.id
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className='flex items-center gap-1'>
          {instance && inPopup && (
            <button
              type='button'
              onClick={() => openOptionsPage('analytics')}
              className='rounded-md px-1.5 py-1 text-[10px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40'
            >
              {t('fullAnalyticsBtn')}
            </button>
          )}
          {instance && (
            <button
              type='button'
              onClick={() => setUseDemo(v => !v)}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                useDemo
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              <IconSparkles className='h-3 w-3' />
              {useDemo ? t('demoPreviewExit') : t('demoPreviewToggle')}
            </button>
          )}
          <button
            type='button'
            onClick={loadData}
            disabled={loading}
            className='sink-btn-ghost p-1'
            title={t('refresh')}
          >
            <IconRefresh className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Smooth Selected Hot-Link Drill-Down Inspector */}
      <AnimatedCollapse open={Boolean(selectedSlug)}>
        {renderedSlug && (
          <div className='sink-card space-y-1.5 border-emerald-200/90 bg-emerald-50/40 p-2.5 dark:border-emerald-800/60 dark:bg-emerald-950/25'>
            <div className='flex items-center justify-between gap-2'>
              <div className='flex min-w-0 items-center gap-1.5'>
                <Favicon url={renderedTargetUrl} size='sm' />
                <a
                  href={renderedShortUrl}
                  target='_blank'
                  rel='noreferrer'
                  title={renderedShortUrl}
                  className='inline-flex min-w-0 items-center gap-1 font-mono text-xs font-semibold text-zinc-900 hover:text-emerald-700 dark:text-zinc-100 dark:hover:text-emerald-400'
                >
                  <span className='truncate'>/{renderedSlug}</span>
                  <IconExternal className='h-3 w-3 shrink-0 opacity-65' />
                </a>
              </div>
              <div className='flex shrink-0 items-center gap-1'>
                <button
                  type='button'
                  onClick={() =>
                    copyToClipboard(renderedShortUrl, () =>
                      showToast(t('copied'), 'success')
                    )
                  }
                  className='sink-btn-ghost p-1'
                  title={t('copyUrl')}
                >
                  <IconCopy className='h-3 w-3' />
                </button>
                <button
                  type='button'
                  onClick={() => onOpenQr(renderedShortUrl, renderedSlug)}
                  className='sink-btn-ghost p-1'
                  title={t('qrCode')}
                >
                  <IconQr className='h-3 w-3' />
                </button>
                <button
                  type='button'
                  onClick={() => setSelectedSlug('')}
                  className='inline-flex items-center gap-0.5 rounded-md border border-zinc-200/90 bg-white px-1.5 py-0.5 text-[10.5px] font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
                >
                  <IconX className='h-2.5 w-2.5' />
                  <span>{t('statsClearFilter')}</span>
                </button>
              </div>
            </div>

            {renderedLink?.url && (
              <a
                href={renderedLink.url}
                target='_blank'
                rel='noreferrer'
                title={renderedLink.url}
                className='block truncate font-mono text-[11px] text-emerald-800 hover:underline dark:text-emerald-300'
              >
                {renderedLink.url}
              </a>
            )}

            {(renderedLink?.comment || (renderedLink?.tags && renderedLink.tags.length > 0)) && (
              <div className='flex flex-wrap items-center gap-1'>
                {renderedLink.comment && (
                  <span className='truncate text-[10.5px] text-zinc-500 dark:text-zinc-400'>
                    {renderedLink.comment}
                  </span>
                )}
                {(renderedLink.tags || []).map(tg => (
                  <span
                    key={tg}
                    className='rounded bg-white/90 px-1.5 py-0.2 text-[10px] font-medium text-zinc-600 ring-1 ring-zinc-200/80 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700'
                  >
                    #{tg}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </AnimatedCollapse>

      {/* Demo Banner */}
      {useDemo && (
        <div className='flex items-center justify-between gap-2 rounded-lg border border-amber-300/80 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200'>
          <span className='leading-snug'>
            <b className='mr-1'>DEMO</b>
            {instance ? t('demoPreviewActive') : t('connectForLiveStats')}
          </span>
          {!instance && onGoConnect && (
            <button
              type='button'
              onClick={onGoConnect}
              className='shrink-0 rounded bg-amber-600 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-amber-500'
            >
              {t('verifyAndConnect')}
            </button>
          )}
        </div>
      )}

      {/* 3 KPIs */}
      <div className='grid grid-cols-3 gap-2'>
        {[
          { label: t('visits'), value: counters.visits, cls: 'text-emerald-600 dark:text-emerald-400' },
          { label: t('visitors'), value: counters.visitors, cls: 'text-sky-600 dark:text-sky-400' },
          { label: t('referrers'), value: counters.referers, cls: 'text-zinc-900 dark:text-zinc-100' },
        ].map(kpi => (
          <div key={kpi.label} className='sink-card p-2.5'>
            <div className='text-[10px] font-medium text-zinc-500 dark:text-zinc-400'>
              {kpi.label}
            </div>
            <div className={`mt-0.5 text-lg font-bold leading-tight tabular-nums ${kpi.cls}`}>
              {!hasLoadedOnce && loading ? '—' : kpi.value.toLocaleString()}
            </div>
          </div>
        ))}
      </div>

      {/* Compact Trend Chart */}
      <div className='sink-card p-2.5'>
        <div className='mb-1 flex items-center justify-between'>
          <span className='text-xs font-semibold text-zinc-800 dark:text-zinc-200'>
            {t('trendTitle')}
            {selectedSlug && (
              <span className='ml-1.5 font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400'>
                /{selectedSlug}
              </span>
            )}
          </span>
          {loading && <IconSpinner className='h-3.5 w-3.5 animate-spin text-zinc-400' />}
        </div>
        <TrendAreaChart
          data={views}
          visitsLabel={t('visits')}
          visitorsLabel={t('visitors')}
          height={inPopup ? 112 : 150}
        />
      </div>

      {/* Top Links (clickable drill-down + bounded inner scroll) + Countries + Referrers */}
      <div className='grid grid-cols-1 gap-2 min-[500px]:grid-cols-3'>
        <div className='sink-card p-2.5'>
          <div className='mb-1.5 flex items-center justify-between gap-1'>
            <h4 className='text-[10px] font-semibold uppercase tracking-wide text-zinc-500'>
              {t('dimTopLinks')}
            </h4>
            {topSlugs.length > 5 && (
              <span className='text-[9.5px] font-medium text-zinc-400 tabular-nums'>
                {topSlugs.length}
              </span>
            )}
          </div>
          {topSlugs.length === 0 ? (
            <p className='py-3 text-center text-[11px] text-zinc-400'>{t('noData')}</p>
          ) : (
            <div className='max-h-[144px] space-y-1 overflow-y-auto'>
              {topSlugs.map(row => {
                const cleanSlug = row.name.replace(/^\/+/, '');
                const shortUrl = resolveShortUrl(cleanSlug);
                const isSelected = selectedSlug === cleanSlug;
                const matched =
                  links.find(l => l.slug === cleanSlug) || queriedLinks[cleanSlug];
                return (
                  <div
                    key={cleanSlug}
                    role='button'
                    tabIndex={0}
                    onClick={() =>
                      setSelectedSlug(prev => (prev === cleanSlug ? '' : cleanSlug))
                    }
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedSlug(prev => (prev === cleanSlug ? '' : cleanSlug));
                      }
                    }}
                    onContextMenu={e => {
                      e.preventDefault();
                      copyToClipboard(shortUrl, () =>
                        showToast(`${t('copied')}: /${cleanSlug}`, 'success')
                      );
                    }}
                    title={`${matched?.url ? `${matched.url}\n` : ''}${t('statsDrillHint')}`}
                    className={`flex cursor-pointer items-center justify-between gap-1 rounded-md px-1.5 py-1 text-[11px] transition-colors ${
                      isSelected
                        ? 'bg-zinc-900 text-white dark:bg-emerald-600'
                        : 'bg-zinc-50 text-zinc-800 hover:bg-zinc-100 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-800/80'
                    }`}
                  >
                    <span className='truncate font-mono font-medium'>
                      /{cleanSlug}
                    </span>
                    <div
                      className='flex shrink-0 items-center gap-0.5'
                      onClick={e => e.stopPropagation()}
                    >
                      <span
                        className={`mr-0.5 text-[10px] font-semibold tabular-nums ${
                          isSelected
                            ? 'text-emerald-300 dark:text-white'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {row.count}
                      </span>
                      <button
                        type='button'
                        onClick={() =>
                          copyToClipboard(shortUrl, () =>
                            showToast(t('copied'), 'success')
                          )
                        }
                        className={`rounded p-0.5 transition-colors ${
                          isSelected
                            ? 'text-white/80 hover:bg-white/15 hover:text-white'
                            : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-700'
                        }`}
                        title={t('copyUrl')}
                      >
                        <IconCopy className='h-2.5 w-2.5' />
                      </button>
                      <button
                        type='button'
                        onClick={() => onOpenQr(shortUrl, cleanSlug)}
                        className={`rounded p-0.5 transition-colors ${
                          isSelected
                            ? 'text-white/80 hover:bg-white/15 hover:text-white'
                            : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-700'
                        }`}
                        title={t('qrCode')}
                      >
                        <IconQr className='h-2.5 w-2.5' />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <MiniRankCard title={t('dimCountries')} rows={topCountries} emptyLabel={t('noData')} />
        <MiniRankCard title={t('dimReferers')} rows={topReferers} emptyLabel={t('noData')} />
      </div>
    </div>
  );
};

const MiniRankCard = ({
  title,
  rows,
  emptyLabel,
}: {
  title: string;
  rows: MetricRow[];
  emptyLabel: string;
}) => (
  <div className='sink-card p-2.5'>
    <div className='mb-1.5 flex items-center justify-between gap-1'>
      <h4 className='text-[10px] font-semibold uppercase tracking-wide text-zinc-500'>
        {title}
      </h4>
      {rows.length > 5 && (
        <span className='text-[9.5px] font-medium text-zinc-400 tabular-nums'>
          {rows.length}
        </span>
      )}
    </div>
    {rows.length === 0 ? (
      <p className='py-3 text-center text-[11px] text-zinc-400'>{emptyLabel}</p>
    ) : (
      <div className='max-h-[144px] space-y-1 overflow-y-auto text-[11px]'>
        {rows.map(row => (
          <div key={row.name} className='flex items-center justify-between gap-1'>
            <span className='truncate text-zinc-700 dark:text-zinc-300'>
              {row.name || '(direct)'}
            </span>
            <b className='shrink-0 text-zinc-900 tabular-nums dark:text-zinc-100'>
              {row.count}
            </b>
          </div>
        ))}
      </div>
    )}
  </div>
);
