import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import {
  computeRangeTimestamps,
  SinkApiClient,
  SinkApiError,
} from '@src/services/sink-api';
import { getInstanceDomains, useAppState, useToast } from '@src/state/store';
import type {
  LinkCounters,
  LinkPayload,
  SinkInstance,
  SinkLink,
  TagSummary,
  UtmParams,
  ViewDataPoint,
} from '@src/types/sink';
import { copyBlobToClipboard, copyToClipboard } from '@src/util';
import {
  applyUtmParams,
  buildShortUrl,
  cleanTrackingParams,
  extractUtmParams,
  formatMaskedPasswordHint,
  formatShortLinkCopy,
  generateRandomSlug,
  getDisplayHost,
  isHttpUrl,
  isMaskedLinkPassword,
  isReservedSinkSlug,
} from '@src/util/url';
import { DEFAULT_QR_OPTIONS, renderQrCanvas, renderQrSvg } from '@src/util/qr-engine';
import { AnimatedCollapse } from './AnimatedCollapse';
import { Favicon } from './Favicon';
import { SparklineChart } from './Charts';
import {
  IconAlert,
  IconBroom,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconClock,
  IconCopy,
  IconDice,
  IconEdit,
  IconExternal,
  IconGlobe,
  IconLink,
  IconLock,
  IconMarkdown,
  IconPlus,
  IconQr,
  IconSliders,
  IconSparkles,
  IconSpinner,
  IconTag,
  IconTrash,
  IconX,
} from './Icons';

interface LinkComposerProps {
  instance: SinkInstance;
  existingLinks: SinkLink[];
  availableTags?: TagSummary[];
  initialUrl?: string;
  initialTitle?: string;
  editingLink?: SinkLink | null;
  autoCleanOnInit?: boolean;
  compact?: boolean;
  onSaved: (link: SinkLink, mode: 'create' | 'edit') => void;
  onCancelEdit?: () => void;
  onOpenQr: (text: string, label?: string) => void;
  onCustomizeQr?: (url: string) => void;
}

type GroupKey = 'tags' | 'exp' | 'utm' | 'og' | 'routing';

