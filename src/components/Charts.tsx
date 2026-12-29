import { useMemo, useState } from 'preact/hooks';
import type { HeatmapRow, MetricRow, ViewDataPoint } from '@src/types/sink';

let chartGradientSeq = 0;

interface SparklineProps {
  data: ViewDataPoint[];
  height?: number;
  className?: string;
}

export const SparklineChart = ({
  data,
  height = 44,
  className = '',
}: SparklineProps) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!data.length) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg bg-zinc-100/70 text-[10px] text-zinc-400 dark:bg-zinc-800/40 ${className}`}
        style={{ height }}
      >
        —
      </div>
    );
  }

  const width = 220;
  const pad = 4;
  const maxVal = Math.max(1, ...data.map(d => d.visits));
  const stepX = data.length > 1 ? (width - pad * 2) / (data.length - 1) : 0;

  const points = data.map((d, idx) => ({
    x: pad + idx * stepX,
    y: height - pad - (d.visits / maxVal) * (height - pad * 2),
    item: d,
  }));

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${height - pad} L${points[0].x.toFixed(1)},${height - pad} Z`;

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className={`relative ${className}`}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className='w-full overflow-visible'
        style={{ height }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <path d={areaPath} className='fill-emerald-500/15 dark:fill-emerald-400/15' />
        <path
          d={linePath}
          fill='none'
          strokeWidth='1.75'
          strokeLinecap='round'
          strokeLinejoin='round'
          className='stroke-emerald-600 dark:stroke-emerald-400'
        />
        {points.map((p, i) => (
          <rect
            key={i}
            x={Math.max(0, p.x - Math.max(4, stepX / 2))}
            y={0}
            width={Math.max(8, stepX || width)}
            height={height}
            fill='transparent'
            onMouseEnter={() => setHoverIdx(i)}
          />
        ))}
        {hovered && (
          <>
            <line
              x1={hovered.x}
              x2={hovered.x}
              y1={pad}
              y2={height - pad}
              className='stroke-zinc-300 dark:stroke-zinc-600'
              strokeDasharray='2 2'
            />
            <circle
              cx={hovered.x}
              cy={hovered.y}
              r={3}
              className='fill-emerald-600 stroke-white dark:fill-emerald-400 dark:stroke-zinc-900'
              strokeWidth='1.5'
            />
          </>
        )}
      </svg>
      {hovered && (
        <div className='pointer-events-none absolute -top-6 right-0 rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums shadow dark:bg-zinc-100 dark:text-zinc-900'>
          {hovered.item.time}: {hovered.item.visits}
        </div>
      )}
    </div>
  );
};

interface TrendAreaChartProps {
  data: ViewDataPoint[];
  visitsLabel: string;
  visitorsLabel: string;
  height?: number;
}

