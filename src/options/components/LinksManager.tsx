import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { SinkApiClient } from '@src/services/sink-api';
import { getInstanceDomains, useAppState, useToast } from '@src/state/store';
import type {
  LinkSortOrder,
  LinkStatusFilter,
  SinkInstance,
  SinkLink,
  TagSummary,
} from '@src/types/sink';
import { copyToClipboard, downloadTextFile } from '@src/util';
import {
  buildShortUrl,
  formatRelativeTime,
  formatShortLinkCopy,
  isHttpUrl,
  isLinkExpired,
  parseCsvLine,
  toCsvCell,
} from '@src/util/url';
import { Favicon } from '@src/components/Favicon';
import { LinkComposer } from '@src/components/LinkComposer';
import {
  IconChart,
  IconCheck,
  IconClock,
  IconCopy,
  IconDownload,
  IconEdit,
  IconExternal,
  IconLock,
  IconMarkdown,
  IconPlus,
  IconQr,
  IconRefresh,
  IconSearch,
  IconShield,
  IconSpinner,
  IconTrash,
  IconUpload,
  IconX,
} from '@src/components/Icons';

interface LinksManagerProps {
  instance: SinkInstance;
  links: SinkLink[];
  availableTags: TagSummary[];
  isRefreshing: boolean;
  hasMore: boolean;
  onRefresh: () => void;
  onLoadMore: () => void;
  onSaved: (link: SinkLink) => void;
  onDeletedMany: (slugs: string[]) => void;
  onOpenQr: (text: string, label?: string) => void;
  onInspectAnalytics: (slug: string) => void;
}