function toDatetimeLocalValue(ts?: number): string {
  if (!ts) return '';
  const ms = ts > 1e12 ? ts : ts * 1000;
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function computeInitialUrl(rawUrl: string, autoClean: boolean): string {
  if (autoClean && isHttpUrl(rawUrl)) {
    const cleaned = cleanTrackingParams(rawUrl);
    if (cleaned.removedCount > 0) return cleaned.cleaned;
  }
  return rawUrl;
}

function deriveOpenGroups(link: SinkLink | null): Record<GroupKey, boolean> {
  if (!link) {
    return {
      tags: false,
      exp: false,
      utm: false,
      og: false,
      routing: false,
    };
  }
  return {
    tags: Boolean((link.tags && link.tags.length > 0) || link.comment),
    exp: Boolean(link.expiration || link.password),
    utm: Object.values(extractUtmParams(link.url)).some(Boolean),
    og: Boolean(link.title || link.description || link.image || link.disableOg),
    routing: Boolean(
      link.cloaking ||
        link.redirectWithQuery ||
        link.proxy ||
        link.unsafe ||
        link.apple ||
        link.google ||
        (link.geo && Object.keys(link.geo).length > 0)
    ),
  };
}

export const LinkComposer = ({
  instance,
  existingLinks,
  availableTags = [],
  initialUrl = '',
  initialTitle = '',
  editingLink = null,
  autoCleanOnInit = false,
  compact = true,
  onSaved,
  onCancelEdit,
  onOpenQr,
}: LinkComposerProps) => {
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
  const defaultDomain = state.preferences.defaultDomainByInstance[instance.id] || '';

  const [targetLink, setTargetLink] = useState<SinkLink | null>(editingLink);
  const isEdit = Boolean(targetLink);

  const [url, setUrl] = useState(() =>
    editingLink ? editingLink.url : computeInitialUrl(initialUrl, autoCleanOnInit)
  );
  const [slug, setSlug] = useState(() => editingLink?.slug || '');
  const [domain, setDomain] = useState(() =>
    editingLink ? editingLink.domain || '' : defaultDomain
  );
  const [tags, setTags] = useState<string[]>(() => editingLink?.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [comment, setComment] = useState(() => editingLink?.comment || '');
  const [expPreset, setExpPreset] = useState<'never' | '1h' | '24h' | '7d' | '30d' | 'custom'>(
    () => (editingLink?.expiration ? 'custom' : 'never')
  );
  const [expCustom, setExpCustom] = useState(() =>
    editingLink?.expiration ? toDatetimeLocalValue(editingLink.expiration) : ''
  );
  const [password, setPassword] = useState(() =>
    editingLink && !isMaskedLinkPassword(editingLink.password)
      ? editingLink.password || ''
      : ''
  );
  const [clearExistingPassword, setClearExistingPassword] = useState(false);

  const [utm, setUtm] = useState<UtmParams>(() =>
    extractUtmParams(editingLink ? editingLink.url : initialUrl)
  );
  const [newPresetName, setNewPresetName] = useState('');

  const [ogTitle, setOgTitle] = useState(() => editingLink?.title || '');
  const [ogDesc, setOgDesc] = useState(() => editingLink?.description || '');
  const [ogImage, setOgImage] = useState(() => editingLink?.image || '');
  const [disableOg, setDisableOg] = useState(() =>
    editingLink ? Boolean(editingLink.disableOg) : Boolean(instance.disableOg)
  );

  const [cloaking, setCloaking] = useState(() => Boolean(editingLink?.cloaking));
  const [redirectWithQuery, setRedirectWithQuery] = useState(() =>
    editingLink
      ? Boolean(editingLink.redirectWithQuery)
      : Boolean(instance.redirectWithQuery)
  );
  const [proxy, setProxy] = useState(() => Boolean(editingLink?.proxy));
  const [unsafe, setUnsafe] = useState(() => Boolean(editingLink?.unsafe));
  const [apple, setApple] = useState(() => editingLink?.apple || '');
  const [google, setGoogle] = useState(() => editingLink?.google || '');
  const [geoRows, setGeoRows] = useState<{ country: string; url: string }[]>(() =>
    editingLink?.geo
      ? Object.entries(editingLink.geo).map(([country, target]) => ({
          country,
          url: target,
        }))
      : []
  );

  const [openGroups, setOpenGroups] = useState<Record<GroupKey, boolean>>(() =>
    deriveOpenGroups(editingLink)
  );
  const [showAdvanced, setShowAdvanced] = useState(() => Boolean(editingLink) || !compact);

  const [submitting, setSubmitting] = useState(false);
  const [aiSlugLoading, setAiSlugLoading] = useState(false);
  const [aiOgLoading, setAiOgLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<{ link: SinkLink; shortUrl: string } | null>(null);

  const [matchedLinks, setMatchedLinks] = useState<SinkLink[]>([]);
  const [matchStatsLoading, setMatchStatsLoading] = useState(false);
  const [matchStats, setMatchStats] = useState<{
    counters: LinkCounters | null;
    views: ViewDataPoint[];
  }>({ counters: null, views: [] });

  const initializedRef = useRef<string>(
    editingLink ? '' : `${instance.id}|${initialUrl}`
  );
  const lastInstanceIdRef = useRef<string>(instance.id);
  const prevEditingLinkRef = useRef<SinkLink | null>(editingLink);
  const userEditedUrlRef = useRef<boolean>(false);
  const lastSubmittedRef = useRef<string>('');
  const inlineQrCanvasRef = useRef<HTMLCanvasElement>(null);

  const hydrateFromLink = (link: SinkLink) => {
    userEditedUrlRef.current = false;
    setTargetLink(link);
    setUrl(link.url);
    setSlug(link.slug);
    setDomain(link.domain || '');
    setTags(link.tags || []);
    setComment(link.comment || '');
    if (link.expiration) {
      setExpPreset('custom');
      setExpCustom(toDatetimeLocalValue(link.expiration));
    } else {
      setExpPreset('never');
      setExpCustom('');
    }
    setPassword(isMaskedLinkPassword(link.password) ? '' : link.password || '');
    setClearExistingPassword(false);
    setUtm(extractUtmParams(link.url));
    setOgTitle(link.title || '');
    setOgDesc(link.description || '');
    setOgImage(link.image || '');
    setDisableOg(Boolean(link.disableOg));
    setCloaking(Boolean(link.cloaking));
    setRedirectWithQuery(Boolean(link.redirectWithQuery));
    setProxy(Boolean(link.proxy));
    setUnsafe(Boolean(link.unsafe));
    setApple(link.apple || '');
    setGoogle(link.google || '');
    setGeoRows(
      link.geo
        ? Object.entries(link.geo).map(([country, target]) => ({
            country,
            url: target,
          }))
        : []
    );
    setOpenGroups(deriveOpenGroups(link));
    setShowAdvanced(true);
    setSavedResult(null);
    setError(null);
  };

  const resetEditFields = () => {
    setTargetLink(null);
    setSlug('');
    setDomain(defaultDomain);
    setTags([]);
    setComment('');
    setExpPreset('never');
    setExpCustom('');
    setPassword('');
    setClearExistingPassword(false);
    setOgTitle('');
    setOgDesc('');
    setOgImage('');
    setDisableOg(Boolean(instance.disableOg));
    setCloaking(false);
    setRedirectWithQuery(Boolean(instance.redirectWithQuery));
    setProxy(false);
    setUnsafe(false);
    setApple('');
    setGoogle('');
    setGeoRows([]);
    setOpenGroups(deriveOpenGroups(null));
    setShowAdvanced(!compact);
    setSavedResult(null);
    setError(null);
  };

  const handleCancelEdit = () => {
    const wasPropEdit = Boolean(editingLink);
    prevEditingLinkRef.current = null;
    userEditedUrlRef.current = false;
    resetEditFields();
    if (wasPropEdit) {
      const nextUrl = computeInitialUrl(initialUrl, autoCleanOnInit);
      initializedRef.current = `${instance.id}|${initialUrl}`;
      setUrl(nextUrl);
      setUtm(extractUtmParams(nextUrl));
    }
    onCancelEdit?.();
  };

  useLayoutEffect(() => {
    const instanceChanged = lastInstanceIdRef.current !== instance.id;
    if (instanceChanged) {
      const nextUrl = computeInitialUrl(initialUrl, autoCleanOnInit);
      lastInstanceIdRef.current = instance.id;
      prevEditingLinkRef.current = null;
      initializedRef.current = `${instance.id}|${initialUrl}`;
      userEditedUrlRef.current = false;
      resetEditFields();
      setUrl(nextUrl);
      setUtm(extractUtmParams(nextUrl));
      onCancelEdit?.();
      return;
    }

    if (editingLink) {
      if (
        prevEditingLinkRef.current?.id !== editingLink.id ||
        prevEditingLinkRef.current?.slug !== editingLink.slug ||
        prevEditingLinkRef.current?.updatedAt !== editingLink.updatedAt
      ) {
        hydrateFromLink(editingLink);
      }
      prevEditingLinkRef.current = editingLink;
      return;
    }

    if (prevEditingLinkRef.current) {
      prevEditingLinkRef.current = null;
      userEditedUrlRef.current = false;
      const nextUrl = computeInitialUrl(initialUrl, autoCleanOnInit);
      initializedRef.current = `${instance.id}|${initialUrl}`;
      resetEditFields();
      setUrl(nextUrl);
      setUtm(extractUtmParams(nextUrl));
      return;
    }

    const key = `${instance.id}|${initialUrl}`;
    if (initializedRef.current === key) return;
    initializedRef.current = key;

    const nextUrl = computeInitialUrl(initialUrl, autoCleanOnInit);
    if (userEditedUrlRef.current) {
      return;
    }
    userEditedUrlRef.current = false;

    resetEditFields();
    setUrl(nextUrl);
    setUtm(extractUtmParams(nextUrl));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingLink?.id, editingLink?.slug, editingLink?.updatedAt, instance.id, initialUrl]);

  // Duplicate URL detection (local instant + remote check)
  useEffect(() => {
    if (isEdit || !isHttpUrl(url)) {
      setMatchedLinks(prev => (prev.length === 0 ? prev : []));
      return;
    }
    const cleanTarget = url.trim();
    const localHits = existingLinks.filter(l => l.url === cleanTarget);
    setMatchedLinks(localHits);

    let cancelled = false;
    const timer = setTimeout(() => {
      client
        .findLinksByUrl(cleanTarget, existingLinks)
        .then(hits => {
          if (cancelled) return;
          if (hits.length > 0) {
            setMatchedLinks(hits);
          }
        })
        .catch(() => {
          // Ignore silent duplicate check errors
        });
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [url, isEdit, existingLinks, client]);

  // Fetch inline stats for top matching existing link
  const topMatch = matchedLinks[0] || null;
  useEffect(() => {
    if (!topMatch) {
      setMatchStatsLoading(false);
      setMatchStats({ counters: null, views: [] });
      return;
    }
    let cancelled = false;
    setMatchStatsLoading(true);
    const { startAt, endAt, unit } = computeRangeTimestamps('last7d');
    Promise.allSettled([
      client.getCounters({ ids: [topMatch.id], slug: topMatch.slug }),
      client.getViews({ unit, startAt, endAt, id: topMatch.id, slug: topMatch.slug }),
    ]).then(([countersRes, viewsRes]) => {
      if (cancelled) return;
      setMatchStats({
        counters:
          countersRes.status === 'fulfilled' && countersRes.value[0]
            ? countersRes.value[0]
            : null,
        views: viewsRes.status === 'fulfilled' ? viewsRes.value : [],
      });
      setMatchStatsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [topMatch?.id, topMatch?.slug, client]);

  // Keyboard shortcut: Ctrl/Cmd+D opens QR Studio for active short/target URL
  const activePreviewUrl = useMemo(() => {
    if (savedResult) return savedResult.shortUrl;
    if (slug.trim()) return buildShortUrl(instance.url, slug.trim(), domain || undefined);
    return url;
  }, [savedResult, slug, instance.url, domain, url]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (activePreviewUrl) {
          onOpenQr(activePreviewUrl, slug.trim() || 'link');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePreviewUrl, slug, onOpenQr]);

  const cleanPreview = useMemo(() => cleanTrackingParams(url), [url]);

  const toggleGroup = (key: GroupKey) => {
    setOpenGroups(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const computeExpirationSeconds = (): number | undefined => {
    const now = Math.floor(Date.now() / 1000);
    switch (expPreset) {
      case '1h':
        return now + 3600;
      case '24h':
        return now + 24 * 3600;
      case '7d':
        return now + 7 * 24 * 3600;
      case '30d':
        return now + 30 * 24 * 3600;
      case 'custom': {
        if (!expCustom) return undefined;
        const parsed = new Date(expCustom).getTime();
        return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : undefined;
      }
      case 'never':
      default:
        return undefined;
    }
  };

  const handleCleanTracking = () => {
    if (cleanPreview.removedCount === 0) return;
    setUrl(cleanPreview.cleaned);
    showToast(
      t('cleanTrackingDone', { count: cleanPreview.removedCount }),
      'success'
    );
  };

  const handleRandomSlug = () => {
    setSlug(generateRandomSlug(6));
    setError(null);
  };

  const handleAiSlug = async () => {
    if (!isHttpUrl(url)) {
      setError(t('urlRequired'));
      return;
    }
    setAiSlugLoading(true);
    setError(null);
    try {
      const generated = await client.generateAiSlug(url);
      setSlug(generated);
      showToast(`/${generated}`, 'info');
    } catch {
      showToast(t('aiSlugFailed'), 'error');
    } finally {
      setAiSlugLoading(false);
    }
  };

  const handleAiOg = async () => {
    if (!isHttpUrl(url)) {
      setError(t('urlRequired'));
      return;
    }
    setAiOgLoading(true);
    try {
      const suggestion = await client.generateAiOg(url, locale);
      if (suggestion.title) setOgTitle(suggestion.title);
      if (suggestion.description) setOgDesc(suggestion.description);
      showToast(t('ogAiGenerate'), 'success');
    } catch {
      showToast(t('ogAiFailed'), 'error');
    } finally {
      setAiOgLoading(false);
    }
  };

  const handleAddTag = (raw: string) => {
    const clean = raw.trim().toLowerCase();
    if (!clean || tags.includes(clean) || tags.length >= 10) return;
    setTags(prev => [...prev, clean]);
    setTagInput('');
  };

  const handleApplyUtm = () => {
    if (!isHttpUrl(url)) {
      setError(t('urlRequired'));
      return;
    }
    setUrl(applyUtmParams(url, utm));
    showToast(t('utmAppliedToast'), 'success');
  };

  const handleSaveUtmPreset = async () => {
    const name = newPresetName.trim();
    if (!name) return;
    const preset = {
      id: `utm_${Date.now()}`,
      name,
      params: { ...utm },
    };
    await updatePreferences({
      utmPresets: [...state.preferences.utmPresets, preset],
    });
    setNewPresetName('');
    showToast(t('save'), 'success');
  };

  const formatApiError = (err: unknown): string => {
    if (err instanceof SinkApiError) {
      if (err.code === 'conflict') return t('slugConflict');
      if (err.code === 'unauthorized') return t('errUnauthorized');
      if (err.code === 'access') return t('errAccess');
      if (err.code === 'rateLimited') return t('errRateLimited');
      if (err.code === 'network') return t('errNetwork');
      return err.detail || err.message || t('errUnknown');
    }
    return t('errUnknown');
  };

  const hasExistingPassword = Boolean(targetLink?.password);

  const handleSubmit = async (e?: Event) => {
    e?.preventDefault();
    if (!isHttpUrl(url)) {
      setError(t('urlRequired'));
      return;
    }
    const maxUrlLen = instance.maxUrlLength || 16384;
    if (url.trim().length > maxUrlLen) {
      setError(t('errUrlTooLong', { max: maxUrlLen }));
      return;
    }
    if (!isEdit && slug.trim() && isReservedSinkSlug(slug)) {
      setError(t('errSlugReserved'));
      return;
    }
    setSubmitting(true);
    setError(null);

    const geoMap: Record<string, string> = {};
    for (const row of geoRows) {
      const code = row.country.trim().toUpperCase();
      const target = row.url.trim();
      if (/^[A-Z]{2}$/.test(code) && isHttpUrl(target)) {
        geoMap[code] = target;
      }
    }

    const passwordPayload = password.trim()
      ? password.trim()
      : isEdit && hasExistingPassword && clearExistingPassword
        ? ''
        : undefined;

    const payload: LinkPayload = {
      url: url.trim(),
      slug: slug.trim() || undefined,
      domain: domain.trim() || undefined,
      comment: comment.trim() || undefined,
      tags: tags.length > 0 || isEdit ? tags : undefined,
      expiration: computeExpirationSeconds(),
      password: passwordPayload,
      title: ogTitle.trim() || undefined,
      description: ogDesc.trim() || undefined,
      image: ogImage.trim() || undefined,
      disableOg: disableOg || undefined,
      cloaking: cloaking || undefined,
      redirectWithQuery: redirectWithQuery || undefined,
      proxy: proxy || undefined,
      unsafe: unsafe || undefined,
      apple: apple.trim() || undefined,
      google: google.trim() || undefined,
      geo: Object.keys(geoMap).length > 0 ? geoMap : isEdit ? {} : undefined,
    };

    try {
      const result = isEdit
        ? await client.editLink({ ...payload, slug: targetLink!.slug })
        : await client.createLink(payload);

      const shortUrl = buildShortUrl(
        instance.url,
        result.slug,
        result.domain || domain || undefined
      );
      lastSubmittedRef.current = shortUrl;
      setSavedResult({ link: result, shortUrl });
      setSlug(result.slug);

      if (state.preferences.autoCopyOnCreate && !isEdit) {
        const formatted = formatShortLinkCopy(
          shortUrl,
          state.preferences.defaultCopyFormat,
          result.title || initialTitle
        );
        await copyToClipboard(formatted);
        showToast(t('createdAndCopiedToast'), 'success');
      } else {
        showToast(isEdit ? t('updatedToast') : t('createdToast'), 'success');
      }

      onSaved(result, isEdit ? 'edit' : 'create');
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const badgeCount = {
    tags: tags.length + (comment.trim() ? 1 : 0),
    exp:
      (expPreset !== 'never' ? 1 : 0) +
      (password.trim() || (isEdit && hasExistingPassword && !clearExistingPassword) ? 1 : 0),
    utm: Object.values(utm).filter(v => v?.trim()).length,
    og:
      (ogTitle.trim() ? 1 : 0) +
      (ogDesc.trim() ? 1 : 0) +
      (ogImage.trim() ? 1 : 0) +
      (disableOg ? 1 : 0),
    routing:
      (cloaking ? 1 : 0) +
      (redirectWithQuery ? 1 : 0) +
      (proxy ? 1 : 0) +
      (unsafe ? 1 : 0) +
      (apple.trim() ? 1 : 0) +
      (google.trim() ? 1 : 0) +
      geoRows.filter(r => r.country.trim() && r.url.trim()).length,
  };

  const totalAdvancedActive =
    badgeCount.tags +
    badgeCount.exp +
    badgeCount.utm +
    badgeCount.og +
    badgeCount.routing;

  const copyFormatted = (shortUrl: string, fmt: 'url' | 'markdown' | 'html', title?: string) => {
    const out = formatShortLinkCopy(shortUrl, fmt, title || initialTitle);
    copyToClipboard(out, ok => {
      if (ok) showToast(t('copied'), 'success');
    });
  };

  const shortPreviewHost = getDisplayHost(instance.url, domain || undefined);

  const inlineQrTargetUrl = useMemo(() => {
    if (savedResult) {
      return savedResult.shortUrl;
    }
    if (!isEdit && topMatch) {
      return buildShortUrl(instance.url, topMatch.slug, topMatch.domain);
    }
    if (slug.trim() && isHttpUrl(url)) {
      return buildShortUrl(instance.url, slug.trim(), domain || undefined);
    }
    return url.trim();
  }, [savedResult, isEdit, topMatch, instance.url, slug, domain, url]);

  const inlineQrEnabled = Boolean(state.preferences.autoShowInlineQr);
  const showInlineQrSlot = Boolean(compact && inlineQrEnabled);

  const inlineQrSvg = useMemo(() => {
    if (!isHttpUrl(inlineQrTargetUrl)) return '';
    return renderQrSvg(inlineQrTargetUrl, {
      ...DEFAULT_QR_OPTIONS,
      logoMode: 'sink',
      margin: 1,
    });
  }, [inlineQrTargetUrl]);

  const handleCopyInlineQrPng = async () => {
    const canvas = inlineQrCanvasRef.current;
    if (!canvas || !isHttpUrl(inlineQrTargetUrl)) return;
    await renderQrCanvas(canvas, inlineQrTargetUrl, {
      ...DEFAULT_QR_OPTIONS,
      logoMode: 'sink',
      margin: 2,
    });
    const blob = await new Promise<Blob | null>(resolve =>
      canvas.toBlob(b => resolve(b), 'image/png')
    );
    if (blob && (await copyBlobToClipboard(blob))) {
      showToast(t('qrPngCopied'), 'success');
    } else {
      showToast(t('qrPngCopyFailed'), 'info');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={e => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          handleSubmit();
        }
      }}
      className='space-y-3'
    >
      {/* Saved / Created Success Banner */}
      {savedResult && (
        <div className='rounded-xl border border-emerald-200 bg-emerald-50/90 p-2.5 dark:border-emerald-800/70 dark:bg-emerald-950/35'>
          <div className='flex items-center gap-3'>
            {!showInlineQrSlot && (
              <button
                type='button'
                onClick={() => onOpenQr(savedResult.shortUrl, savedResult.link.slug)}
                title={t('qrCode')}
                className='shrink-0 overflow-hidden rounded-lg border border-emerald-200 bg-white p-0.5 shadow-sm transition-transform hover:scale-105'
              >
                <img
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(
                    renderQrSvg(savedResult.shortUrl, {
                      ...DEFAULT_QR_OPTIONS,
                      logoMode: 'sink',
                      margin: 1,
                    })
                  )}`}
                  alt='QR'
                  decoding='sync'
                  className='h-12 w-12'
                />
              </button>
            )}
            <div className='min-w-0 flex-1'>
              <div className='flex items-center gap-1.5'>
                <span className='inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white'>
                  <IconCheck className='h-2.5 w-2.5' />
                </span>
                <span className='truncate font-mono text-sm font-semibold text-emerald-900 dark:text-emerald-200'>
                  {savedResult.shortUrl.replace(/^https?:\/\//i, '')}
                </span>
              </div>
              <div className='mt-1.5 flex items-center gap-1'>
                <button
                  type='button'
                  onClick={() => copyFormatted(savedResult.shortUrl, 'url', savedResult.link.title)}
                  title={t('copyUrl')}
                  className='rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500'
                >
                  {t('copy')}
                </button>
                <button
                  type='button'
                  onClick={() => copyFormatted(savedResult.shortUrl, 'markdown', savedResult.link.title)}
                  title={t('copyMarkdown')}
                  className='sink-btn-ghost text-emerald-800 dark:text-emerald-200'
                >
                  <IconMarkdown className='h-4 w-4' />
                </button>
                <button
                  type='button'
                  onClick={() => onOpenQr(savedResult.shortUrl, savedResult.link.slug)}
                  title={t('qrCode')}
                  className='sink-btn-ghost text-emerald-800 dark:text-emerald-200'
                >
                  <IconQr className='h-4 w-4' />
                </button>
                <a
                  href={savedResult.shortUrl}
                  target='_blank'
                  rel='noreferrer'
                  title={t('open')}
                  className='sink-btn-ghost text-emerald-800 dark:text-emerald-200'
                >
                  <IconExternal className='h-3.5 w-3.5' />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Existing Link Detector Banner */}
      {!isEdit && topMatch && !savedResult && (
        <div className='rounded-xl border border-sky-200 bg-sky-50/80 p-2.5 dark:border-sky-800/60 dark:bg-sky-950/30'>
          <div className='flex items-center gap-2.5'>
            {!showInlineQrSlot && (
              <button
                type='button'
                onClick={() =>
                  onOpenQr(
                    buildShortUrl(instance.url, topMatch.slug, topMatch.domain),
                    topMatch.slug
                  )
                }
                title={t('qrCode')}
                className='shrink-0 overflow-hidden rounded-lg border border-sky-200 bg-white p-0.5 shadow-sm transition-transform hover:scale-105'
              >
                <img
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(
                    renderQrSvg(
                      buildShortUrl(instance.url, topMatch.slug, topMatch.domain),
                      {
                        ...DEFAULT_QR_OPTIONS,
                        fg: '#0c4a6e',
                        logoMode: 'none',
                        margin: 1,
                      }
                    )
                  )}`}
                  alt='QR'
                  decoding='sync'
                  className='h-11 w-11'
                />
              </button>
            )}
            <div className='min-w-0 flex-1'>
              <p className='text-[11px] font-medium text-sky-700 dark:text-sky-300'>
                {t('existingLinkFound')}
              </p>
              <p className='truncate font-mono text-xs font-semibold text-sky-950 dark:text-sky-100'>
                {buildShortUrl(instance.url, topMatch.slug, topMatch.domain).replace(/^https?:\/\//i, '')}
              </p>
              <div className='mt-1 flex items-center gap-1'>
                <button
                  type='button'
                  onClick={() =>
                    copyFormatted(
                      buildShortUrl(instance.url, topMatch.slug, topMatch.domain),
                      'url',
                      topMatch.title
                    )
                  }
                  className='sink-btn-secondary py-0.5 text-[11px]'
                >
                  <IconCopy className='h-3 w-3' />
                  {t('copy')}
                </button>
                <button
                  type='button'
                  onClick={() => hydrateFromLink(topMatch)}
                  className='sink-btn-secondary py-0.5 text-[11px]'
                >
                  <IconEdit className='h-3 w-3' />
                  {t('loadToEdit')}
                </button>
              </div>
            </div>
          </div>
          {(matchStatsLoading || matchStats.counters || matchStats.views.length > 0) && (
            <div className='mt-2 flex min-h-[36px] items-center gap-3 border-t border-sky-200/70 pt-2 dark:border-sky-800/50'>
              <div className='flex shrink-0 gap-3 text-[11px] tabular-nums'>
                <div>
                  <span className='block text-[10px] text-sky-700/80 dark:text-sky-300/80'>
                    {t('visits')}
                  </span>
                  <b className='text-sky-950 dark:text-sky-100'>
                    {matchStatsLoading && !matchStats.counters
                      ? '—'
                      : (matchStats.counters?.visits ?? 0)}
                  </b>
                </div>
                <div>
                  <span className='block text-[10px] text-sky-700/80 dark:text-sky-300/80'>
                    {t('visitors')}
                  </span>
                  <b className='text-sky-950 dark:text-sky-100'>
                    {matchStatsLoading && !matchStats.counters
                      ? '—'
                      : (matchStats.counters?.visitors ?? 0)}
                  </b>
                </div>
              </div>
              {matchStats.views.length > 0 ? (
                <SparklineChart data={matchStats.views} height={28} className='flex-1' />
              ) : (
                <div className='flex h-[28px] flex-1 items-center justify-end text-[10px] text-sky-700/60 dark:text-sky-300/60'>
                  {matchStatsLoading ? '…' : ''}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Destination URL Input */}
      <div className='space-y-1.5'>
        <div className='flex items-center justify-between'>
          <label className='text-xs font-medium text-zinc-600 dark:text-zinc-400'>
            {t('destinationUrl')}
          </label>
          <div className='flex items-center gap-1.5'>
            {cleanPreview.removedCount > 0 && (
              <button
                type='button'
                onClick={handleCleanTracking}
                title={t('cleanTrackingTooltip', {
                  params: cleanPreview.removedKeys.join(', '),
                })}
                className='inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:hover:bg-amber-900/70'
              >
                <IconBroom className='h-3 w-3' />
                {t('cleanTracking', { count: cleanPreview.removedCount })}
              </button>
            )}
            {compact ? (
              <button
                type='button'
                role='switch'
                aria-checked={inlineQrEnabled}
                onClick={() =>
                  updatePreferences({ autoShowInlineQr: !inlineQrEnabled })
                }
                title={`${t('inlineQrToggle')} (Ctrl/Cmd+D)`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 ${
                  inlineQrEnabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400'
                }`}
              >
                <IconQr className='h-3 w-3' />
                <span>{t('inlineQrToggle')}</span>
                <span
                  className={`relative inline-flex h-3 w-5 items-center rounded-full transition-colors duration-150 ${
                    inlineQrEnabled ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-600'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                      inlineQrEnabled ? 'translate-x-2.5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>
            ) : (
              isHttpUrl(url) && (
                <button
                  type='button'
                  onClick={() => onOpenQr(url, 'target')}
                  title={`${t('qrCode')} (Ctrl/Cmd+D)`}
                  className='sink-btn-ghost p-1'
                >
                  <IconQr className='h-3.5 w-3.5' />
                </button>
              )
            )}
          </div>
        </div>
        <div className='flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 transition-colors focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-900'>
          <Favicon url={url} size='sm' />
          <input
            type='url'
            value={url}
            onInput={e => {
              userEditedUrlRef.current = true;
              setUrl((e.target as HTMLInputElement).value);
              setError(null);
            }}
            placeholder={t('destinationPlaceholder')}
            className='min-w-0 flex-1 bg-transparent text-sm text-zinc-900 placeholder-zinc-400 dark:text-zinc-100 dark:placeholder-zinc-500'
            required
          />
          {url && (
            <button
              type='button'
              onClick={() => {
                setUrl('');
                setSavedResult(null);
              }}
              className='text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200'
              aria-label={t('clear')}
            >
              <IconX className='h-3.5 w-3.5' />
            </button>
          )}
        </div>
      </div>

      {/* Compact Mode: Side-by-Side [Pure Square QR (Left) | Slug + Advanced Trigger + Submit (Right)] */}
      {compact ? (
        <>
          <div
            data-qr-open={showInlineQrSlot ? 'true' : 'false'}
            className='sink-qr-split items-stretch'
          >
            {/* Left Pure Square QR Tile */}
            <div className='sink-qr-tile-wrap' aria-hidden={!showInlineQrSlot}>
              <div className='h-[124px] w-[124px] min-[480px]:h-[148px] min-[480px]:w-[148px]'>
                {isHttpUrl(inlineQrTargetUrl) && inlineQrSvg ? (
                  <button
                    type='button'
                    onClick={() =>
                      onOpenQr(
                        inlineQrTargetUrl,
                        savedResult?.link.slug ||
                          slug.trim() ||
                          (!isEdit ? topMatch?.slug : undefined)
                      )
                    }
                    onContextMenu={e => {
                      e.preventDefault();
                      void handleCopyInlineQrPng();
                    }}
                    title={`${inlineQrTargetUrl}\n${t('inlineQrHoverHint')}`}
                    className={`group relative flex h-full w-full items-center justify-center rounded-xl border bg-white p-2 transition-[border-color,transform] duration-150 active:scale-[0.98] dark:bg-zinc-950/70 ${
                      savedResult
                        ? 'border-emerald-300 ring-1 ring-emerald-400/30 dark:border-emerald-700'
                        : 'border-zinc-200/90 hover:border-zinc-300 dark:border-zinc-700/90 dark:hover:border-zinc-600'
                    }`}
                  >
                    <img
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(inlineQrSvg)}`}
                      alt='Inline QR'
                      decoding='sync'
                      className='h-full w-full rounded object-contain'
                    />
                    <span className='pointer-events-none absolute bottom-1.5 rounded-full bg-zinc-900/80 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 backdrop-blur-[2px] transition-opacity duration-150 group-hover:opacity-100'>
                      {t('inlineQrHoverHint')}
                    </span>
                  </button>
                ) : (
                  <div className='flex h-full w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/40'>
                    <IconQr className='h-6 w-6 opacity-35' />
                    <span className='px-2 text-center text-[10px]'>
                      {t('inlineQrEmptyHint')}
                    </span>
                  </div>
                )}
              </div>
              <canvas ref={inlineQrCanvasRef} className='hidden' />
            </div>

            {/* Right Column: Slug + Advanced Toggle + Submit Action */}
            <div className='flex min-w-0 flex-col justify-between gap-2'>
              {/* Domain + Slug Input */}
              <div className='space-y-1'>
                <div className='flex items-center justify-between'>
                  <label className='text-xs font-medium text-zinc-600 dark:text-zinc-400'>
                    {t('slugLabel')}
                  </label>
                  <div className='flex items-center gap-0.5'>
                    {!isEdit && (
                      <>
                        <button
                          type='button'
                          onClick={handleRandomSlug}
                          title={t('randomSlug')}
                          className='inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                        >
                          <IconDice className='h-3 w-3' />
                          {t('randomSlug')}
                        </button>
                        <button
                          type='button'
                          onClick={handleAiSlug}
                          disabled={aiSlugLoading || !isHttpUrl(url)}
                          title={t('aiSlug')}
                          className='inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-40 dark:text-emerald-400 dark:hover:bg-emerald-950/50'
                        >
                          {aiSlugLoading ? (
                            <IconSpinner className='h-3 w-3 animate-spin' />
                          ) : (
                            <IconSparkles className='h-3 w-3' />
                          )}
                          {t('aiSlug')}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className='flex items-center overflow-hidden rounded-xl border border-zinc-200 bg-white transition-colors focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-900'>
                  {domains.length > 0 && !isEdit ? (
                    <select
                      value={domain}
                      onChange={e => setDomain((e.target as HTMLSelectElement).value)}
                      className='max-w-[146px] shrink-0 border-r border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200'
                      aria-label={t('shortDomain')}
                    >
                      <option value=''>{getDisplayHost(instance.url)}</option>
                      {domains.map(d => (
                        <option key={d} value={d}>
                          {getDisplayHost(instance.url, d)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className='max-w-[146px] shrink-0 truncate border-r border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300'>
                      {shortPreviewHost}
                    </span>
                  )}
                  <span className='pl-1.5 font-mono text-xs text-zinc-400'>/</span>
                  <input
                    type='text'
                    value={slug}
                    disabled={isEdit}
                    onInput={e => {
                      setSlug((e.target as HTMLInputElement).value);
                      setError(null);
                    }}
                    placeholder={t('slugPlaceholder')}
                    className='min-w-0 flex-1 bg-transparent px-1 py-1.5 font-mono text-xs text-zinc-900 placeholder-zinc-400 disabled:opacity-60 sm:text-sm dark:text-zinc-100 dark:placeholder-zinc-500'
                  />
                  {slug && !showInlineQrSlot && (
                    <button
                      type='button'
                      onClick={() =>
                        onOpenQr(buildShortUrl(instance.url, slug, domain || undefined), slug)
                      }
                      title={t('qrCode')}
                      className='mr-1 sink-btn-ghost p-1'
                    >
                      <IconQr className='h-3.5 w-3.5' />
                    </button>
                  )}
                </div>
              </div>

              {/* Advanced Options Trigger */}
              <button
                type='button'
                onClick={() => setShowAdvanced(v => !v)}
                className='flex w-full items-center justify-between rounded-xl border border-zinc-200/90 bg-zinc-50/70 px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-300 dark:hover:text-zinc-100'
              >
                <span className='flex items-center gap-1.5'>
                  <IconSliders className='h-3.5 w-3.5 opacity-70' />
                  {t('advancedOptions')}
                  {totalAdvancedActive > 0 && (
                    <span className='rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-emerald-800 tabular-nums dark:bg-emerald-900/50 dark:text-emerald-300'>
                      {totalAdvancedActive}
                    </span>
                  )}
                </span>
                {showAdvanced ? (
                  <IconChevronDown className='h-3.5 w-3.5 opacity-60' />
                ) : (
                  <IconChevronRight className='h-3.5 w-3.5 opacity-60' />
                )}
              </button>

              {/* Primary Submit Actions */}
              <div className='flex items-center gap-2'>
                {isEdit && (
                  <button
                    type='button'
                    onClick={handleCancelEdit}
                    className='sink-btn-secondary shrink-0 py-2'
                  >
                    {t('cancel')}
                  </button>
                )}
                <button
                  type='submit'
                  disabled={submitting || !url.trim()}
                  className='sink-btn-primary w-full py-2 text-xs font-semibold sm:text-sm'
                >
                  {submitting && <IconSpinner className='h-4 w-4 animate-spin' />}
                  {submitting
                    ? t('creating')
                    : isEdit
                      ? t('saveChanges')
                      : state.preferences.autoCopyOnCreate
                        ? t('createAndCopy')
                        : t('createShortLink')}
                </button>
              </div>
            </div>
          </div>

          {/* Smooth Full-Width Expanded Advanced Options Drawer */}
        </>
      ) : (
        <div className='space-y-1.5'>
          <div className='flex items-center justify-between'>
            <label className='text-xs font-medium text-zinc-600 dark:text-zinc-400'>
              {t('slugLabel')}
            </label>
            <div className='flex items-center gap-1'>
              {!isEdit && (
                <>
                  <button
                    type='button'
                    onClick={handleRandomSlug}
                    title={t('randomSlug')}
                    className='inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                  >
                    <IconDice className='h-3 w-3' />
                    {t('randomSlug')}
                  </button>
                  <button
                    type='button'
                    onClick={handleAiSlug}
                    disabled={aiSlugLoading || !isHttpUrl(url)}
                    title={t('aiSlug')}
                    className='inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-40 dark:text-emerald-400 dark:hover:bg-emerald-950/50'
                  >
                    {aiSlugLoading ? (
                      <IconSpinner className='h-3 w-3 animate-spin' />
                    ) : (
                      <IconSparkles className='h-3 w-3' />
                    )}
                    {t('aiSlug')}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className='flex items-center overflow-hidden rounded-xl border border-zinc-200 bg-white transition-colors focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-900'>
            {domains.length > 0 && !isEdit ? (
              <select
                value={domain}
                onChange={e => setDomain((e.target as HTMLSelectElement).value)}
                className='max-w-[140px] border-r border-zinc-200 bg-zinc-50 px-2 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200'
                aria-label={t('shortDomain')}
              >
                <option value=''>{getDisplayHost(instance.url)}</option>
                {domains.map(d => (
                  <option key={d} value={d}>
                    {getDisplayHost(instance.url, d)}
                  </option>
                ))}
              </select>
            ) : (
              <span className='max-w-[155px] shrink-0 truncate border-r border-zinc-200 bg-zinc-50 px-2.5 py-2 font-mono text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300'>
                {shortPreviewHost}
              </span>
            )}
            <span className='pl-2 font-mono text-xs text-zinc-400'>/</span>
            <input
              type='text'
              value={slug}
              disabled={isEdit}
              onInput={e => {
                setSlug((e.target as HTMLInputElement).value);
                setError(null);
              }}
              placeholder={t('slugPlaceholder')}
              className='min-w-0 flex-1 bg-transparent px-1 py-2 font-mono text-sm text-zinc-900 placeholder-zinc-400 disabled:opacity-60 dark:text-zinc-100 dark:placeholder-zinc-500'
            />
            {slug && (
              <button
                type='button'
                onClick={() =>
                  onOpenQr(buildShortUrl(instance.url, slug, domain || undefined), slug)
                }
                title={t('qrCode')}
                className='mr-1 sink-btn-ghost p-1.5'
              >
                <IconQr className='h-3.5 w-3.5' />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Advanced Options Panel (smooth full-width drawer in compact mode; standard collapsible card in modal mode) */}
      {!compact && (
        <button
          type='button'
          onClick={() => setShowAdvanced(v => !v)}
          className='flex w-full items-center justify-between rounded-xl border border-zinc-200/90 bg-zinc-50/70 px-3 py-2 text-xs font-medium text-zinc-700 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-300 dark:hover:text-zinc-100'
        >
          <span className='flex items-center gap-1.5'>
            <IconSliders className='h-3.5 w-3.5 opacity-70' />
            {t('advancedOptions')}
            {totalAdvancedActive > 0 && (
              <span className='rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-emerald-800 tabular-nums dark:bg-emerald-900/50 dark:text-emerald-300'>
                {totalAdvancedActive}
              </span>
            )}
          </span>
          {showAdvanced ? (
            <IconChevronDown className='h-3.5 w-3.5 opacity-60' />
          ) : (
            <IconChevronRight className='h-3.5 w-3.5 opacity-60' />
          )}
        </button>
      )}

      <AnimatedCollapse open={showAdvanced}>
        <div className='rounded-xl border border-zinc-200/90 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-900/40'>
          <div
            className={`divide-y divide-zinc-200/80 dark:divide-zinc-800 ${
              compact ? 'max-h-[205px] overflow-y-auto' : ''
            }`}
          >
            {/* Tags & Note */}
            <AccordionRow
              icon={<IconTag className='h-3.5 w-3.5' />}
              title={t('groupTagsNote')}
              count={badgeCount.tags}
              open={openGroups.tags}
              onToggle={() => toggleGroup('tags')}
            >
              <div className='space-y-2'>
                <div className='flex flex-wrap gap-1.5'>
                  {tags.map(tag => (
                    <span
                      key={tag}
                      className='inline-flex items-center gap-1 rounded-md bg-zinc-200/80 px-2 py-0.5 text-[11px] font-medium text-zinc-800 dark:bg-zinc-700 dark:text-zinc-200'
                    >
                      #{tag}
                      <button
                        type='button'
                        onClick={() => setTags(prev => prev.filter(item => item !== tag))}
                        className='opacity-60 hover:opacity-100'
                      >
                        <IconX className='h-2.5 w-2.5' />
                      </button>
                    </span>
                  ))}
                </div>
                <div className='flex gap-1.5'>
                  <input
                    type='text'
                    value={tagInput}
                    list='sink-tag-suggestions'
                    onInput={e => setTagInput((e.target as HTMLInputElement).value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        handleAddTag(tagInput);
                      }
                    }}
                    placeholder={t('tagsPlaceholder')}
                    className='sink-input py-1 text-xs'
                  />
                  <button
                    type='button'
                    onClick={() => handleAddTag(tagInput)}
                    className='sink-btn-secondary px-2'
                  >
                    <IconPlus className='h-3.5 w-3.5' />
                  </button>
                </div>
                <datalist id='sink-tag-suggestions'>
                  {availableTags.map(tg => (
                    <option key={tg.name} value={tg.name} />
                  ))}
                </datalist>
                <div className='space-y-1'>
                  {initialTitle.trim() && comment.trim() !== initialTitle.trim() && (
                    <div className='flex justify-end'>
                      <button
                        type='button'
                        onClick={() => setComment(initialTitle.trim())}
                        className='inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50'
                      >
                        <IconPlus className='h-2.5 w-2.5' />
                        {t('usePageTitle')}
                      </button>
                    </div>
                  )}
                  <textarea
                    rows={2}
                    value={comment}
                    onInput={e => setComment((e.target as HTMLTextAreaElement).value)}
                    placeholder={t('notePlaceholder')}
                    className='sink-input resize-none py-1 text-xs'
                  />
                </div>
              </div>
            </AccordionRow>

            {/* Expiration & Password */}
            <AccordionRow
              icon={<IconClock className='h-3.5 w-3.5' />}
              title={t('groupExpPassword')}
              count={badgeCount.exp}
              open={openGroups.exp}
              onToggle={() => toggleGroup('exp')}
            >
              <div className='space-y-2'>
                <div className='flex flex-wrap gap-1'>
                  {(['never', '1h', '24h', '7d', '30d', 'custom'] as const).map(p => (
                    <button
                      key={p}
                      type='button'
                      onClick={() => setExpPreset(p)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                        expPreset === p
                          ? 'bg-zinc-900 text-white dark:bg-emerald-600'
                          : 'bg-white text-zinc-600 hover:bg-zinc-200/70 dark:bg-zinc-800 dark:text-zinc-300'
                      }`}
                    >
                      {p === 'never'
                        ? t('expNever')
                        : p === '1h'
                          ? t('exp1h')
                          : p === '24h'
                            ? t('exp24h')
                            : p === '7d'
                              ? t('exp7d')
                              : p === '30d'
                                ? t('exp30d')
                                : t('expCustom')}
                    </button>
                  ))}
                </div>
                {expPreset === 'custom' && (
                  <input
                    type='datetime-local'
                    value={expCustom}
                    onInput={e => setExpCustom((e.target as HTMLInputElement).value)}
                    className='sink-input py-1 text-xs'
                  />
                )}
                <div className='relative'>
                  <IconLock className='pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400' />
                  <input
                    type='text'
                    value={password}
                    onInput={e => {
                      const val = (e.target as HTMLInputElement).value;
                      setPassword(val);
                      if (val.trim()) setClearExistingPassword(false);
                    }}
                    placeholder={
                      isEdit && hasExistingPassword
                        ? clearExistingPassword
                          ? t('passwordClearedHint')
                          : formatMaskedPasswordHint(targetLink?.password)
                            ? `${t('passwordKeepPlaceholder')} (${formatMaskedPasswordHint(targetLink?.password)})`
                            : t('passwordKeepPlaceholder')
                        : t('passwordPlaceholder')
                    }
                    className={`sink-input py-1 pl-8 text-xs ${
                      isEdit && hasExistingPassword && !password.trim() ? 'pr-20' : ''
                    }`}
                  />
                  {isEdit && hasExistingPassword && !password.trim() && (
                    <button
                      type='button'
                      onClick={() => setClearExistingPassword(v => !v)}
                      className={`absolute right-1.5 top-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                        clearExistingPassword
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-red-50 hover:text-red-600 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-red-950/50 dark:hover:text-red-400'
                      }`}
                    >
                      {clearExistingPassword ? t('keepPasswordBtn') : t('clearPasswordBtn')}
                    </button>
                  )}
                </div>
              </div>
            </AccordionRow>

            {/* UTM Builder */}
            <AccordionRow
              icon={<IconLink className='h-3.5 w-3.5' />}
              title={t('groupUtm')}
              count={badgeCount.utm}
              open={openGroups.utm}
              onToggle={() => toggleGroup('utm')}
            >
              <div className='space-y-2'>
                {state.preferences.utmPresets.length > 0 && (
                  <div className='flex flex-wrap gap-1'>
                    {state.preferences.utmPresets.map(preset => (
                      <button
                        key={preset.id}
                        type='button'
                        onClick={() => setUtm({ ...utm, ...preset.params })}
                        className='rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 hover:border-emerald-400 hover:text-emerald-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                )}
                <div className='grid grid-cols-2 gap-1.5'>
                  <input
                    value={utm.utm_source || ''}
                    onInput={e => setUtm({ ...utm, utm_source: (e.target as HTMLInputElement).value })}
                    placeholder={t('utmSource')}
                    className='sink-input py-1 text-xs'
                  />
                  <input
                    value={utm.utm_medium || ''}
                    onInput={e => setUtm({ ...utm, utm_medium: (e.target as HTMLInputElement).value })}
                    placeholder={t('utmMedium')}
                    className='sink-input py-1 text-xs'
                  />
                  <input
                    value={utm.utm_campaign || ''}
                    onInput={e => setUtm({ ...utm, utm_campaign: (e.target as HTMLInputElement).value })}
                    placeholder={t('utmCampaign')}
                    className='sink-input py-1 text-xs'
                  />
                  <input
                    value={utm.utm_term || ''}
                    onInput={e => setUtm({ ...utm, utm_term: (e.target as HTMLInputElement).value })}
                    placeholder={t('utmTerm')}
                    className='sink-input py-1 text-xs'
                  />
                </div>
                <input
                  value={utm.utm_content || ''}
                  onInput={e => setUtm({ ...utm, utm_content: (e.target as HTMLInputElement).value })}
                  placeholder={t('utmContent')}
                  className='sink-input py-1 text-xs'
                />
                <div className='flex items-center gap-1.5'>
                  <button
                    type='button'
                    onClick={handleApplyUtm}
                    className='sink-btn-secondary py-1 text-[11px]'
                  >
                    {t('utmApply')}
                  </button>
                  <input
                    value={newPresetName}
                    onInput={e => setNewPresetName((e.target as HTMLInputElement).value)}
                    placeholder={t('utmPresetNamePlaceholder')}
                    className='sink-input flex-1 py-1 text-[11px]'
                  />
                  <button
                    type='button'
                    onClick={handleSaveUtmPreset}
                    disabled={!newPresetName.trim()}
                    className='sink-btn-secondary py-1 text-[11px]'
                  >
                    {t('save')}
                  </button>
                </div>
              </div>
            </AccordionRow>

            {/* OpenGraph */}
            <AccordionRow
              icon={<IconSparkles className='h-3.5 w-3.5' />}
              title={t('groupOg')}
              count={badgeCount.og}
              open={openGroups.og}
              onToggle={() => toggleGroup('og')}
            >
              <div className='space-y-2'>
                <div className='flex items-center gap-1.5'>
                  {initialTitle && (
                    <button
                      type='button'
                      onClick={() => setOgTitle(initialTitle)}
                      className='sink-btn-secondary py-1 text-[11px]'
                    >
                      {t('ogAutoFillTab')}
                    </button>
                  )}
                  <button
                    type='button'
                    onClick={handleAiOg}
                    disabled={aiOgLoading || !isHttpUrl(url)}
                    className='sink-btn-secondary py-1 text-[11px]'
                  >
                    {aiOgLoading ? (
                      <IconSpinner className='h-3 w-3 animate-spin' />
                    ) : (
                      <IconSparkles className='h-3 w-3' />
                    )}
                    {t('ogAiGenerate')}
                  </button>
                </div>
                <input
                  value={ogTitle}
                  onInput={e => setOgTitle((e.target as HTMLInputElement).value)}
                  placeholder={t('ogTitlePlaceholder')}
                  className='sink-input py-1 text-xs'
                />
                <textarea
                  rows={2}
                  value={ogDesc}
                  onInput={e => setOgDesc((e.target as HTMLTextAreaElement).value)}
                  placeholder={t('ogDescriptionPlaceholder')}
                  className='sink-input resize-none py-1 text-xs'
                />
                <input
                  type='url'
                  value={ogImage}
                  onInput={e => setOgImage((e.target as HTMLInputElement).value)}
                  placeholder={t('ogImagePlaceholder')}
                  className='sink-input py-1 text-xs'
                />
                <label className='flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300'>
                  <input
                    type='checkbox'
                    checked={disableOg}
                    onChange={e => setDisableOg((e.target as HTMLInputElement).checked)}
                    className='rounded accent-emerald-600'
                  />
                  {t('ogDisable')}
                </label>

                {!disableOg && (ogTitle.trim() || ogDesc.trim() || ogImage.trim()) && (
                  <div className='space-y-1 pt-1'>
                    <div className='text-[10px] font-medium uppercase tracking-wide text-zinc-400'>
                      {t('ogLivePreview')}
                    </div>
                    <div className='overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900'>
                      {isHttpUrl(ogImage) && (
                        <img
                          src={ogImage}
                          alt={ogTitle || 'OG'}
                          className='h-28 w-full object-cover'
                        />
                      )}
                      <div className='space-y-0.5 p-2.5'>
                        <div className='truncate font-mono text-[10px] uppercase text-zinc-400'>
                          {shortPreviewHost}
                        </div>
                        <div className='truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100'>
                          {ogTitle.trim() || initialTitle || url}
                        </div>
                        {ogDesc.trim() && (
                          <div className='line-clamp-2 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400'>
                            {ogDesc.trim()}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </AccordionRow>

            {/* Smart Routing & Behavior */}
            <AccordionRow
              icon={<IconGlobe className='h-3.5 w-3.5' />}
              title={t('groupRouting')}
              count={badgeCount.routing}
              open={openGroups.routing}
              onToggle={() => toggleGroup('routing')}
            >
              <div className='space-y-2.5'>
                <div className='grid grid-cols-2 gap-1.5 text-xs'>
                  <label className='flex cursor-pointer items-center gap-1.5 text-zinc-700 dark:text-zinc-300'>
                    <input
                      type='checkbox'
                      checked={cloaking}
                      onChange={e => setCloaking((e.target as HTMLInputElement).checked)}
                      className='rounded accent-emerald-600'
                    />
                    {t('cloaking')}
                  </label>
                  <label className='flex cursor-pointer items-center gap-1.5 text-zinc-700 dark:text-zinc-300'>
                    <input
                      type='checkbox'
                      checked={redirectWithQuery}
                      onChange={e =>
                        setRedirectWithQuery((e.target as HTMLInputElement).checked)
                      }
                      className='rounded accent-emerald-600'
                    />
                    {t('redirectWithQuery')}
                  </label>
                  <label className='flex cursor-pointer items-center gap-1.5 text-zinc-700 dark:text-zinc-300'>
                    <input
                      type='checkbox'
                      checked={proxy}
                      onChange={e => setProxy((e.target as HTMLInputElement).checked)}
                      className='rounded accent-emerald-600'
                    />
                    {t('proxy')}
                  </label>
                  <label className='flex cursor-pointer items-center gap-1.5 text-zinc-700 dark:text-zinc-300'>
                    <input
                      type='checkbox'
                      checked={unsafe}
                      onChange={e => setUnsafe((e.target as HTMLInputElement).checked)}
                      className='rounded accent-emerald-600'
                    />
                    {t('unsafe')}
                  </label>
                </div>
                <input
                  type='url'
                  value={apple}
                  onInput={e => setApple((e.target as HTMLInputElement).value)}
                  placeholder={t('iosUrl')}
                  className='sink-input py-1 text-xs'
                />
                <input
                  type='url'
                  value={google}
                  onInput={e => setGoogle((e.target as HTMLInputElement).value)}
                  placeholder={t('androidUrl')}
                  className='sink-input py-1 text-xs'
                />
                <div className='space-y-1.5'>
                  <div className='flex items-center justify-between'>
                    <span className='text-[11px] font-medium text-zinc-500'>
                      {t('geoRouting')}
                    </span>
                    <button
                      type='button'
                      onClick={() =>
                        setGeoRows(prev => [...prev, { country: '', url: '' }])
                      }
                      className='inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-600 hover:underline dark:text-emerald-400'
                    >
                      <IconPlus className='h-3 w-3' />
                      {t('geoAddRule')}
                    </button>
                  </div>
                  {geoRows.map((row, idx) => (
                    <div key={idx} className='flex items-center gap-1.5'>
                      <input
                        maxLength={2}
                        value={row.country}
                        onInput={e => {
                          const v = (e.target as HTMLInputElement).value.toUpperCase();
                          setGeoRows(prev =>
                            prev.map((r, i) => (i === idx ? { ...r, country: v } : r))
                          );
                        }}
                        placeholder={t('geoCountryPlaceholder')}
                        className='sink-input w-14 py-1 text-center font-mono text-xs uppercase'
                      />
                      <input
                        type='url'
                        value={row.url}
                        onInput={e => {
                          const v = (e.target as HTMLInputElement).value;
                          setGeoRows(prev =>
                            prev.map((r, i) => (i === idx ? { ...r, url: v } : r))
                          );
                        }}
                        placeholder={t('geoUrlPlaceholder')}
                        className='sink-input flex-1 py-1 text-xs'
                      />
                      <button
                        type='button'
                        onClick={() =>
                          setGeoRows(prev => prev.filter((_, i) => i !== idx))
                        }
                        className='sink-btn-ghost p-1 text-red-500'
                      >
                        <IconTrash className='h-3.5 w-3.5' />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </AccordionRow>
          </div>
        </div>
      </AnimatedCollapse>

      {/* Inline Error */}
      {error && (
        <div className='flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'>
          <IconAlert className='mt-0.5 h-3.5 w-3.5 shrink-0' />
          <span>{error}</span>
        </div>
      )}

      {/* Submit Actions (non-compact modal mode; compact mode renders Submit inside the right column beside QR) */}
      {!compact && (
        <div className='flex items-center gap-2 pt-0.5'>
          {isEdit && (
            <button
              type='button'
              onClick={handleCancelEdit}
              className='sink-btn-secondary py-2'
            >
              {t('cancel')}
            </button>
          )}
          <button
            type='submit'
            disabled={submitting || !url.trim()}
            className='sink-btn-primary w-full py-2 font-semibold'
          >
            {submitting && <IconSpinner className='h-4 w-4 animate-spin' />}
            {submitting
              ? t('creating')
              : isEdit
                ? t('saveChanges')
                : state.preferences.autoCopyOnCreate
                  ? t('createAndCopy')
                  : t('createShortLink')}
          </button>
        </div>
      )}
    </form>
  );
};

interface AccordionRowProps {
  icon: preact.ComponentChildren;
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: preact.ComponentChildren;
}

const AccordionRow = ({
  icon,
  title,
  count,
  open,
  onToggle,
  children,
}: AccordionRowProps) => (
  <div>
    <button
      type='button'
      onClick={onToggle}
      aria-expanded={open}
      className='flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100/80 dark:text-zinc-300 dark:hover:bg-zinc-800/50'
    >
      <span className='flex items-center gap-2'>
        <span className='text-zinc-400'>{icon}</span>
        {title}
        {count > 0 && (
          <span className='rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-emerald-700 tabular-nums dark:bg-emerald-900/50 dark:text-emerald-300'>
            {count}
          </span>
        )}
      </span>
      <IconChevronDown
        className={`h-3.5 w-3.5 text-zinc-400 transition-transform duration-150 ${
          open ? 'rotate-0' : '-rotate-90'
        }`}
      />
    </button>
    <AnimatedCollapse open={open}>
      <div className='px-3 pb-3 pt-1'>{children}</div>
    </AnimatedCollapse>
  </div>
);
