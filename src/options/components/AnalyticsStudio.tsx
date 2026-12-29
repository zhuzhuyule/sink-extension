import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { getDemoAnalytics } from '@src/services/demo-analytics';
import {
  computeRangeTimestamps,
  SinkApiClient,
} from '@src/services/sink-api';
import { useToast } from '@src/state/store';
import type {
  HeatmapRow,
  LinkCounters,
  LogEvent,
  MetricRow,
  SinkInstance,
  SinkLink,
  StatsRangePreset,
  ViewDataPoint,
} from '@src/types/sink';
import { copyToClipboard } from '@src/util';
import { buildShortUrl, formatRelativeTime, isLinkExpired } from '@src/util/url';
import { AnimatedCollapse } from '@src/components/AnimatedCollapse';
import {
  ActivityHeatmap,
  MetricBarList,
  TrendAreaChart,
} from '@src/components/Charts';
import { Favicon } from '@src/components/Favicon';
import {
  IconCopy,
  IconExternal,
  IconRefresh,
  IconSparkles,
  IconSpinner,
  IconX,
} from '@src/components/Icons';

interface AnalyticsStudioProps {
  instance: SinkInstance;
  links: SinkLink[];
  initialSlug?: string;
}

export const AnalyticsStudio = ({
  instance,
  links,
  initialSlug = '',
}: AnalyticsStudioProps) => {
  const { t, locale } = useI18n();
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

  const [range, setRange] = useState<StatsRangePreset>('last30d');
  const [slugFilter, setSlugFilter] = useState(initialSlug);
  const [queriedLinks, setQueriedLinks] = useState<Record<string, SinkLink>>({});
  const [useDemo, setUseDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const lastSlugFilterRef = useRef(initialSlug);
  if (slugFilter) {
    lastSlugFilterRef.current = slugFilter;
  }
  const renderedSlug = slugFilter || lastSlugFilterRef.current;

  const [counters, setCounters] = useState<LinkCounters>({
    visits: 0,
    visitors: 0,
    referers: 0,
  });
  const [views, setViews] = useState<ViewDataPoint[]>([]);
  const [heatmap, setHeatmap] = useState<HeatmapRow[] | null>([]);
  const [events, setEvents] = useState<LogEvent[] | null>([]);
  const [metrics, setMetrics] = useState<{
    slug: MetricRow[];
    country: MetricRow[];
    referer: MetricRow[];
    browser: MetricRow[];
    os: MetricRow[];
    deviceType: MetricRow[];
    utm_source: MetricRow[];
  }>({
    slug: [],
    country: [],
    referer: [],
    browser: [],
    os: [],
    deviceType: [],
    utm_source: [],
  });

  useEffect(() => {
    setSlugFilter(initialSlug);
  }, [initialSlug]);

  useEffect(() => {
    setHasLoadedOnce(false);
    setQueriedLinks({});
  }, [instance.id]);

  const selectedLink = useMemo(() => {
    if (!slugFilter) return null;
    return links.find(l => l.slug === slugFilter) || queriedLinks[slugFilter] || null;
  }, [slugFilter, links, queriedLinks]);

  const renderedLink = useMemo(() => {
    if (!renderedSlug) return null;
    return links.find(l => l.slug === renderedSlug) || queriedLinks[renderedSlug] || null;
  }, [renderedSlug, links, queriedLinks]);

  useEffect(() => {
    if (!slugFilter || useDemo || selectedLink) return;
    let cancelled = false;
    client
      .queryLink(slugFilter)
      .then(fetched => {
        if (cancelled) return;
        setQueriedLinks(prev => ({ ...prev, [slugFilter]: fetched }));
      })
      .catch(() => {
        // Ignore if link was deleted or unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [slugFilter, useDemo, client, selectedLink]);

  const loadAnalytics = useCallback(async () => {
    if (useDemo) {
      const globalDemo = getDemoAnalytics(range);
      const demo = slugFilter ? getDemoAnalytics(range, slugFilter) : globalDemo;
      setUnavailable(false);
      setCounters(demo.counters);
      setViews(demo.views);
      setHeatmap(demo.heatmap);
      setEvents(demo.events);
      setMetrics({
        ...demo.metrics,
        slug: globalDemo.metrics.slug,
      });
      setHasLoadedOnce(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setUnavailable(false);
    const { startAt, endAt, unit } = computeRangeTimestamps(range);
    const selected = slugFilter
      ? links.find(l => l.slug === slugFilter) || queriedLinks[slugFilter]
      : undefined;
    const filterParams = {
      startAt,
      endAt,
      id: selected?.id,
      slug: slugFilter || undefined,
    };

    try {
      const [
        countersRes,
        viewsRes,
        heatmapRes,
        eventsRes,
        slugM,
        countryM,
        refererM,
        browserM,
        osM,
        deviceM,
        utmM,
      ] = await Promise.allSettled([
        client.getCounters(filterParams),
        client.getViews({ ...filterParams, unit }),
        client.getHeatmap(filterParams),
        client.getLogEvents({ ...filterParams, limit: 20 }),
        client.getMetrics({ startAt, endAt, type: 'slug', limit: 12 }),
        client.getMetrics({ ...filterParams, type: 'country', limit: 10 }),
        client.getMetrics({ ...filterParams, type: 'referer', limit: 10 }),
        client.getMetrics({ ...filterParams, type: 'browser', limit: 8 }),
        client.getMetrics({ ...filterParams, type: 'os', limit: 8 }),
        client.getMetrics({ ...filterParams, type: 'deviceType', limit: 6 }),
        client.getMetrics({ ...filterParams, type: 'utm_source', limit: 8 }),
      ]);

      if (
        countersRes.status === 'rejected' &&
        viewsRes.status === 'rejected'
      ) {
        setUnavailable(true);
        return;
      }

      if (countersRes.status === 'fulfilled' && countersRes.value[0]) {
        setCounters(countersRes.value[0]);
      } else {
        setCounters({ visits: 0, visitors: 0, referers: 0 });
      }
      setViews(viewsRes.status === 'fulfilled' ? viewsRes.value : []);
      setHeatmap(heatmapRes.status === 'fulfilled' ? heatmapRes.value : null);
      setEvents(eventsRes.status === 'fulfilled' ? eventsRes.value : null);
      setMetrics({
        slug: slugM.status === 'fulfilled' ? slugM.value : [],
        country: countryM.status === 'fulfilled' ? countryM.value : [],
        referer: refererM.status === 'fulfilled' ? refererM.value : [],
        browser: browserM.status === 'fulfilled' ? browserM.value : [],
        os: osM.status === 'fulfilled' ? osM.value : [],
        deviceType: deviceM.status === 'fulfilled' ? deviceM.value : [],
        utm_source: utmM.status === 'fulfilled' ? utmM.value : [],
      });
    } finally {
      setHasLoadedOnce(true);
      setLoading(false);
    }
  }, [useDemo, client, range, slugFilter, links]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const activeLinksCount = useMemo(
    () => links.filter(l => !isLinkExpired(l.expiration)).length,
    [links]
  );

  return (
    <div className='space-y-4'>
      {/* Header & Controls */}
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div>
          <h1 className='text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
            {t('analyticsTitle')}
          </h1>
          <p className='text-xs text-zinc-500 dark:text-zinc-400'>
            {slugFilter ? `/${slugFilter}` : t('allLinksFilter')}
          </p>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <button
            type='button'
            onClick={() => setUseDemo(v => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              useDemo
                ? 'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'
            }`}
          >
            <IconSparkles className='h-3.5 w-3.5' />
            {useDemo ? t('demoPreviewExit') : t('demoPreviewToggle')}
          </button>

          <select
            value={slugFilter}
            onChange={e => setSlugFilter((e.target as HTMLSelectElement).value)}
            className='sink-input max-w-[180px] text-xs'
          >
            <option value=''>{t('allLinksFilter')}</option>
            {links.map(l => (
              <option key={l.slug} value={l.slug}>
                /{l.slug}
              </option>
            ))}
          </select>

          <div className='flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 text-xs dark:border-zinc-700 dark:bg-zinc-800/80'>
            {(
              [
                { id: 'today', label: t('rangeToday') },
                { id: 'last24h', label: t('range24h') },
                { id: 'last7d', label: t('range7d') },
                { id: 'last30d', label: t('range30d') },
                { id: 'last90d', label: t('range90d') },
              ] as const
            ).map(item => (
              <button
                key={item.id}
                type='button'
                onClick={() => setRange(item.id)}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  range === item.id
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type='button'
            onClick={loadAnalytics}
            disabled={loading}
            className='sink-btn-secondary'
          >
            <IconRefresh className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Selected Link Target Info Card */}
      <AnimatedCollapse open={Boolean(slugFilter)}>
        {renderedSlug && (() => {
          const shortUrl = buildShortUrl(instance.url, renderedSlug, renderedLink?.domain);
          const targetUrl = renderedLink?.url || shortUrl;
          return (
            <div className='sink-card flex flex-wrap items-center justify-between gap-3 border-emerald-200/90 bg-emerald-50/40 px-4 py-3 dark:border-emerald-800/60 dark:bg-emerald-950/25'>
              <div className='flex min-w-0 flex-1 items-center gap-3'>
                <Favicon url={targetUrl} size='md' />
                <div className='min-w-0 flex-1'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <a
                      href={shortUrl}
                      target='_blank'
                      rel='noreferrer'
                      className='inline-flex items-center gap-1 font-mono text-sm font-semibold text-zinc-900 hover:text-emerald-700 dark:text-zinc-100 dark:hover:text-emerald-400'
                    >
                      <span>/{renderedSlug}</span>
                      <IconExternal className='h-3.5 w-3.5 opacity-65' />
                    </a>
                    {(renderedLink?.tags || []).map(tg => (
                      <span
                        key={tg}
                        className='rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 ring-1 ring-zinc-200/80 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700'
                      >
                        #{tg}
                      </span>
                    ))}
                  </div>
                  {renderedLink?.url && (
                    <a
                      href={renderedLink.url}
                      target='_blank'
                      rel='noreferrer'
                      className='mt-0.5 block truncate font-mono text-xs text-emerald-800 hover:underline dark:text-emerald-300'
                    >
                      {renderedLink.url}
                    </a>
                  )}
                  {renderedLink?.comment && (
                    <p className='mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400'>
                      {renderedLink.comment}
                    </p>
                  )}
                </div>
              </div>
              <div className='flex shrink-0 items-center gap-1.5'>
                <button
                  type='button'
                  onClick={() =>
                    copyToClipboard(shortUrl, () => showToast(t('copied'), 'success'))
                  }
                  className='sink-btn-secondary py-1 text-xs'
                >
                  <IconCopy className='h-3.5 w-3.5' />
                  <span>{t('copy')}</span>
                </button>
                <button
                  type='button'
                  onClick={() => setSlugFilter('')}
                  className='sink-btn-secondary py-1 text-xs'
                >
                  <IconX className='h-3.5 w-3.5' />
                  <span>{t('statsClearFilter')}</span>
                </button>
              </div>
            </div>
          );
        })()}
      </AnimatedCollapse>

      {useDemo && (
        <div className='flex items-center justify-between gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200'>
          <span>
            <b className='mr-1.5'>DEMO</b>
            {t('demoPreviewActive')}
          </span>
          <button
            type='button'
            onClick={() => setUseDemo(false)}
            className='shrink-0 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-500'
          >
            {t('demoPreviewExit')}
          </button>
        </div>
      )}

      {unavailable ? (
        <div className='sink-card py-16 text-center text-xs text-zinc-500 dark:text-zinc-400'>
          {t('analyticsUnavailable')}
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
            {[
              { label: t('visits'), value: counters.visits, accent: 'text-emerald-600 dark:text-emerald-400' },
              { label: t('visitors'), value: counters.visitors, accent: 'text-sky-600 dark:text-sky-400' },
              { label: t('referrers'), value: counters.referers, accent: 'text-zinc-900 dark:text-zinc-100' },
              { label: t('activeLinksCount'), value: activeLinksCount, accent: 'text-zinc-900 dark:text-zinc-100' },
            ].map(kpi => (
              <div key={kpi.label} className='sink-card p-4'>
                <div className='text-xs font-medium text-zinc-500 dark:text-zinc-400'>
                  {kpi.label}
                </div>
                <div className={`mt-1 text-2xl font-bold tracking-tight tabular-nums ${kpi.accent}`}>
                  {!hasLoadedOnce && loading ? '—' : kpi.value.toLocaleString()}
                </div>
              </div>
            ))}
          </div>

          {/* Trend Chart */}
          <div className='sink-card p-4'>
            <div className='mb-2 flex items-center justify-between'>
              <h3 className='text-sm font-semibold text-zinc-900 dark:text-zinc-100'>
                {t('trendTitle')}
              </h3>
              {loading && <IconSpinner className='h-4 w-4 animate-spin text-zinc-400' />}
            </div>
            <TrendAreaChart
              data={views}
              visitsLabel={t('visits')}
              visitorsLabel={t('visitors')}
            />
          </div>

          {/* 7x24 Activity Heatmap */}
          <div className='sink-card p-4'>
            <h3 className='mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100'>
              {t('heatmapTitle')}
            </h3>
            {heatmap === null ? (
              <p className='py-6 text-center text-xs text-zinc-400'>
                {t('heatmapUnavailable')}
              </p>
            ) : (
              <ActivityHeatmap data={heatmap} locale={locale} />
            )}
          </div>

          {/* Dimensions Grid */}
          <div className='grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3'>
            <MetricBarList
              title={t('dimTopLinks')}
              rows={metrics.slug}
              emptyLabel={t('noData')}
              activeItem={slugFilter}
              onItemClick={name => {
                const clean = name.replace(/^\/+/, '');
                if (!clean) return;
                setSlugFilter(prev => (prev === clean ? '' : clean));
              }}
            />
            <MetricBarList title={t('dimCountries')} rows={metrics.country} emptyLabel={t('noData')} />
            <MetricBarList title={t('dimReferers')} rows={metrics.referer} emptyLabel={t('noData')} />
            <MetricBarList title={t('dimBrowsers')} rows={metrics.browser} emptyLabel={t('noData')} />
            <MetricBarList title={t('dimOs')} rows={metrics.os} emptyLabel={t('noData')} />
            <MetricBarList title={t('dimDevices')} rows={metrics.deviceType} emptyLabel={t('noData')} />
            <MetricBarList title={t('dimUtmSource')} rows={metrics.utm_source} emptyLabel={t('noData')} />
          </div>

          {/* Recent Click Events */}
          <div className='sink-card overflow-hidden'>
            <div className='border-b border-zinc-200 px-4 py-3 dark:border-zinc-800'>
              <h3 className='text-sm font-semibold text-zinc-900 dark:text-zinc-100'>
                {t('eventsTitle')}
              </h3>
            </div>
            {events === null ? (
              <p className='py-8 text-center text-xs text-zinc-400'>
                {t('eventsUnavailable')}
              </p>
            ) : events.length === 0 ? (
              <p className='py-8 text-center text-xs text-zinc-400'>{t('noData')}</p>
            ) : (
              <div className='overflow-x-auto'>
                <table className='w-full text-left text-xs'>
                  <thead className='bg-zinc-50 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:bg-zinc-900/60 dark:text-zinc-400'>
                    <tr>
                      <th className='px-4 py-2'>{t('eventTime')}</th>
                      <th className='px-4 py-2'>{t('eventSlug')}</th>
                      <th className='px-4 py-2'>{t('eventLocation')}</th>
                      <th className='px-4 py-2'>{t('eventDevice')}</th>
                      <th className='px-4 py-2'>{t('eventReferer')}</th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-zinc-100 dark:divide-zinc-800'>
                    {events.map(evt => (
                      <tr key={evt.id} className='hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30'>
                        <td className='whitespace-nowrap px-4 py-2 text-zinc-500 tabular-nums'>
                          {formatRelativeTime(evt.timestamp, locale)}
                        </td>
                        <td className='px-4 py-2 font-mono font-medium text-emerald-700 dark:text-emerald-400'>
                          /{evt.slug}
                        </td>
                        <td className='px-4 py-2 text-zinc-700 dark:text-zinc-300'>
                          {[evt.city, evt.country].filter(Boolean).join(', ') || '—'}
                        </td>
                        <td className='px-4 py-2 text-zinc-600 dark:text-zinc-400'>
                          {[evt.browser, evt.os].filter(Boolean).join(' · ') || evt.deviceType || '—'}
                        </td>
                        <td className='max-w-[180px] truncate px-4 py-2 text-zinc-500'>
                          {evt.referer || '(direct)'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