export const LinksManager = ({
  instance,
  links,
  availableTags,
  isRefreshing,
  hasMore,
  onRefresh,
  onLoadMore,
  onSaved,
  onDeletedMany,
  onOpenQr,
  onInspectAnalytics,
}: LinksManagerProps) => {
  const { t, locale } = useI18n();
  const { state } = useAppState();
  const { showToast } = useToast();
  const client = useMemo(() => new SinkApiClient(instance), [instance]);
  const domains = useMemo(() => getInstanceDomains(instance), [instance]);

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<LinkStatusFilter>('all');
  const [tagFilter, setTagFilter] = useState('');
  const [domainFilter, setDomainFilter] = useState('');
  const [sort, setSort] = useState<LinkSortOrder>('newest');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<SinkLink | null>(null);
  const [duplicateUrl, setDuplicateUrl] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEditingLink(null);
    setComposerOpen(false);
  }, [instance.id]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return links
      .filter(link => {
        if (status === 'active' && isLinkExpired(link.expiration)) return false;
        if (status === 'expired' && !isLinkExpired(link.expiration)) return false;
        if (tagFilter && !(link.tags || []).includes(tagFilter)) return false;
        if (domainFilter && link.domain !== domainFilter) return false;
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
  }, [links, query, status, tagFilter, domainFilter, sort]);

  const toggleSelect = (slug: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelected(new Set(filtered.map(l => l.slug)));
  };

  const clearSelection = () => setSelected(new Set());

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
      setTimeout(() => setCopiedSlug(prev => (prev === link.slug ? null : prev)), 1500);
    });
  };

  const handleDeleteOne = async (link: SinkLink) => {
    if (!window.confirm(t('confirmDeleteLink', { slug: link.slug }))) return;
    try {
      await client.deleteLink(link.slug);
      onDeletedMany([link.slug]);
      setSelected(prev => {
        const next = new Set(prev);
        next.delete(link.slug);
        return next;
      });
      showToast(t('deletedToast'), 'success');
    } catch {
      showToast(t('errUnknown'), 'error');
    }
  };

  const handleBatchDelete = async () => {
    const slugs = Array.from(selected);
    if (!slugs.length) return;
    if (!window.confirm(t('confirmBatchDelete', { count: slugs.length }))) return;
    const deleted: string[] = [];
    for (const slug of slugs) {
      try {
        await client.deleteLink(slug);
        deleted.push(slug);
      } catch {
        // continue deleting remaining
      }
    }
    if (deleted.length > 0) {
      onDeletedMany(deleted);
      showToast(t('deletedToast'), 'success');
    }
    clearSelection();
  };

  const handleCopySelectedMd = () => {
    const chosen = links.filter(l => selected.has(l.slug));
    const md = chosen
      .map(l => {
        const shortUrl = buildShortUrl(instance.url, l.slug, l.domain);
        const label = (l.title || l.comment || l.slug).replace(/[\[\]]/g, '');
        return `- [${label}](${shortUrl})`;
      })
      .join('\n');
    copyToClipboard(md, () => showToast(t('copied'), 'success'));
  };

  const handleExport = (format: 'json' | 'csv' | 'md') => {
    const target = selected.size > 0 ? links.filter(l => selected.has(l.slug)) : filtered;
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'json') {
      const payload = {
        version: '2.0',
        exportedAt: new Date().toISOString(),
        instance: instance.url,
        count: target.length,
        links: target,
      };
      downloadTextFile(
        JSON.stringify(payload, null, 2),
        `sink-links-${stamp}.json`,
        'application/json'
      );
    } else if (format === 'csv') {
      const header = ['slug', 'short_url', 'url', 'domain', 'tags', 'comment', 'expiration'].join(',');
      const rows = target.map(l =>
        [
          toCsvCell(l.slug),
          toCsvCell(buildShortUrl(instance.url, l.slug, l.domain)),
          toCsvCell(l.url),
          toCsvCell(l.domain || ''),
          toCsvCell((l.tags || []).join(';')),
          toCsvCell(l.comment || ''),
          toCsvCell(l.expiration || ''),
        ].join(',')
      );
      downloadTextFile(
        [header, ...rows].join('\n'),
        `sink-links-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
    } else {
      const lines = target.map(
        l =>
          `- [${(l.title || l.slug).replace(/[\[\]]/g, '')}](${buildShortUrl(instance.url, l.slug, l.domain)}) — ${l.url}`
      );
      downloadTextFile(lines.join('\n'), `sink-links-${stamp}.md`, 'text/markdown');
    }
    setExportOpen(false);
  };

  const handleImportFile = async (file: File) => {
    setImporting(true);
    setImportProgress('Parsing...');
    let items: { url: string; slug?: string; domain?: string; tags?: string[]; comment?: string }[] = [];

    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('{') || text.trim().startsWith('[')) {
        const parsed = JSON.parse(text);
        const rawList = Array.isArray(parsed) ? parsed : Array.isArray(parsed.links) ? parsed.links : [];
        items = rawList
          .filter((r: Record<string, unknown>) => typeof r?.url === 'string' && isHttpUrl(r.url))
          .map((r: Record<string, unknown>) => ({
            url: String(r.url),
            slug: typeof r.slug === 'string' ? r.slug : undefined,
            domain: typeof r.domain === 'string' ? r.domain : undefined,
            tags: Array.isArray(r.tags) ? r.tags.map(String) : undefined,
            comment: typeof r.comment === 'string' ? r.comment : undefined,
          }));
      } else {
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        if (lines.length > 1) {
          const headers = parseCsvLine(lines[0]).map(h => h.trim().toLowerCase());
          const urlIdx = headers.indexOf('url');
          const slugIdx = headers.indexOf('slug');
          const domainIdx = headers.indexOf('domain');
          const tagsIdx = headers.indexOf('tags');
          const commentIdx = headers.indexOf('comment');

          for (let i = 1; i < lines.length; i += 1) {
            const cols = parseCsvLine(lines[i]);
            const rawUrl = urlIdx >= 0 ? cols[urlIdx]?.trim() : '';
            if (!isHttpUrl(rawUrl)) continue;
            items.push({
              url: rawUrl,
              slug: slugIdx >= 0 ? cols[slugIdx]?.trim() || undefined : undefined,
              domain: domainIdx >= 0 ? cols[domainIdx]?.trim() || undefined : undefined,
              tags:
                tagsIdx >= 0 && cols[tagsIdx]?.trim()
                  ? cols[tagsIdx]
                      .split(/[;|]/)
                      .map(s => s.trim())
                      .filter(Boolean)
                  : undefined,
              comment: commentIdx >= 0 ? cols[commentIdx]?.trim() || undefined : undefined,
            });
          }
        }
      }

      let created = 0;
      let skipped = 0;
      let failed = 0;

      for (let i = 0; i < items.length; i += 1) {
        setImportProgress(`${i + 1} / ${items.length}`);
        try {
          const saved = await client.createLink(items[i]);
          onSaved(saved);
          created += 1;
        } catch (err) {
          if (err && typeof err === 'object' && 'code' in err && err.code === 'conflict') {
            skipped += 1;
          } else {
            failed += 1;
          }
        }
      }

      showToast(t('importResult', { created, skipped, failed }), created > 0 ? 'success' : 'info', 4000);
      setImportOpen(false);
    } catch {
      showToast(t('errUnknown'), 'error');
    } finally {
      setImporting(false);
      setImportProgress('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className='space-y-4'>
      {/* Toolbar */}
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div>
          <h1 className='text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
            {t('navLinks')}
          </h1>
          <p className='text-xs text-zinc-500 tabular-nums dark:text-zinc-400'>
            {filtered.length} / {links.length}
          </p>
        </div>
        <div className='flex items-center gap-2'>
          <button
            type='button'
            onClick={() => setImportOpen(true)}
            className='sink-btn-secondary'
          >
            <IconUpload className='h-3.5 w-3.5' />
            {t('importBtn')}
          </button>
          <div className='relative'>
            <button
              type='button'
              onClick={() => setExportOpen(v => !v)}
              className='sink-btn-secondary'
            >
              <IconDownload className='h-3.5 w-3.5' />
              {t('exportBtn')}
            </button>
            {exportOpen && (
              <div className='absolute right-0 top-full z-40 mt-1 w-40 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900'>
                <button
                  type='button'
                  onClick={() => handleExport('json')}
                  className='block w-full rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800'
                >
                  {t('exportJson')}
                </button>
                <button
                  type='button'
                  onClick={() => handleExport('csv')}
                  className='block w-full rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800'
                >
                  {t('exportCsv')}
                </button>
                <button
                  type='button'
                  onClick={() => handleExport('md')}
                  className='block w-full rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800'
                >
                  {t('exportMd')}
                </button>
              </div>
            )}
          </div>
          <button
            type='button'
            onClick={onRefresh}
            disabled={isRefreshing}
            className='sink-btn-secondary'
          >
            <IconRefresh className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            {t('refresh')}
          </button>
          <button
            type='button'
            onClick={() => {
              setEditingLink(null);
              setDuplicateUrl('');
              setComposerOpen(true);
            }}
            className='sink-btn-primary text-xs'
          >
            <IconPlus className='h-3.5 w-3.5' />
            {t('newLink')}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className='sink-card flex flex-wrap items-center gap-2 p-3'>
        <div className='relative min-w-[220px] flex-1'>
          <IconSearch className='pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-zinc-400' />
          <input
            type='text'
            value={query}
            onInput={e => setQuery((e.target as HTMLInputElement).value)}
            placeholder={t('searchPlaceholder')}
            className='sink-input pl-8 text-xs'
          />
        </div>
        <select
          value={status}
          onChange={e => setStatus((e.target as HTMLSelectElement).value as LinkStatusFilter)}
          className='sink-input w-auto text-xs'
        >
          <option value='all'>{t('statusAll')}</option>
          <option value='active'>{t('statusActive')}</option>
          <option value='expired'>{t('statusExpired')}</option>
        </select>
        {availableTags.length > 0 && (
          <select
            value={tagFilter}
            onChange={e => setTagFilter((e.target as HTMLSelectElement).value)}
            className='sink-input w-auto text-xs'
          >
            <option value=''>{t('filterByTag')}</option>
            {availableTags.map(tg => (
              <option key={tg.name} value={tg.name}>
                #{tg.name} ({tg.count})
              </option>
            ))}
          </select>
        )}
        {domains.length > 0 && (
          <select
            value={domainFilter}
            onChange={e => setDomainFilter((e.target as HTMLSelectElement).value)}
            className='sink-input w-auto text-xs'
          >
            <option value=''>{t('filterByDomain')}</option>
            {domains.map(d => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        )}
        <select
          value={sort}
          onChange={e => setSort((e.target as HTMLSelectElement).value as LinkSortOrder)}
          className='sink-input w-auto text-xs'
        >
          <option value='newest'>{t('sortNewest')}</option>
          <option value='oldest'>{t('sortOldest')}</option>
          <option value='az'>{t('sortAZ')}</option>
          <option value='za'>{t('sortZA')}</option>
          <option value='slugLength'>{t('sortLength')}</option>
        </select>
      </div>

      {/* Multi-select Bar */}
      {selected.size > 0 && (
        <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs dark:border-emerald-800/70 dark:bg-emerald-950/35'>
          <span className='font-medium text-emerald-900 tabular-nums dark:text-emerald-200'>
            {t('selectedCount', { count: selected.size })}
          </span>
          <div className='flex items-center gap-2'>
            <button type='button' onClick={selectAllVisible} className='sink-btn-secondary py-1 text-[11px]'>
              {t('selectAll')}
            </button>
            <button type='button' onClick={handleCopySelectedMd} className='sink-btn-secondary py-1 text-[11px]'>
              <IconMarkdown className='h-3.5 w-3.5' />
              {t('copySelectedMd')}
            </button>
            <button
              type='button'
              onClick={handleBatchDelete}
              className='inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-500'
            >
              <IconTrash className='h-3 w-3' />
              {t('batchDelete')}
            </button>
            <button type='button' onClick={clearSelection} className='sink-btn-ghost p-1'>
              <IconX className='h-3.5 w-3.5' />
            </button>
          </div>
        </div>
      )}

      {/* Grid of Links */}
      {filtered.length === 0 ? (
        <div className='sink-card py-16 text-center'>
          <p className='text-sm font-medium text-zinc-700 dark:text-zinc-300'>
            {t('noLinksTitle')}
          </p>
          <p className='mt-1 text-xs text-zinc-400'>{t('noLinksDesc')}</p>
        </div>
      ) : (
        <div className='grid grid-cols-1 gap-3 md:grid-cols-2'>
          {filtered.map(link => {
            const shortUrl = buildShortUrl(instance.url, link.slug, link.domain);
            const expired = isLinkExpired(link.expiration);
            const isChecked = selected.has(link.slug);

            return (
              <div
                key={link.id || link.slug}
                className={`sink-card flex flex-col justify-between p-3.5 transition-colors ${
                  isChecked
                    ? 'border-emerald-400 ring-1 ring-emerald-400/30 dark:border-emerald-600'
                    : 'hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <div className='flex items-start gap-2.5'>
                  <input
                    type='checkbox'
                    checked={isChecked}
                    onChange={() => toggleSelect(link.slug)}
                    className='mt-2 rounded accent-emerald-600'
                  />
                  <Favicon url={link.url} size='lg' />
                  <div className='min-w-0 flex-1'>
                    <div className='flex items-center gap-1.5'>
                      <button
                        type='button'
                        onClick={() => handleCopy(link, 'url')}
                        className='truncate font-mono text-sm font-semibold text-zinc-900 hover:text-emerald-600 dark:text-zinc-100 dark:hover:text-emerald-400'
                      >
                        {link.domain ? `${link.domain}/${link.slug}` : `/${link.slug}`}
                      </button>
                      <span className='ml-auto shrink-0 text-[11px] text-zinc-400 tabular-nums'>
                        {formatRelativeTime(link.createdAt, locale)}
                      </span>
                    </div>
                    <p className='mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400'>
                      {link.url}
                    </p>
                    {link.comment && (
                      <p className='mt-1 line-clamp-1 text-xs text-zinc-600 dark:text-zinc-300'>
                        {link.comment}
                      </p>
                    )}
                    <div className='mt-2 flex flex-wrap items-center gap-1'>
                      {expired && (
                        <span className='inline-flex items-center gap-0.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300'>
                          <IconClock className='h-2.5 w-2.5' />
                          {t('expiredBadge')}
                        </span>
                      )}
                      {link.password && (
                        <span className='inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'>
                          <IconLock className='h-2.5 w-2.5' />
                          {t('protectedBadge')}
                        </span>
                      )}
                      {link.cloaking && (
                        <span className='inline-flex items-center gap-0.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'>
                          <IconShield className='h-2.5 w-2.5' />
                          {t('cloakedBadge')}
                        </span>
                      )}
                      {(link.tags || []).map(tg => (
                        <button
                          key={tg}
                          type='button'
                          onClick={() => setTagFilter(tg)}
                          className='rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                        >
                          #{tg}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className='mt-3 flex items-center justify-between border-t border-zinc-100 pt-2 dark:border-zinc-800'>
                  <div className='flex items-center gap-1'>
                    <button
                      type='button'
                      onClick={() => handleCopy(link, 'url')}
                      className='sink-btn-ghost p-1.5'
                      title={t('copyUrl')}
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
                      className='sink-btn-ghost p-1.5'
                      title={t('copyMarkdown')}
                    >
                      <IconMarkdown className='h-3.5 w-3.5' />
                    </button>
                    <button
                      type='button'
                      onClick={() => onOpenQr(shortUrl, link.slug)}
                      className='sink-btn-ghost p-1.5'
                      title={t('qrCode')}
                    >
                      <IconQr className='h-3.5 w-3.5' />
                    </button>
                    <a
                      href={shortUrl}
                      target='_blank'
                      rel='noreferrer'
                      className='sink-btn-ghost p-1.5'
                      title={t('open')}
                    >
                      <IconExternal className='h-3.5 w-3.5' />
                    </a>
                  </div>
                  <div className='flex items-center gap-1'>
                    <button
                      type='button'
                      onClick={() => onInspectAnalytics(link.slug)}
                      className='sink-btn-ghost p-1.5'
                      title={t('analyticsToggle')}
                    >
                      <IconChart className='h-3.5 w-3.5' />
                    </button>
                    <button
                      type='button'
                      onClick={() => {
                        setEditingLink(null);
                        setDuplicateUrl(link.url);
                        setComposerOpen(true);
                      }}
                      className='sink-btn-ghost px-1.5 py-1 text-[11px]'
                      title={t('duplicate')}
                    >
                      {t('duplicate')}
                    </button>
                    <button
                      type='button'
                      onClick={() => {
                        setEditingLink(link);
                        setDuplicateUrl('');
                        setComposerOpen(true);
                      }}
                      className='sink-btn-ghost p-1.5'
                      title={t('edit')}
                    >
                      <IconEdit className='h-3.5 w-3.5' />
                    </button>
                    <button
                      type='button'
                      onClick={() => handleDeleteOne(link)}
                      className='sink-btn-ghost p-1.5 hover:text-red-600 dark:hover:text-red-400'
                      title={t('delete')}
                    >
                      <IconTrash className='h-3.5 w-3.5' />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasMore && (
        <div className='flex justify-center pt-2'>
          <button
            type='button'
            onClick={onLoadMore}
            disabled={isRefreshing}
            className='sink-btn-secondary px-6 py-2'
          >
            {isRefreshing && <IconSpinner className='h-3.5 w-3.5 animate-spin' />}
            {t('loadMore')}
          </button>
        </div>
      )}

      {/* Create / Edit Link Modal */}
      {composerOpen && (
        <div
          className='fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]'
          onClick={() => setComposerOpen(false)}
        >
          <div
            className='my-auto w-full max-w-[540px] rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900'
            onClick={e => e.stopPropagation()}
          >
            <div className='mb-3 flex items-center justify-between'>
              <h3 className='text-sm font-semibold text-zinc-900 dark:text-zinc-100'>
                {editingLink ? `${t('edit')} /${editingLink.slug}` : t('newLink')}
              </h3>
              <button
                type='button'
                onClick={() => setComposerOpen(false)}
                className='sink-btn-ghost'
              >
                <IconX className='h-4 w-4' />
              </button>
            </div>
            <LinkComposer
              instance={instance}
              existingLinks={links}
              availableTags={availableTags}
              initialUrl={duplicateUrl}
              editingLink={editingLink}
              compact={false}
              onSaved={saved => {
                onSaved(saved);
                setComposerOpen(false);
              }}
              onCancelEdit={() => setComposerOpen(false)}
              onOpenQr={onOpenQr}
            />
          </div>
        </div>
      )}

      {/* Import Modal */}
      {importOpen && (
        <div
          className='fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]'
          onClick={() => !importing && setImportOpen(false)}
        >
          <div
            className='w-full max-w-[420px] rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900'
            onClick={e => e.stopPropagation()}
          >
            <div className='mb-2 flex items-center justify-between'>
              <h3 className='text-sm font-semibold'>{t('importTitle')}</h3>
              <button
                type='button'
                disabled={importing}
                onClick={() => setImportOpen(false)}
                className='sink-btn-ghost'
              >
                <IconX className='h-4 w-4' />
              </button>
            </div>
            <p className='mb-4 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400'>
              {t('importHint')}
            </p>
            <input
              ref={fileInputRef}
              type='file'
              accept='.json,.csv,application/json,text/csv'
              disabled={importing}
              onChange={e => {
                const file = (e.target as HTMLInputElement).files?.[0];
                if (file) handleImportFile(file);
              }}
              className='block w-full text-xs text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-zinc-800 dark:text-zinc-300 dark:file:bg-emerald-600'
            />
            {importing && (
              <div className='mt-3 flex items-center gap-2 text-xs text-emerald-600'>
                <IconSpinner className='h-3.5 w-3.5 animate-spin' />
                <span>{importProgress}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
