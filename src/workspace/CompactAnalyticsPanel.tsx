import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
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
import { buildShortUrl } from '@src/util/url';
import { TrendAreaChart } from '@src/components/Charts';
import { IconCopy, IconQr, IconRefresh, IconSparkles, IconSpinner } from '@src/components/Icons';

interface CompactAnalyticsPanelProps {
  instance: SinkInstance | null;
  links: SinkLink[];
  onOpenQr: (text: string, label?: string) => void;
  onGoConnect?: () => void;
}

export const CompactAnalyticsPanel = ({
  instance,
  links,
  onOpenQr,
  onGoConnect,
}: CompactAnalyticsPanelProps) => {
  const { t } = useI18n();
  const { showToast } = useToast();
  const client = useMemo(
    () => (instance ? new SinkApiClient(instance) : null),
    [instance]
  );

  const [range, setRange] = useState<StatsRangePreset>('last7d');
  const [useDemo, setUseDemo] = useState(!instance);
  const [loading, setLoading] = useState(Boolean(instance));
  const [counters, setCounters] = useState<LinkCounters>({
    visits: 0,
    visitors: 0,
    referers: 0,
  });
  const [views, setViews] = useState<ViewDataPoint[]>([]);
  const [topSlugs, setTopSlugs] = useState<MetricRow[]>([]);
  const [topCountries, setTopCountries] = useState<MetricRow[]>([]);
  const [topReferers, setTopReferers] = useState<MetricRow[]>([]);

  useEffect(() => {
    if (!instance) setUseDemo(true);
  }, [instance]);

  const loadData = useCallback(async () => {
    if (useDemo || !client) {
      const demo = getDemoAnalytics(range);
      setCounters(demo.counters);
      setViews(demo.views);
      setTopSlugs(demo.metrics.slug.slice(0, 5));
      setTopCountries(demo.metrics.country.slice(0, 4));
      setTopReferers(demo.metrics.referer.slice(0, 4));
      setLoading(false);
      return;
    }

    setLoading(true);
    const { startAt, endAt, unit } = computeRangeTimestamps(range);
    try {
      const [cRes, vRes, sRes, coRes, rRes] = await Promise.allSettled([
        client.getCounters({ startAt, endAt }),
        client.getViews({ unit, startAt, endAt }),
        client.getMetrics({ type: 'slug', startAt, endAt, limit: 5 }),
        client.getMetrics({ type: 'country', startAt, endAt, limit: 4 }),
        client.getMetrics({ type: 'referer', startAt, endAt, limit: 4 }),
      ]);
      setCounters(
        cRes.status === 'fulfilled' && cRes.value[0]
          ? cRes.value[0]
          : { visits: 0, visitors: 0, referers: 0 }
      );
      setViews(vRes.status === 'fulfilled' ? vRes.value : []);
      setTopSlugs(sRes.status === 'fulfilled' ? sRes.value : []);
      setTopCountries(coRes.status === 'fulfilled' ? coRes.value : []);
      setTopReferers(rRes.status === 'fulfilled' ? rRes.value : []);
    } finally {
      setLoading(false);
    }
  }, [useDemo, client, range]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const resolveShortUrl = (slug: string) => {
    if (instance) {
      const match = links.find(l => l.slug === slug);
      return buildShortUrl(instance.url, slug, match?.domain);
    }
    return `https://sink.cool/${slug}`;
  };

  return (
    <div className='space-y-3'>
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
              className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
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
              {loading ? '—' : kpi.value.toLocaleString()}
            </div>
          </div>
        ))}
      </div>

      {/* Compact Trend Chart */}
      <div className='sink-card p-3'>
        <div className='mb-1 flex items-center justify-between'>
          <span className='text-xs font-semibold text-zinc-800 dark:text-zinc-200'>
            {t('trendTitle')}
          </span>
          {loading && <IconSpinner className='h-3.5 w-3.5 animate-spin text-zinc-400' />}
        </div>
        <TrendAreaChart
          data={views}
          visitsLabel={t('visits')}
          visitorsLabel={t('visitors')}
          height={150}
        />
      </div>

      {/* Top Links */}
      <div className='sink-card p-3'>
        <h4 className='mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500'>
          {t('dimTopLinks')}
        </h4>
        {topSlugs.length === 0 ? (
          <p className='py-4 text-center text-xs text-zinc-400'>{t('noData')}</p>
        ) : (
          <div className='space-y-1.5'>
            {topSlugs.map(row => {
              const shortUrl = resolveShortUrl(row.name);
              return (
                <div
                  key={row.name}
                  className='flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2 py-1.5 text-xs dark:bg-zinc-900/60'
                >
                  <span className='truncate font-mono font-medium text-zinc-800 dark:text-zinc-200'>
                    /{row.name}
                  </span>
                  <div className='flex shrink-0 items-center gap-1'>
                    <span className='mr-1 text-[11px] font-semibold text-emerald-600 tabular-nums dark:text-emerald-400'>
                      {row.count}
                    </span>
                    <button
                      type='button'
                      onClick={() => copyToClipboard(shortUrl, () => showToast(t('copied'), 'success'))}
                      className='sink-btn-ghost p-0.5'
                      title={t('copyUrl')}
                    >
                      <IconCopy className='h-3 w-3' />
                    </button>
                    <button
                      type='button'
                      onClick={() => onOpenQr(shortUrl, row.name)}
                      className='sink-btn-ghost p-0.5'
                      title={t('qrCode')}
                    >
                      <IconQr className='h-3 w-3' />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Countries & Referrers */}
      <div className='grid grid-cols-2 gap-2'>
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
    <h4 className='mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500'>
      {title}
    </h4>
    {rows.length === 0 ? (
      <p className='py-3 text-center text-[11px] text-zinc-400'>{emptyLabel}</p>
    ) : (
      <div className='space-y-1 text-[11px]'>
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