export const TrendAreaChart = ({
  data,
  visitsLabel,
  visitorsLabel,
  height = 220,
}: TrendAreaChartProps) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = useMemo(() => `sink-area-grad-${++chartGradientSeq}`, []);
  if (!data.length) {
    return (
      <div
        className='flex items-center justify-center rounded-xl border border-dashed border-zinc-200 text-xs text-zinc-400 dark:border-zinc-800'
        style={{ height }}
      >
        —
      </div>
    );
  }

  const width = 760;
  const padL = 42;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const maxVal = Math.max(
    4,
    ...data.map(d => Math.max(d.visits, d.visitors))
  );
  const stepX = data.length > 1 ? chartW / (data.length - 1) : 0;

  const visitPts = data.map((d, i) => ({
    x: padL + i * stepX,
    y: padT + chartH - (d.visits / maxVal) * chartH,
    d,
  }));
  const visitorPts = data.map((d, i) => ({
    x: padL + i * stepX,
    y: padT + chartH - (d.visitors / maxVal) * chartH,
    d,
  }));

  const buildPath = (pts: { x: number; y: number }[]) =>
    pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');

  const visitLine = buildPath(visitPts);
  const visitArea = `${visitLine} L${visitPts[visitPts.length - 1].x.toFixed(1)},${padT + chartH} L${visitPts[0].x.toFixed(1)},${padT + chartH} Z`;
  const visitorLine = buildPath(visitorPts);

  const gridLevels = [0, 0.25, 0.5, 0.75, 1];
  const labelStride = Math.max(1, Math.ceil(data.length / 7));
  const hovered = hoverIdx !== null ? visitPts[hoverIdx] : null;
  const hoveredVisitor = hoverIdx !== null ? visitorPts[hoverIdx] : null;
  const tooltipOnRight = hoverIdx !== null && hoverIdx < data.length * 0.45;

  return (
    <div className='relative w-full'>
      <div className='mb-2 flex items-center justify-end gap-4 text-xs text-zinc-500 dark:text-zinc-400'>
        <span className='flex items-center gap-1.5'>
          <span className='h-2 w-2 rounded-full bg-emerald-500' />
          {visitsLabel}
        </span>
        <span className='flex items-center gap-1.5'>
          <span className='h-2 w-2 rounded-full bg-sky-500' />
          {visitorsLabel}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className='w-full'
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1='0' y1='0' x2='0' y2='1'>
            <stop offset='0%' stopColor='#10b981' stopOpacity='0.22' />
            <stop offset='100%' stopColor='#10b981' stopOpacity='0.01' />
          </linearGradient>
        </defs>
        {gridLevels.map(lvl => {
          const y = padT + chartH * (1 - lvl);
          return (
            <g key={lvl}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                className='stroke-zinc-200 dark:stroke-zinc-800'
                strokeDasharray={lvl === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor='end'
                className='fill-zinc-400 text-[10px] tabular-nums'
              >
                {Math.round(maxVal * lvl)}
              </text>
            </g>
          );
        })}

        <path d={visitArea} fill={`url(#${gradId})`} />
        <path
          d={visitLine}
          fill='none'
          strokeWidth='2'
          strokeLinecap='round'
          strokeLinejoin='round'
          className='stroke-emerald-600 dark:stroke-emerald-400'
        />
        <path
          d={visitorLine}
          fill='none'
          strokeWidth='1.75'
          strokeLinecap='round'
          strokeLinejoin='round'
          className='stroke-sky-500 dark:stroke-sky-400'
        />

        {data.map((d, i) => {
          if (i % labelStride !== 0 && i !== data.length - 1) return null;
          const x = padL + i * stepX;
          const shortLabel = d.time.length > 10 ? d.time.slice(5, 16) : d.time.slice(5) || d.time;
          return (
            <text
              key={i}
              x={x}
              y={height - 8}
              textAnchor='middle'
              className='fill-zinc-400 text-[10px]'
            >
              {shortLabel}
            </text>
          );
        })}

        {hovered && hoveredVisitor && (
          <>
            <line
              x1={hovered.x}
              x2={hovered.x}
              y1={padT}
              y2={padT + chartH}
              className='stroke-zinc-300 dark:stroke-zinc-600'
              strokeDasharray='3 3'
            />
            <circle
              cx={hovered.x}
              cy={hovered.y}
              r={4}
              className='fill-emerald-600 stroke-white dark:fill-emerald-400 dark:stroke-zinc-900'
              strokeWidth='2'
            />
            <circle
              cx={hoveredVisitor.x}
              cy={hoveredVisitor.y}
              r={3.5}
              className='fill-sky-500 stroke-white dark:fill-sky-400 dark:stroke-zinc-900'
              strokeWidth='2'
            />
          </>
        )}

        {visitPts.map((p, i) => (
          <rect
            key={i}
            x={Math.max(padL, p.x - Math.max(6, stepX / 2))}
            y={padT}
            width={Math.max(12, stepX || chartW)}
            height={chartH}
            fill='transparent'
            onMouseEnter={() => setHoverIdx(i)}
          />
        ))}
      </svg>

      {hovered && (
        <div
          className={`pointer-events-none absolute top-0 rounded-lg border border-zinc-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md dark:border-zinc-700 dark:bg-zinc-900/95 ${
            tooltipOnRight ? 'right-4' : 'left-14'
          }`}
        >
          <div className='font-medium text-zinc-700 dark:text-zinc-200'>{hovered.d.time}</div>
          <div className='mt-0.5 flex items-center gap-3 tabular-nums'>
            <span className='text-emerald-600 dark:text-emerald-400'>
              {visitsLabel}: <b>{hovered.d.visits}</b>
            </span>
            <span className='text-sky-600 dark:text-sky-400'>
              {visitorsLabel}: <b>{hovered.d.visitors}</b>
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

interface HeatmapProps {
  data: HeatmapRow[];
  locale: 'en' | 'zh-CN';
}

export const ActivityHeatmap = ({ data, locale }: HeatmapProps) => {
  const [hovered, setHovered] = useState<HeatmapRow | null>(null);
  const days =
    locale === 'zh-CN'
      ? ['日', '一', '二', '三', '四', '五', '六']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const cellMap = new Map<string, HeatmapRow>();
  let maxVisits = 0;
  for (const row of data) {
    cellMap.set(`${row.weekday}-${row.hour}`, row);
    if (row.visits > maxVisits) maxVisits = row.visits;
  }

  const getColorClass = (visits: number) => {
    if (!visits || !maxVisits) return 'bg-zinc-100 dark:bg-zinc-800/70';
    const ratio = visits / maxVisits;
    if (ratio < 0.25) return 'bg-emerald-200 dark:bg-emerald-900/60';
    if (ratio < 0.5) return 'bg-emerald-300 dark:bg-emerald-700/70';
    if (ratio < 0.75) return 'bg-emerald-500 dark:bg-emerald-500/80';
    return 'bg-emerald-600 dark:bg-emerald-400';
  };

  return (
    <div className='space-y-2'>
      <div className='overflow-x-auto'>
        <div className='min-w-[520px]'>
          <div className='mb-1 grid grid-cols-[36px_repeat(24,minmax(0,1fr))] gap-1 text-center text-[10px] text-zinc-400 tabular-nums'>
            <div />
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h}>{h % 3 === 0 ? h : ''}</div>
            ))}
          </div>
          {days.map((dayLabel, wd) => (
            <div
              key={wd}
              className='mb-1 grid grid-cols-[36px_repeat(24,minmax(0,1fr))] items-center gap-1'
            >
              <span className='text-[11px] text-zinc-500 dark:text-zinc-400'>
                {dayLabel}
              </span>
              {Array.from({ length: 24 }, (_, h) => {
                const cell = cellMap.get(`${wd}-${h}`) || {
                  weekday: wd,
                  hour: h,
                  visits: 0,
                  visitors: 0,
                };
                return (
                  <div
                    key={h}
                    onMouseEnter={() => setHovered(cell)}
                    onMouseLeave={() => setHovered(null)}
                    className={`h-4 rounded-[3px] transition-opacity hover:opacity-80 ${getColorClass(cell.visits)}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className='flex h-4 items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400'>
        <span>
          {hovered
            ? `${days[hovered.weekday] ?? hovered.weekday} ${String(hovered.hour).padStart(2, '0')}:00 — ${hovered.visits} visits (${hovered.visitors} visitors)`
            : ''}
        </span>
        <div className='flex items-center gap-1'>
          <span className='h-2.5 w-2.5 rounded-[2px] bg-zinc-100 dark:bg-zinc-800/70' />
          <span className='h-2.5 w-2.5 rounded-[2px] bg-emerald-200 dark:bg-emerald-900/60' />
          <span className='h-2.5 w-2.5 rounded-[2px] bg-emerald-300 dark:bg-emerald-700/70' />
          <span className='h-2.5 w-2.5 rounded-[2px] bg-emerald-500 dark:bg-emerald-500/80' />
          <span className='h-2.5 w-2.5 rounded-[2px] bg-emerald-600 dark:bg-emerald-400' />
        </div>
      </div>
    </div>
  );
};

interface MetricBarListProps {
  title: string;
  rows: MetricRow[];
  emptyLabel: string;
  activeItem?: string;
  onItemClick?: (name: string) => void;
}

export const MetricBarList = ({
  title,
  rows,
  emptyLabel,
  activeItem,
  onItemClick,
}: MetricBarListProps) => {
  const total = rows.reduce((sum, r) => sum + r.count, 0) || 1;
  const max = Math.max(1, ...rows.map(r => r.count));

  return (
    <div className='sink-card p-3.5'>
      <h4 className='mb-2.5 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400'>
        {title}
      </h4>
      {rows.length === 0 ? (
        <div className='py-6 text-center text-xs text-zinc-400'>{emptyLabel}</div>
      ) : (
        <div className='space-y-1.5'>
          {rows.slice(0, 12).map(row => {
            const pct = Math.round((row.count / total) * 100);
            const barW = Math.max(4, Math.round((row.count / max) * 100));
            const displayName = row.name || '(direct)';
            const cleanName = row.name.replace(/^\/+/, '');
            const isActive = Boolean(activeItem && cleanName === activeItem);
            return (
              <div
                key={displayName}
                onClick={() => onItemClick?.(row.name)}
                className={`group relative overflow-hidden rounded-md px-2 py-1 text-xs ${
                  isActive
                    ? 'bg-emerald-50/90 ring-1 ring-emerald-500/40 dark:bg-emerald-950/40 dark:ring-emerald-500/40'
                    : ''
                } ${
                  onItemClick ? 'cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800/70' : ''
                }`}
              >
                <div
                  className='absolute inset-y-0 left-0 bg-emerald-500/10 transition-[width] duration-200 ease-out dark:bg-emerald-400/10'
                  style={{ width: `${barW}%` }}
                />
                <div className='relative flex items-center justify-between gap-2'>
                  <span className='truncate font-medium text-zinc-800 dark:text-zinc-200'>
                    {displayName}
                  </span>
                  <span className='shrink-0 text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400'>
                    <b className='text-zinc-900 dark:text-zinc-100'>{row.count}</b>{' '}
                    <span className='opacity-70'>({pct}%)</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
