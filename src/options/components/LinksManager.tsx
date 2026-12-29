import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { computeRangeTimestamps, SinkApiClient } from '@src/services/sink-api';
import { getInstanceDomains, useAppState, useToast } from '@src/state/store';
import type {
  LinkSortOrder,
  LinksViewMode,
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
import { useAnimatedPresence } from '@src/components/AnimatedCollapse';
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
  IconGrid,
  IconLock,
  IconMarkdown,
  IconPin,
  IconPlus,
  IconQr,
  IconRefresh,
  IconSearch,
  IconShield,
  IconSpinner,
  IconTable,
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

type StatusPreset = 'all' | 'active' | 'expired' | 'protected';
type TimeFilter = 'all' | '7d' | '30d';

function isProtectedLink(link: SinkLink): boolean {
  return Boolean(link.password || link.cloaking || link.proxy || link.unsafe);
}

function parseSearchQuery(raw: string): {
  tagTokens: string[];
  domainTokens: string[];
  freeTerms: string[];
} {
  const tagTokens: string[] = [];
  const domainTokens: string[] = [];
  const freeTerms: string[] = [];

  for (const part of raw.trim().toLowerCase().split(/\s+/).filter(Boolean)) {
    if (part.startsWith('tag:') && part.length > 4) {
      tagTokens.push(part.slice(4));
    } else if (part.startsWith('domain:') && part.length > 7) {
      domainTokens.push(part.slice(7));
    } else {
      freeTerms.push(part);
    }
  }
  return { tagTokens, domainTokens, freeTerms };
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
  const domains = useMemo(() => getInstanceDomains(instance), [instance]);

  const viewMode: LinksViewMode = state.preferences.linksViewMode || 'table';
  const pinnedList = state.preferences.pinnedSlugsByInstance?.[instance.id] || [];
  const pinnedSet = useMemo(() => new Set(pinnedList), [pinnedList]);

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

  const [query, setQuery] = useState('');
  const [statusPreset, setStatusPreset] = useState<StatusPreset>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [onlyPassword, setOnlyPassword] = useState(false);
  const [onlyExpiration, setOnlyExpiration] = useState(false);
  const [onlyComment, setOnlyComment] = useState(false);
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
  const composerPresence = useAnimatedPresence(composerOpen, 160);
  const importPresence = useAnimatedPresence(importOpen, 160);
  const [visitsBySlug, setVisitsBySlug] = useState<Record<string, number> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const composerBackdropMouseDownRef = useRef<EventTarget | null>(null);
  const importBackdropMouseDownRef = useRef<EventTarget | null>(null);

  const fetchVisits = useCallback(async () => {
    try {
      const { startAt, endAt } = computeRangeTimestamps('last90d');
      const rows = await client.getMetrics({
        type: 'slug',
        startAt,
        endAt,
        limit: 200,
      });
      const next: Record<string, number> = {};
      for (const row of rows) {
        const cleanSlug = row.name.replace(/^\/+/, '');
        if (cleanSlug) {
          next[cleanSlug] = (next[cleanSlug] || 0) + row.count;
        }
      }
      setVisitsBySlug(next);
    } catch {
      setVisitsBySlug(null);
    }
  }, [client]);

  useEffect(() => {
    setEditingLink(null);
    setComposerOpen(false);
    setSelected(new Set());
    void fetchVisits();
  }, [instance.id, fetchVisits]);

  // Global `/` shortcut to focus search input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (composerOpen || importOpen) return;
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName;
      if (
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [composerOpen, importOpen]);

  useEffect(() => {
    if (!exportOpen) return;
    const onClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [exportOpen]);

  useEffect(() => {
    if (!composerOpen && !importOpen && !exportOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (exportOpen) {
        setExportOpen(false);
      } else if (composerOpen) {
        setComposerOpen(false);
      } else if (importOpen && !importing) {
        setImportOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [composerOpen, importOpen, exportOpen, importing]);

  const summaryCounts = useMemo(() => {
    let active = 0;
    let expired = 0;
    let protectedCount = 0;
    for (const link of links) {
      if (isLinkExpired(link.expiration)) expired += 1;
      else active += 1;
      if (isProtectedLink(link)) protectedCount += 1;
    }
    return {
      all: links.length,
      active,
      expired,
      protected: protectedCount,
    };
  }, [links]);

  const effectiveTags = useMemo<TagSummary[]>(() => {
    if (availableTags.length > 0) return availableTags;
    const counts = new Map<string, number>();
    for (const link of links) {
      for (const tg of link.tags || []) {
        counts.set(tg, (counts.get(tg) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [availableTags, links]);

  const filtered = useMemo(() => {
    const { tagTokens, domainTokens, freeTerms } = parseSearchQuery(query);
    const nowSec = Math.floor(Date.now() / 1000);
    const cutoffSec =
      timeFilter === '7d'
        ? nowSec - 7 * 86400
        : timeFilter === '30d'
          ? nowSec - 30 * 86400
          : 0;

    return links
      .filter(link => {
        if (statusPreset === 'active' && isLinkExpired(link.expiration)) return false;
        if (statusPreset === 'expired' && !isLinkExpired(link.expiration)) return false;
        if (statusPreset === 'protected' && !isProtectedLink(link)) return false;

        if (cutoffSec > 0) {
          const tsSec = link.createdAt > 1e12 ? Math.floor(link.createdAt / 1000) : link.createdAt;
          if ((tsSec || 0) < cutoffSec) return false;
        }

        if (onlyPassword && !link.password) return false;
        if (onlyExpiration && !link.expiration) return false;
        if (onlyComment && !link.comment?.trim()) return false;

        if (tagFilter && !(link.tags || []).includes(tagFilter)) return false;
        if (domainFilter && link.domain !== domainFilter) return false;

        if (tagTokens.length > 0) {
          const linkTags = (link.tags || []).map(tg => tg.toLowerCase());
          if (!tagTokens.every(tok => linkTags.some(tg => tg.includes(tok)))) {
            return false;
          }
        }
        if (domainTokens.length > 0) {
          const d = (link.domain || instance.url).toLowerCase();
          if (!domainTokens.every(tok => d.includes(tok))) {
            return false;
          }
        }

        if (freeTerms.length === 0) return true;
        const haystack = [
          link.slug,
          link.url,
          link.title || '',
          link.comment || '',
          link.domain || '',
          ...(link.tags || []),
        ]
          .join(' ')
          .toLowerCase();
        return freeTerms.every(term => haystack.includes(term));
      })
      .sort((a, b) => {
        const ap = pinnedSet.has(a.slug) ? 1 : 0;
        const bp = pinnedSet.has(b.slug) ? 1 : 0;
        if (ap !== bp) return bp - ap;
        switch (sort) {
          case 'oldest':
            return (a.createdAt || 0) - (b.createdAt || 0);
          case 'mostVisited': {
            const va = visitsBySlug?.[a.slug] ?? 0;
            const vb = visitsBySlug?.[b.slug] ?? 0;
            return vb - va || (b.createdAt || 0) - (a.createdAt || 0);
          }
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
  }, [
    links,
    query,
    statusPreset,
    timeFilter,
    onlyPassword,
    onlyExpiration,
    onlyComment,
    tagFilter,
    domainFilter,
    sort,
    visitsBySlug,
    instance.url,
    pinnedSet,
  ]);

  const hasActiveFilters = Boolean(
    query.trim() ||
      statusPreset !== 'all' ||
      timeFilter !== 'all' ||
      onlyPassword ||
      onlyExpiration ||
      onlyComment ||
      tagFilter ||
      domainFilter
  );

  const resetAllFilters = () => {
    setQuery('');
    setStatusPreset('all');
    setTimeFilter('all');
    setOnlyPassword(false);
    setOnlyExpiration(false);
    setOnlyComment(false);
    setTagFilter('');
    setDomainFilter('');
  };

  const allVisibleSelected =
    filtered.length > 0 && filtered.every(l => selected.has(l.slug));

  const toggleSelect = (slug: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map(l => l.slug)));
    }
  };

  const clearSelection = () => setSelected(new Set());

  const handleViewMode = (mode: LinksViewMode) => {
    if (mode === viewMode) return;
    void updatePreferences({ linksViewMode: mode });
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

  const summaryCards: {
    id: StatusPreset;
    label: string;
    count: number;
    valueCls: string;
    dotCls: string;
  }[] = [
    {
      id: 'all',
      label: t('statusAll'),
      count: summaryCounts.all,
      valueCls: 'text-zinc-900 dark:text-zinc-100',
      dotCls: 'bg-zinc-400',
    },
    {
      id: 'active',
      label: t('statusActive'),
      count: summaryCounts.active,
      valueCls: 'text-emerald-600 dark:text-emerald-400',
      dotCls: 'bg-emerald-500',
    },
    {
      id: 'expired',
      label: t('statusExpired'),
      count: summaryCounts.expired,
      valueCls: 'text-rose-600 dark:text-rose-400',
      dotCls: 'bg-rose-500',
    },
    {
      id: 'protected',
      label: t('statusProtected'),
      count: summaryCounts.protected,
      valueCls: 'text-amber-600 dark:text-amber-400',
      dotCls: 'bg-amber-500',
    },
  ];

  const renderVisitValue = (slug: string) => {
    if (visitsBySlug === null) return '—';
    return (visitsBySlug[slug] ?? 0).toLocaleString();
  };

  return (
    <div className='space-y-4'>
      {/* Header Toolbar */}
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div>
          <h1 className='text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
            {t('navLinks')}
          </h1>
          <p className='text-xs text-zinc-500 tabular-nums dark:text-zinc-400'>
            {filtered.length} / {links.length}
          </p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <button
            type='button'
            onClick={() => setImportOpen(true)}
            className='sink-btn-secondary'
          >
            <IconUpload className='h-3.5 w-3.5' />
            {t('importBtn')}
          </button>
          <div className='relative' ref={exportMenuRef}>
            <button
              type='button'
              onClick={() => setExportOpen(v => !v)}
              className='sink-btn-secondary'
            >
              <IconDownload className='h-3.5 w-3.5' />
              {t('exportBtn')}
            </button>
            {exportOpen && (
              <div className='sink-popover-in origin-top-right absolute right-0 top-full z-40 mt-1 w-40 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900'>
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
            onClick={() => {
              onRefresh();
              void fetchVisits();
            }}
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

      {/* 4 Clickable Summary Filter Cards */}
      <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
        {summaryCards.map(card => {
          const active = statusPreset === card.id;
          return (
            <button
              key={card.id}
              type='button'
              onClick={() =>
                setStatusPreset(prev =>
                  prev === card.id && card.id !== 'all' ? 'all' : card.id
                )
              }
              className={`sink-card flex items-center justify-between px-3.5 py-3 text-left transition-colors duration-150 ${
                active
                  ? 'border-zinc-900 ring-1 ring-zinc-900/10 dark:border-emerald-500 dark:ring-emerald-500/20'
                  : 'hover:border-zinc-300 dark:hover:border-zinc-700'
              }`}
            >
              <div>
                <div className='flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400'>
                  <span className={`h-1.5 w-1.5 rounded-full ${card.dotCls}`} />
                  <span>{card.label}</span>
                </div>
                <div className={`mt-1 text-xl font-bold tracking-tight tabular-nums ${card.valueCls}`}>
                  {card.count.toLocaleString()}
                </div>
              </div>
              {active && (
                <span className='h-2 w-2 rounded-full bg-zinc-900 dark:bg-emerald-500' />
              )}
            </button>
          );
        })}
      </div>

      {/* Compound Search, Filter Pills & View Switcher */}
      <div className='sink-card space-y-2.5 p-3'>
        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative min-w-[230px] flex-1'>
            <IconSearch className='pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-zinc-400' />
            <input
              ref={searchInputRef}
              type='text'
              value={query}
              onInput={e => setQuery((e.target as HTMLInputElement).value)}
              placeholder={t('searchAdvancedPlaceholder')}
              className='sink-input pl-8 pr-8 text-xs'
            />
            {query ? (
              <button
                type='button'
                onClick={() => setQuery('')}
                aria-label={t('clear')}
                className='absolute right-2 top-1.5 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
              >
                <IconX className='h-3.5 w-3.5' />
              </button>
            ) : (
              <kbd className='pointer-events-none absolute right-2.5 top-1.5 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 dark:border-zinc-700 dark:bg-zinc-800'>
                /
              </kbd>
            )}
          </div>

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
            <option value='mostVisited'>{t('sortMostVisited')}</option>
            <option value='az'>{t('sortAZ')}</option>
            <option value='za'>{t('sortZA')}</option>
            <option value='slugLength'>{t('sortLength')}</option>
          </select>

          {/* Table / Card Segmented Switcher */}
          <div
            role='group'
            aria-label='View Mode'
            className='inline-flex rounded-lg border border-zinc-200 bg-zinc-100/90 p-0.5 dark:border-zinc-700 dark:bg-zinc-800/80'
          >
            <button
              type='button'
              onClick={() => handleViewMode('table')}
              aria-pressed={viewMode === 'table'}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors duration-150 ${
                viewMode === 'table'
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <IconTable className='h-3.5 w-3.5' />
              <span>{t('viewTable')}</span>
            </button>
            <button
              type='button'
              onClick={() => handleViewMode('card')}
              aria-pressed={viewMode === 'card'}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors duration-150 ${
                viewMode === 'card'
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <IconGrid className='h-3.5 w-3.5' />
              <span>{t('viewCard')}</span>
            </button>
          </div>
        </div>

        {/* Second Row: Time Pills + Feature Toggles + Clickable Tags */}
        <div className='flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-2.5 dark:border-zinc-800/80'>
          <div className='inline-flex rounded-lg bg-zinc-100 p-0.5 text-[11px] dark:bg-zinc-800/80'>
            {(
              [
                { id: 'all', label: t('timeAll') },
                { id: '7d', label: t('time7d') },
                { id: '30d', label: t('time30d') },
              ] as const
            ).map(item => (
              <button
                key={item.id}
                type='button'
                onClick={() => setTimeFilter(item.id)}
                className={`rounded-md px-2 py-0.5 font-medium transition-colors duration-150 ${
                  timeFilter === item.id
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <span className='mx-0.5 h-3.5 w-px bg-zinc-200 dark:bg-zinc-700' />

          <FilterPill
            active={onlyPassword}
            onClick={() => setOnlyPassword(v => !v)}
            label={t('filterHasPassword')}
          />
          <FilterPill
            active={onlyExpiration}
            onClick={() => setOnlyExpiration(v => !v)}
            label={t('filterHasExpiration')}
          />
          <FilterPill
            active={onlyComment}
            onClick={() => setOnlyComment(v => !v)}
            label={t('filterHasComment')}
          />

          {effectiveTags.length > 0 && (
            <>
              <span className='mx-0.5 h-3.5 w-px bg-zinc-200 dark:bg-zinc-700' />
              <div className='flex flex-wrap items-center gap-1'>
                {effectiveTags.slice(0, 10).map(tg => {
                  const active = tagFilter === tg.name;
                  return (
                    <button
                      key={tg.name}
                      type='button'
                      onClick={() =>
                        setTagFilter(prev => (prev === tg.name ? '' : tg.name))
                      }
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 ${
                        active
                          ? 'bg-zinc-900 text-white dark:bg-emerald-600'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                      }`}
                    >
                      <span>#{tg.name}</span>
                      <span className='opacity-65 tabular-nums'>{tg.count}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {hasActiveFilters && (
            <button
              type='button'
              onClick={resetAllFilters}
              className='ml-auto inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40'
            >
              <IconX className='h-3 w-3' />
              <span>{t('resetFilters')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Multi-select Bar */}
      {selected.size > 0 && (
        <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs dark:border-emerald-800/70 dark:bg-emerald-950/35'>
          <span className='font-medium text-emerald-900 tabular-nums dark:text-emerald-200'>
            {t('selectedCount', { count: selected.size })}
          </span>
          <div className='flex items-center gap-2'>
            <button
              type='button'
              onClick={toggleSelectAllVisible}
              className='sink-btn-secondary py-1 text-[11px]'
            >
              {t('selectAll')}
            </button>
            <button
              type='button'
              onClick={handleCopySelectedMd}
              className='sink-btn-secondary py-1 text-[11px]'
            >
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

      {/* Content Area: Empty | REF-002 Table View | Equal-Height Card View */}
      {filtered.length === 0 ? (
        <div className='sink-card py-16 text-center'>
          <p className='text-sm font-medium text-zinc-700 dark:text-zinc-300'>
            {t('noLinksTitle')}
          </p>
          <p className='mt-1 text-xs text-zinc-400'>{t('noLinksDesc')}</p>
          {hasActiveFilters && (
            <button
              type='button'
              onClick={resetAllFilters}
              className='sink-btn-secondary mt-3'
            >
              {t('resetFilters')}
            </button>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className='sink-card overflow-hidden'>
          <div className='overflow-x-auto'>
            <table className='w-full border-collapse text-left text-xs'>
              <thead className='border-b border-zinc-200/80 bg-zinc-50/90 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400'>
                <tr>
                  <th className='w-9 py-2.5 pl-3.5 pr-1'>
                    <input
                      type='checkbox'
                      aria-label={t('selectAll')}
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      className='rounded accent-emerald-600'
                    />
                  </th>
                  <th className='px-2.5 py-2.5'>{t('colShortLink')}</th>
                  <th className='px-2.5 py-2.5'>{t('colDestination')}</th>
                  <th className='px-2.5 py-2.5'>{t('colTagsStatus')}</th>
                  <th className='whitespace-nowrap px-2.5 py-2.5 text-right'>
                    <button
                      type='button'
                      onClick={() =>
                        setSort(prev => (prev === 'mostVisited' ? 'newest' : 'mostVisited'))
                      }
                      className='inline-flex items-center gap-0.5 hover:text-zinc-900 dark:hover:text-zinc-100'
                    >
                      <span>{t('visits')}</span>
                      {sort === 'mostVisited' && <span className='text-emerald-600'>↓</span>}
                    </button>
                  </th>
                  <th className='whitespace-nowrap px-2.5 py-2.5 text-right'>
                    <button
                      type='button'
                      onClick={() =>
                        setSort(prev => (prev === 'newest' ? 'oldest' : 'newest'))
                      }
                      className='inline-flex items-center gap-0.5 hover:text-zinc-900 dark:hover:text-zinc-100'
                    >
                      <span>{t('colCreated')}</span>
                      {sort === 'newest' && <span className='text-emerald-600'>↓</span>}
                      {sort === 'oldest' && <span className='text-emerald-600'>↑</span>}
                    </button>
                  </th>
                  <th className='py-2.5 pl-2 pr-3 text-right'>{t('actions')}</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-zinc-100 dark:divide-zinc-800/80'>
                {filtered.map(link => {
                  const shortUrl = buildShortUrl(instance.url, link.slug, link.domain);
                  const expired = isLinkExpired(link.expiration);
                  const pinned = pinnedSet.has(link.slug);
                  const isChecked = selected.has(link.slug);
                  const linkTags = link.tags || [];
                  const visibleTags = linkTags.slice(0, 3);
                  const overflowTags = linkTags.length - visibleTags.length;

                  return (
                    <tr
                      key={link.slug}
                      className={`group transition-colors ${
                        isChecked
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                          : 'hover:bg-zinc-50/85 dark:hover:bg-zinc-800/35'
                      }`}
                    >
                      <td className='py-2.5 pl-3.5 pr-1 align-middle'>
                        <input
                          type='checkbox'
                          checked={isChecked}
                          onChange={() => toggleSelect(link.slug)}
                          className='rounded accent-emerald-600'
                        />
                      </td>
                      <td className='max-w-[180px] px-2.5 py-2.5 align-middle'>
                        <div className='flex items-center gap-2'>
                          <Favicon url={link.url} size='sm' />
                          <button
                            type='button'
                            onClick={() => handleCopy(link, 'url')}
                            title={t('copyUrl')}
                            className='inline-flex min-w-0 items-center gap-1 font-mono text-xs font-semibold text-zinc-900 transition-colors hover:text-emerald-600 dark:text-zinc-100 dark:hover:text-emerald-400'
                          >
                            <span className='truncate'>
                              {link.domain ? `${link.domain}/${link.slug}` : `/${link.slug}`}
                            </span>
                            {pinned && (
                              <IconPin className='h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400' />
                            )}
                            {copiedSlug === link.slug && (
                              <IconCheck className='h-3 w-3 shrink-0 text-emerald-600' />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className='max-w-[220px] px-2.5 py-2.5 align-middle lg:max-w-[280px]'>
                        <a
                          href={link.url}
                          target='_blank'
                          rel='noreferrer'
                          title={link.url}
                          className='block truncate text-xs text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100'
                        >
                          {link.url}
                        </a>
                        {(link.comment || link.title) && (
                          <p className='mt-0.5 truncate text-[11px] text-zinc-400'>
                            {link.comment || link.title}
                          </p>
                        )}
                      </td>
                      <td className='px-2.5 py-2.5 align-middle'>
                        <div className='flex flex-wrap items-center gap-1'>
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
                          {visibleTags.map(tg => (
                            <button
                              key={tg}
                              type='button'
                              onClick={() =>
                                setTagFilter(prev => (prev === tg ? '' : tg))
                              }
                              className='rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                            >
                              #{tg}
                            </button>
                          ))}
                          {overflowTags > 0 && (
                            <span className='rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400 tabular-nums dark:bg-zinc-800'>
                              +{overflowTags}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className='whitespace-nowrap px-2.5 py-2.5 text-right align-middle'>
                        <button
                          type='button'
                          onClick={() => onInspectAnalytics(link.slug)}
                          title={t('analyticsToggle')}
                          className='font-mono text-xs font-semibold text-zinc-700 tabular-nums transition-colors hover:text-emerald-600 dark:text-zinc-200 dark:hover:text-emerald-400'
                        >
                          {renderVisitValue(link.slug)}
                        </button>
                      </td>
                      <td className='whitespace-nowrap px-2.5 py-2.5 text-right align-middle text-[11px] text-zinc-400 tabular-nums'>
                        {formatRelativeTime(link.createdAt, locale)}
                      </td>
                      <td className='whitespace-nowrap py-2.5 pl-1.5 pr-3 text-right align-middle'>
                        <div className='inline-flex items-center gap-0.5'>
                          <button
                            type='button'
                            onClick={() => handleCopy(link, 'url')}
                            className='sink-btn-ghost p-1'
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
                            className='sink-btn-ghost p-1'
                            title={t('copyMarkdown')}
                          >
                            <IconMarkdown className='h-3.5 w-3.5' />
                          </button>
                          <button
                            type='button'
                            onClick={() => onOpenQr(shortUrl, link.slug)}
                            className='sink-btn-ghost p-1'
                            title={t('qrCode')}
                          >
                            <IconQr className='h-3.5 w-3.5' />
                          </button>
                          <a
                            href={shortUrl}
                            target='_blank'
                            rel='noreferrer'
                            className='sink-btn-ghost p-1'
                            title={t('open')}
                          >
                            <IconExternal className='h-3.5 w-3.5' />
                          </a>
                          <button
                            type='button'
                            onClick={() => handleTogglePin(link.slug)}
                            className={`sink-btn-ghost p-1 ${
                              pinned ? 'text-emerald-600 dark:text-emerald-400' : ''
                            }`}
                            title={pinned ? t('unpinLink') : t('pinLink')}
                          >
                            <IconPin className='h-3.5 w-3.5' />
                          </button>
                          <button
                            type='button'
                            onClick={() => onInspectAnalytics(link.slug)}
                            className='sink-btn-ghost p-1'
                            title={t('analyticsToggle')}
                          >
                            <IconChart className='h-3.5 w-3.5' />
                          </button>
                          <button
                            type='button'
                            onClick={() => {
                              setEditingLink(link);
                              setDuplicateUrl('');
                              setComposerOpen(true);
                            }}
                            className='sink-btn-ghost p-1'
                            title={t('edit')}
                          >
                            <IconEdit className='h-3.5 w-3.5' />
                          </button>
                          <button
                            type='button'
                            onClick={() => handleDeleteOne(link)}
                            className='sink-btn-ghost p-1 hover:text-red-600 dark:hover:text-red-400'
                            title={t('delete')}
                          >
                            <IconTrash className='h-3.5 w-3.5' />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className='grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3'>
          {filtered.map(link => {
            const shortUrl = buildShortUrl(instance.url, link.slug, link.domain);
            const expired = isLinkExpired(link.expiration);
            const isChecked = selected.has(link.slug);

            return (
              <div
                key={link.slug}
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
                      <button
                        type='button'
                        onClick={() => onInspectAnalytics(link.slug)}
                        className='inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 tabular-nums hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300'
                      >
                        <IconChart className='h-2.5 w-2.5' />
                        {renderVisitValue(link.slug)}
                      </button>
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
                          onClick={() =>
                            setTagFilter(prev => (prev === tg ? '' : tg))
                          }
                          className='rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                        >
                          #{tg}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className='mt-3 flex items-center justify-between border-t border-zinc-100 pt-2 dark:border-zinc-800'>
                  <div className='flex items-center gap-0.5'>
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
                  <div className='flex items-center gap-0.5'>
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
      {composerPresence.present && (
        <div
          role='dialog'
          aria-modal='true'
          aria-label={editingLink ? `${t('edit')} /${editingLink.slug}` : t('newLink')}
          data-visible={composerPresence.visible ? 'true' : 'false'}
          className='sink-modal-backdrop fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]'
          onMouseDown={e => {
            composerBackdropMouseDownRef.current = e.target;
          }}
          onClick={e => {
            const startedOnBackdrop =
              composerBackdropMouseDownRef.current === null ||
              composerBackdropMouseDownRef.current === e.currentTarget;
            composerBackdropMouseDownRef.current = null;
            if (e.target === e.currentTarget && startedOnBackdrop) {
              setComposerOpen(false);
            }
          }}
        >
          <div className='sink-modal-card my-auto w-full max-w-[540px] rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900'>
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
      {importPresence.present && (
        <div
          role='dialog'
          aria-modal='true'
          aria-label={t('importTitle')}
          data-visible={importPresence.visible ? 'true' : 'false'}
          className='sink-modal-backdrop fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]'
          onMouseDown={e => {
            importBackdropMouseDownRef.current = e.target;
          }}
          onClick={e => {
            const startedOnBackdrop =
              importBackdropMouseDownRef.current === null ||
              importBackdropMouseDownRef.current === e.currentTarget;
            importBackdropMouseDownRef.current = null;
            if (!importing && e.target === e.currentTarget && startedOnBackdrop) {
              setImportOpen(false);
            }
          }}
        >
          <div className='sink-modal-card w-full max-w-[420px] rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900'>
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

const FilterPill = ({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) => (
  <button
    type='button'
    onClick={onClick}
    aria-pressed={active}
    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 ${
      active
        ? 'border-zinc-900 bg-zinc-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
        : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-600'
    }`}
  >
    {label}
  </button>
);
