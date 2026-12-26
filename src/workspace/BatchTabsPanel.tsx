import { useEffect, useMemo, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { SinkApiClient } from '@src/services/sink-api';
import { useToast } from '@src/state/store';
import type { SinkInstance, SinkLink } from '@src/types/sink';
import { copyToClipboard, downloadTextFile } from '@src/util';
import { BrowserTab, queryTabs } from '@src/util/browser';
import {
  buildShortUrl,
  cleanTrackingParams,
  isHttpUrl,
  toCsvCell,
} from '@src/util/url';
import { Favicon } from '@src/components/Favicon';
import {
  IconCheck,
  IconCopy,
  IconDownload,
  IconLayers,
  IconMarkdown,
  IconRefresh,
  IconSpinner,
} from '@src/components/Icons';

interface BatchTabsPanelProps {
  instance: SinkInstance;
  onBatchCreated: (links: SinkLink[]) => void;
}

interface BatchResultItem {
  tabId: number;
  title: string;
  originalUrl: string;
  shortUrl?: string;
  error?: string;
}

export const BatchTabsPanel = ({
  instance,
  onBatchCreated,
}: BatchTabsPanelProps) => {
  const { t } = useI18n();
  const { showToast } = useToast();
  const client = useMemo(() => new SinkApiClient(instance), [instance]);

  const [tabs, setTabs] = useState<BrowserTab[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [cleanTracking, setCleanTracking] = useState(true);
  const [sharedTags, setSharedTags] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [results, setResults] = useState<BatchResultItem[]>([]);

  const loadTabs = async () => {
    const allTabs = await queryTabs({ currentWindow: true });
    const httpTabs = allTabs.filter(tab => tab.id !== undefined && isHttpUrl(tab.url || ''));
    setTabs(httpTabs);
    setSelectedIds(new Set(httpTabs.map(tab => tab.id as number)));
  };

  useEffect(() => {
    loadTabs();
  }, []);

  const toggleTab = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedIds(new Set(tabs.map(tab => tab.id as number)));
  };

  const invertSelection = () => {
    setSelectedIds(prev => {
      const next = new Set<number>();
      for (const tab of tabs) {
        if (tab.id !== undefined && !prev.has(tab.id)) {
          next.add(tab.id);
        }
      }
      return next;
    });
  };

  const handleRun = async () => {
    const chosen = tabs.filter(tab => tab.id !== undefined && selectedIds.has(tab.id));
    if (chosen.length === 0) return;

    const tags = sharedTags
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);

    setRunning(true);
    setResults([]);
    setProgress({ done: 0, total: chosen.length });

    const out: BatchResultItem[] = [];
    const createdLinks: SinkLink[] = [];
    let okCount = 0;
    let failCount = 0;

    for (let i = 0; i < chosen.length; i += 1) {
      const tab = chosen[i];
      const rawUrl = tab.url || '';
      const targetUrl = cleanTracking ? cleanTrackingParams(rawUrl).cleaned : rawUrl;

      try {
        const link = await client.createLink({
          url: targetUrl,
          tags: tags.length > 0 ? tags : undefined,
          comment: tab.title ? tab.title.slice(0, 120) : undefined,
        });
        createdLinks.push(link);
        okCount += 1;
        out.push({
          tabId: tab.id as number,
          title: tab.title || targetUrl,
          originalUrl: targetUrl,
          shortUrl: buildShortUrl(instance.url, link.slug, link.domain),
        });
      } catch (err) {
        failCount += 1;
        out.push({
          tabId: tab.id as number,
          title: tab.title || targetUrl,
          originalUrl: targetUrl,
          error: err instanceof Error ? err.message : t('errUnknown'),
        });
      }

      setProgress({ done: i + 1, total: chosen.length });
      setResults([...out]);
    }

    if (createdLinks.length > 0) {
      onBatchCreated(createdLinks);
    }
    setRunning(false);
    showToast(t('batchDone', { ok: okCount, failed: failCount }), okCount > 0 ? 'success' : 'error');
  };

  const successResults = results.filter(r => Boolean(r.shortUrl));

  const handleCopyMd = () => {
    const text = successResults
      .map(r => `- [${r.title.replace(/[\[\]]/g, '')}](${r.shortUrl})`)
      .join('\n');
    copyToClipboard(text, () => showToast(t('copied'), 'success'));
  };

  const handleCopyUrls = () => {
    const text = successResults.map(r => r.shortUrl).join('\n');
    copyToClipboard(text, () => showToast(t('copied'), 'success'));
  };

  const handleDownloadCsv = () => {
    const rows = [
      ['title', 'original_url', 'short_url'].join(','),
      ...successResults.map(r =>
        [toCsvCell(r.title), toCsvCell(r.originalUrl), toCsvCell(r.shortUrl)].join(',')
      ),
    ];
    downloadTextFile(rows.join('\n'), 'sink-batch-tabs.csv', 'text/csv;charset=utf-8');
  };

  return (
    <div className='space-y-3'>
      <div className='flex items-start justify-between gap-2'>
        <div>
          <h3 className='flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100'>
            <IconLayers className='h-3.5 w-3.5 text-emerald-600' />
            {t('batchTitle')}
          </h3>
          <p className='mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400'>
            {t('batchDesc')}
          </p>
        </div>
        <button
          type='button'
          onClick={loadTabs}
          className='sink-btn-ghost p-1'
          title={t('refresh')}
        >
          <IconRefresh className='h-3.5 w-3.5' />
        </button>
      </div>

      {/* Controls */}
      <div className='sink-card space-y-2 p-2.5'>
        <div className='flex items-center justify-between text-[11px]'>
          <label className='flex cursor-pointer items-center gap-1.5 text-zinc-700 dark:text-zinc-300'>
            <input
              type='checkbox'
              checked={cleanTracking}
              onChange={e => setCleanTracking((e.target as HTMLInputElement).checked)}
              className='rounded accent-emerald-600'
            />
            {t('batchCleanTracking')}
          </label>
          <div className='flex items-center gap-2'>
            <button
              type='button'
              onClick={selectAll}
              className='font-medium text-emerald-600 hover:underline dark:text-emerald-400'
            >
              {t('selectAll')}
            </button>
            <button
              type='button'
              onClick={invertSelection}
              className='font-medium text-zinc-500 hover:underline dark:text-zinc-400'
            >
              {t('invertSelection')}
            </button>
          </div>
        </div>
        <input
          type='text'
          value={sharedTags}
          onInput={e => setSharedTags((e.target as HTMLInputElement).value)}
          placeholder={`${t('batchSharedTags')} (e.g. research, reading)`}
          className='sink-input py-1 text-xs'
        />
      </div>

      {/* Tabs Checklist */}
      {tabs.length === 0 ? (
        <div className='rounded-xl border border-dashed border-zinc-200 py-8 text-center text-xs text-zinc-400 dark:border-zinc-800'>
          {t('batchNoTabs')}
        </div>
      ) : (
        <div className='max-h-[240px] space-y-1.5 overflow-y-auto pr-0.5'>
          {tabs.map(tab => {
            const id = tab.id as number;
            const checked = selectedIds.has(id);
            const result = results.find(r => r.tabId === id);
            return (
              <label
                key={id}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-xs transition-colors ${
                  checked
                    ? 'border-emerald-300/80 bg-emerald-50/40 dark:border-emerald-800/60 dark:bg-emerald-950/20'
                    : 'border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/50'
                }`}
              >
                <input
                  type='checkbox'
                  checked={checked}
                  onChange={() => toggleTab(id)}
                  className='rounded accent-emerald-600'
                />
                <Favicon url={tab.url || ''} size='sm' />
                <div className='min-w-0 flex-1'>
                  <div className='truncate font-medium text-zinc-800 dark:text-zinc-200'>
                    {tab.title || tab.url}
                  </div>
                  <div className='truncate font-mono text-[10px] text-zinc-400'>
                    {result?.shortUrl ? (
                      <span className='font-semibold text-emerald-600 dark:text-emerald-400'>
                        {result.shortUrl}
                      </span>
                    ) : result?.error ? (
                      <span className='text-red-500'>{result.error}</span>
                    ) : (
                      tab.url
                    )}
                  </div>
                </div>
                {result?.shortUrl && (
                  <IconCheck className='h-3.5 w-3.5 shrink-0 text-emerald-600' />
                )}
              </label>
            );
          })}
        </div>
      )}

      {/* Submit */}
      <button
        type='button'
        disabled={running || selectedIds.size === 0}
        onClick={handleRun}
        className='sink-btn-primary w-full py-2 font-semibold'
      >
        {running && <IconSpinner className='h-4 w-4 animate-spin' />}
        {running
          ? t('batchProcessing', { done: progress.done, total: progress.total })
          : t('batchStart', { count: selectedIds.size })}
      </button>

      {/* Export Bar */}
      {successResults.length > 0 && (
        <div className='grid grid-cols-3 gap-1.5'>
          <button type='button' onClick={handleCopyMd} className='sink-btn-secondary py-1.5 text-[11px]'>
            <IconMarkdown className='h-3.5 w-3.5' />
            Markdown
          </button>
          <button type='button' onClick={handleCopyUrls} className='sink-btn-secondary py-1.5 text-[11px]'>
            <IconCopy className='h-3.5 w-3.5' />
            URLs
          </button>
          <button type='button' onClick={handleDownloadCsv} className='sink-btn-secondary py-1.5 text-[11px]'>
            <IconDownload className='h-3.5 w-3.5' />
            CSV
          </button>
        </div>
      )}
    </div>
  );
};
