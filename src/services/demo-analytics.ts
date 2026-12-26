import type {
  HeatmapRow,
  LinkCounters,
  LogEvent,
  MetricRow,
  StatsRangePreset,
  ViewDataPoint,
} from '@src/types/sink';

export interface DemoAnalyticsData {
  counters: LinkCounters;
  views: ViewDataPoint[];
  heatmap: HeatmapRow[];
  metrics: {
    slug: MetricRow[];
    country: MetricRow[];
    referer: MetricRow[];
    browser: MetricRow[];
    os: MetricRow[];
    deviceType: MetricRow[];
    utm_source: MetricRow[];
  };
  events: LogEvent[];
}

export function getDemoAnalytics(
  range: StatsRangePreset,
  slug?: string
): DemoAnalyticsData {
  const scale =
    range === 'today'
      ? 0.25
      : range === 'last24h'
        ? 0.35
        : range === 'last7d'
          ? 1
          : range === 'last90d'
            ? 6.4
            : 2.8;
  const slugFactor = slug ? 0.32 : 1;
  const mult = scale * slugFactor;

  const pointsCount =
    range === 'today' || range === 'last24h'
      ? 12
      : range === 'last7d'
        ? 7
        : range === 'last90d'
          ? 15
          : 14;

  const now = Date.now();
  const stepMs =
    range === 'today' || range === 'last24h'
      ? 2 * 3600 * 1000
      : range === 'last7d'
        ? 24 * 3600 * 1000
        : range === 'last90d'
          ? 6 * 24 * 3600 * 1000
          : 2 * 24 * 3600 * 1000;

  const wave = [0.68, 0.85, 1.12, 0.94, 1.38, 1.24, 0.78, 1.05, 1.46, 1.31, 1.18, 1.54, 1.42, 1.65, 1.49];

  const views: ViewDataPoint[] = Array.from({ length: pointsCount }, (_, idx) => {
    const dt = new Date(now - (pointsCount - 1 - idx) * stepMs);
    const label =
      range === 'today' || range === 'last24h'
        ? `${String(dt.getHours()).padStart(2, '0')}:00`
        : `${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const baseVisits = Math.round(145 * wave[idx % wave.length] * (mult / (pointsCount / 10)));
    const visits = Math.max(8, baseVisits);
    const visitors = Math.max(5, Math.round(visits * (0.64 + (idx % 3) * 0.04)));
    return { time: label, visits, visitors };
  });

  const totalVisits = views.reduce((sum, v) => sum + v.visits, 0);
  const totalVisitors = Math.round(totalVisits * 0.67);
  const totalReferers = Math.max(3, Math.round(14 * Math.min(2.2, scale)));

  const heatmap: HeatmapRow[] = [];
  for (let weekday = 0; weekday < 7; weekday += 1) {
    const isWeekend = weekday === 0 || weekday === 6;
    for (let hour = 0; hour < 24; hour += 1) {
      const workPeak = hour >= 9 && hour <= 18 ? 1.5 : hour >= 19 && hour <= 23 ? 1.2 : 0.25;
      const noise = 0.75 + (((weekday * 17 + hour * 11) % 7) * 0.12);
      const v = Math.round((isWeekend ? 8 : 16) * workPeak * noise * slugFactor * Math.min(2.4, scale));
      heatmap.push({ weekday, hour, visits: v, visitors: Math.round(v * 0.7) });
    }
  }

  const s = (n: number) => Math.max(1, Math.round(n * mult));

  return {
    counters: {
      visits: totalVisits,
      visitors: totalVisitors,
      referers: totalReferers,
    },
    views,
    heatmap,
    metrics: {
      slug: slug
        ? [{ name: slug, count: totalVisits }]
        : [
            { name: 'launch', count: s(640) },
            { name: 'docs', count: s(420) },
            { name: 'github', count: s(310) },
            { name: 'promo-qr', count: s(248) },
            { name: 'newsletter', count: s(185) },
            { name: 'wechat', count: s(134) },
          ],
      country: [
        { name: 'CN', count: s(590) },
        { name: 'US', count: s(430) },
        { name: 'JP', count: s(185) },
        { name: 'SG', count: s(142) },
        { name: 'DE', count: s(96) },
        { name: 'GB', count: s(74) },
      ],
      referer: [
        { name: 'x.com', count: s(480) },
        { name: 'github.com', count: s(360) },
        { name: '(direct)', count: s(310) },
        { name: 'v2ex.com', count: s(190) },
        { name: 'news.ycombinator.com', count: s(145) },
      ],
      browser: [
        { name: 'Chrome', count: s(820) },
        { name: 'Safari', count: s(440) },
        { name: 'Firefox', count: s(190) },
        { name: 'Edge', count: s(165) },
        { name: 'Arc', count: s(92) },
      ],
      os: [
        { name: 'macOS', count: s(620) },
        { name: 'iOS', count: s(410) },
        { name: 'Windows', count: s(390) },
        { name: 'Android', count: s(245) },
        { name: 'Linux', count: s(112) },
      ],
      deviceType: [
        { name: 'desktop', count: s(1122) },
        { name: 'mobile', count: s(655) },
        { name: 'tablet', count: s(84) },
      ],
      utm_source: [
        { name: 'twitter', count: s(410) },
        { name: 'newsletter', count: s(275) },
        { name: 'qr-poster', count: s(210) },
        { name: 'github', count: s(135) },
      ],
    },
    events: [
      { id: 'd1', timestamp: Math.floor(now / 1000) - 90, slug: slug || 'launch', url: 'https://sink.cool', referer: 'x.com', country: 'US', region: 'CA', city: 'San Francisco', os: 'macOS', browser: 'Chrome', device: 'Mac', deviceType: 'desktop', domain: '', utm_source: 'twitter', utm_campaign: 'v2', language: 'en-US' },
      { id: 'd2', timestamp: Math.floor(now / 1000) - 240, slug: slug || 'promo-qr', url: 'https://sink.cool', referer: '(direct)', country: 'CN', region: 'SH', city: 'Shanghai', os: 'iOS', browser: 'Safari', device: 'iPhone', deviceType: 'mobile', domain: '', utm_source: 'qr-poster', utm_campaign: 'event', language: 'zh-CN' },
      { id: 'd3', timestamp: Math.floor(now / 1000) - 540, slug: slug || 'github', url: 'https://github.com/zhuzhuyule/sink-extension', referer: 'github.com', country: 'JP', region: '13', city: 'Tokyo', os: 'Linux', browser: 'Firefox', device: 'Desktop', deviceType: 'desktop', domain: '', utm_source: 'github', utm_campaign: 'readme', language: 'ja-JP' },
      { id: 'd4', timestamp: Math.floor(now / 1000) - 980, slug: slug || 'docs', url: 'https://sink.cool/docs', referer: 'v2ex.com', country: 'CN', region: 'BJ', city: 'Beijing', os: 'macOS', browser: 'Arc', device: 'Mac', deviceType: 'desktop', domain: '', utm_source: '', utm_campaign: '', language: 'zh-CN' },
      { id: 'd5', timestamp: Math.floor(now / 1000) - 1600, slug: slug || 'newsletter', url: 'https://sink.cool', referer: '(direct)', country: 'DE', region: 'BE', city: 'Berlin', os: 'Windows', browser: 'Edge', device: 'PC', deviceType: 'desktop', domain: '', utm_source: 'newsletter', utm_campaign: 'digest', language: 'de-DE' },
      { id: 'd6', timestamp: Math.floor(now / 1000) - 2200, slug: slug || 'launch', url: 'https://sink.cool', referer: 'news.ycombinator.com', country: 'SG', region: '', city: 'Singapore', os: 'Android', browser: 'Chrome', device: 'Pixel', deviceType: 'mobile', domain: '', utm_source: 'twitter', utm_campaign: 'v2', language: 'en-SG' },
    ],
  };
}
