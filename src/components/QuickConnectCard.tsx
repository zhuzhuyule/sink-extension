import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { SinkApiClient, SinkApiError } from '@src/services/sink-api';
import { useAppState, useToast } from '@src/state/store';
import type { SinkInstance } from '@src/types/sink';
import {
  type DashboardTabCandidate,
  findOpenDashboardTabs,
  focusTab,
  getCurrentExtensionTab,
  needsExtensionReload,
  openExtensionsReloadPage,
  openOrFocusTab,
  probeDashboardTabToken,
  requestOriginPermission,
  sendRuntimeMessage,
} from '@src/util/browser';
import {
  cleanHostInput,
  getDisplayHost,
  normalizeInstanceUrl,
  parseInstanceUrlInput,
  parseSmartConnectInput,
  sanitizeSiteToken,
  type SmartConnectParsed,
} from '@src/util/url';
import { AnimatedCollapse } from './AnimatedCollapse';
import {
  IconAlert,
  IconBrandMark,
  IconChevronDown,
  IconExternal,
  IconEye,
  IconEyeOff,
  IconShield,
  IconSpinner,
} from './Icons';

interface QuickConnectCardProps {
  editingInstance?: SinkInstance | null;
  compact?: boolean;
  embeddedInModal?: boolean;
  onSuccess?: (instance: SinkInstance) => void;
  onCancel?: () => void;
}

interface ReadyDashboardTab {
  candidate: DashboardTabCandidate;
  token: string;
}

export const QuickConnectCard = ({
  editingInstance = null,
  compact = false,
  embeddedInModal = false,
  onSuccess,
  onCancel,
}: QuickConnectCardProps) => {
  const { t } = useI18n();
  const { state, saveInstance } = useAppState();
  const { showToast } = useToast();

  const initialParsedUrl = parseInstanceUrlInput(editingInstance?.url || '', 'https');
  const reloadNeeded = needsExtensionReload();

  const [protocol, setProtocol] = useState<'https' | 'http'>(initialParsedUrl.protocol);
  const [hostInput, setHostInput] = useState(initialParsedUrl.hostInput);
  const [token, setToken] = useState(editingInstance?.token || '');
  const [showToken, setShowToken] = useState(false);

  const [name, setName] = useState(editingInstance?.name || '');
  const [customDomains, setCustomDomains] = useState(
    (editingInstance?.customDomains || []).join(', ')
  );
  const [cfId, setCfId] = useState(editingInstance?.cfAccessClientId || '');
  const [cfSecret, setCfSecret] = useState(editingInstance?.cfAccessClientSecret || '');

  const hasInitialAdvanced = Boolean(
    editingInstance &&
      (editingInstance.cfAccessClientId ||
        editingInstance.cfAccessClientSecret ||
        (editingInstance.customDomains && editingInstance.customDomains.length > 0) ||
        (editingInstance.name &&
          editingInstance.name !== getDisplayHost(editingInstance.url)))
  );
  const [advancedOpen, setAdvancedOpen] = useState(hasInitialAdvanced);

  const [readyTabs, setReadyTabs] = useState<ReadyDashboardTab[]>([]);
  const [waitingHost, setWaitingHost] = useState<string | null>(null);
  const [syncingWeb, setSyncingWeb] = useState(false);
  const [infoHint, setInfoHint] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);
  const tokenInputRef = useRef<HTMLInputElement>(null);
  const watchTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const watchTabIdRef = useRef<number | null>(null);

  const stopLocalWatch = (notifyBackground = false) => {
    if (watchTimerRef.current) {
      clearInterval(watchTimerRef.current);
      watchTimerRef.current = null;
    }
    if (notifyBackground && watchTabIdRef.current !== null) {
      void sendRuntimeMessage({
        type: 'sink:cancel-dashboard-watch',
        tabId: watchTabIdRef.current,
      });
    }
    watchTabIdRef.current = null;
    setWaitingHost(null);
  };

  useEffect(() => {
    return () => {
      if (watchTimerRef.current) {
        clearInterval(watchTimerRef.current);
        watchTimerRef.current = null;
      }
    };
  }, []);

  // Proactively probe already-open Sink /dashboard tabs so logged-in sessions can import in 1 click
  useEffect(() => {
    if (editingInstance || reloadNeeded) return;
    let active = true;

    (async () => {
      const candidates = await findOpenDashboardTabs();
      if (!active || candidates.length === 0) return;

      const existingOrigins = new Set(
        state.instances.map(inst => normalizeInstanceUrl(inst.url))
      );
      const fresh = candidates.filter(c => !existingOrigins.has(c.instanceUrl));
      if (fresh.length === 0) return;

      // Auto-prefill the domain from the open dashboard tab if input is empty
      setHostInput(prev => {
        if (prev.trim()) return prev;
        const parts = parseInstanceUrlInput(fresh[0].instanceUrl, 'https');
        setProtocol(parts.protocol);
        return parts.hostInput;
      });

      const probed = await Promise.all(
        fresh.map(async candidate => {
          const probe = await probeDashboardTabToken(candidate.tabId);
          return probe?.token ? { candidate, token: probe.token } : null;
        })
      );
      if (!active) return;
      setReadyTabs(probed.filter((item): item is ReadyDashboardTab => item !== null));
    })();

    return () => {
      active = false;
    };
  }, [editingInstance, reloadNeeded, state.instances]);

  const effectiveUrl = hostInput.trim()
    ? parseInstanceUrlInput(hostInput, protocol).normalizedUrl
    : '';

  const applySmartParsed = (parsed: SmartConnectParsed): boolean => {
    if (parsed.matchedFields === 0) return false;
    if (parsed.url) {
      const urlParts = parseInstanceUrlInput(parsed.url, protocol);
      setProtocol(urlParts.protocol);
      setHostInput(urlParts.hostInput);
    }
    if (parsed.token) {
      setToken(parsed.token);
    }
    if (parsed.name) {
      setName(parsed.name);
      setAdvancedOpen(true);
    }
    if (parsed.customDomains && parsed.customDomains.length > 0) {
      setCustomDomains(parsed.customDomains.join(', '));
      setAdvancedOpen(true);
    }
    if (parsed.cfAccessClientId) {
      setCfId(parsed.cfAccessClientId);
      setAdvancedOpen(true);
    }
    if (parsed.cfAccessClientSecret) {
      setCfSecret(parsed.cfAccessClientSecret);
      setAdvancedOpen(true);
    }
    setError(null);
    setInfoHint(null);
    showToast(t('smartPasteApplied', { count: parsed.matchedFields }), 'success');
    return true;
  };

  // Silent smart paste anywhere inside the form (.env, curl, CF Access headers, sink://, JSON)
  const handleFieldPasteRef = useRef<(e: ClipboardEvent) => void>(() => {});
  handleFieldPasteRef.current = (e: ClipboardEvent) => {
    const text = e.clipboardData?.getData('text') || '';
    const parsed = parseSmartConnectInput(text);
    if (!parsed) return;
    e.preventDefault();
    applySmartParsed(parsed);
  };

  useLayoutEffect(() => {
    const formEl = formRef.current;
    if (!formEl) return;
    const listener = (e: Event) => handleFieldPasteRef.current(e as ClipboardEvent);
    formEl.addEventListener('paste', listener);
    return () => formEl.removeEventListener('paste', listener);
  }, []);

  const handleHostInput = (rawVal: string) => {
    setError(null);
    setInfoHint(null);
    const parsed = parseInstanceUrlInput(rawVal, protocol);
    if (parsed.hasExplicitProtocol) {
      setProtocol(parsed.protocol);
      setHostInput(parsed.hostInput);
      return;
    }
    if (parsed.protocol !== protocol && parsed.hostInput) {
      setProtocol(parsed.protocol);
    }
    setHostInput(parsed.hostInput);
  };

  const handleHostBlur = () => {
    if (!hostInput.trim()) return;
    const parsed = parseInstanceUrlInput(hostInput, protocol);
    const cleaned = cleanHostInput(parsed.hostInput);
    setProtocol(parsed.protocol);
    setHostInput(cleaned);
  };

  const verifyAndSave = async (
    targetUrl: string,
    targetToken: string,
    options?: { successMessage?: string }
  ) => {
    const cleanToken = sanitizeSiteToken(targetToken);
    if (!cleanToken) {
      setError(t('errTokenRequired'));
      tokenInputRef.current?.focus();
      return;
    }

    setLoading(true);
    setError(null);
    setInfoHint(null);

    try {
      const client = new SinkApiClient({
        url: targetUrl,
        token: cleanToken,
        cfAccessClientId: cfId.trim() || undefined,
        cfAccessClientSecret: cfSecret.trim() || undefined,
      });

      const probe = await client.probeInstance();
      const extraDomains = customDomains
        .split(',')
        .map(d => d.trim())
        .filter(Boolean);

      const saved = await saveInstance(
        {
          id: editingInstance?.id,
          name: name.trim() || getDisplayHost(targetUrl) || 'Sink',
          url: targetUrl,
          token: cleanToken,
          cfAccessClientId: cfId.trim() || undefined,
          cfAccessClientSecret: cfSecret.trim() || undefined,
          customDomains: extraDomains,
          discoveredDomains: probe.config?.domains || [],
          userEmail: probe.verify?.userEmail,
          isAdmin: probe.verify?.isAdmin,
          linkProxyEnabled: probe.config?.linkProxyEnabled,
          maxUrlLength: probe.config?.maxUrlLength,
          disableOg: probe.verify?.disableOg,
          redirectWithQuery: probe.verify?.redirectWithQuery,
          lastVerifiedAt: Math.floor(Date.now() / 1000),
          legacyMode: probe.legacyMode,
        },
        true
      );

      stopLocalWatch(true);
      showToast(options?.successMessage || t('connected'), 'success');
      onSuccess?.(saved);
    } catch (err) {
      if (err instanceof SinkApiError) {
        if (err.code === 'access') {
          setAdvancedOpen(true);
          setError(t('errAccess'));
        } else if (err.code === 'unauthorized') {
          setError(
            err.detail && err.detail !== 'Unauthorized' && err.detail !== 'HTTP 401'
              ? `${t('errUnauthorized')} (${err.detail})`
              : t('errUnauthorized')
          );
        } else if (err.code === 'rateLimited') {
          setError(t('errRateLimited'));
        } else if (err.code === 'network') {
          setError(reloadNeeded ? t('reloadExtNeededDesc') : t('errNetwork'));
        } else {
          setError(err.detail || err.message);
        }
      } else {
        setError(t('errUnknown'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    const normalized = effectiveUrl;
    if (!normalized) {
      setError(t('errInvalidUrl'));
      urlInputRef.current?.focus();
      return;
    }
    if (!sanitizeSiteToken(token)) {
      setError(t('errTokenRequired'));
      tokenInputRef.current?.focus();
      return;
    }
    const granted = await requestOriginPermission(normalized);
    if (!granted) {
      setError(t('permissionDenied'));
      return;
    }
    await verifyAndSave(normalized, token);
  };

  const handleDirectImport = async (ready: ReadyDashboardTab) => {
    const granted = await requestOriginPermission(ready.candidate.instanceUrl);
    if (!granted) {
      setError(t('permissionDenied'));
      return;
    }
    const parts = parseInstanceUrlInput(ready.candidate.instanceUrl, protocol);
    setProtocol(parts.protocol);
    setHostInput(parts.hostInput);
    setToken(ready.token);
    await verifyAndSave(ready.candidate.instanceUrl, ready.token, {
      successMessage: t('webSyncSuccess'),
    });
  };

  const handleOpenWebDashboardLogin = async () => {
    const targetUrl = effectiveUrl;
    if (!targetUrl) {
      setError(t('webSyncEnterUrlFirst'));
      urlInputRef.current?.focus();
      return;
    }

    if (reloadNeeded) {
      setError(t('reloadExtNeededDesc'));
      return;
    }

    setError(null);
    setInfoHint(null);
    setSyncingWeb(true);

    try {
      // Request per-origin host permission immediately inside user gesture
      const granted = await requestOriginPermission(targetUrl);
      if (!granted) {
        setError(t('permissionDenied'));
        return;
      }

      const openTabs = await findOpenDashboardTabs();
      const matchedTab = openTabs.find(tab => tab.instanceUrl === targetUrl);

      if (matchedTab) {
        const immediateProbe = await probeDashboardTabToken(matchedTab.tabId);
        if (immediateProbe?.token) {
          setToken(immediateProbe.token);
          await verifyAndSave(targetUrl, immediateProbe.token, {
            successMessage: t('webSyncSuccess'),
          });
          return;
        }
        if (immediateProbe?.isAuthedWithoutSiteToken) {
          setInfoHint(t('webSyncCfSsoHint'));
          tokenInputRef.current?.focus();
          return;
        }
      }

      const openerTab = await getCurrentExtensionTab();
      const targetTab = await openOrFocusTab(
        `${targetUrl}/dashboard/login`,
        matchedTab?.tabId
      );

      if (!targetTab?.id) {
        setError(t('webSyncReadFailed'));
        return;
      }

      const tabId = targetTab.id;
      const host = getDisplayHost(targetUrl) || targetUrl;
      const extraDomains = customDomains
        .split(',')
        .map(d => d.trim())
        .filter(Boolean);

      // Background service worker watches the login tab even if Popup closes
      void sendRuntimeMessage({
        type: 'sink:watch-dashboard-login',
        tabId,
        openerTabId: openerTab?.id,
        instanceUrl: targetUrl,
        instanceName: name.trim() || undefined,
        customDomains: extraDomains,
        cfAccessClientId: cfId.trim() || undefined,
        cfAccessClientSecret: cfSecret.trim() || undefined,
      });

      stopLocalWatch(false);
      watchTabIdRef.current = tabId;
      setWaitingHost(host);

      let attempts = 0;
      let polling = false;
      watchTimerRef.current = setInterval(async () => {
        if (polling) return;
        polling = true;
        attempts += 1;
        try {
          if (attempts > 75) {
            stopLocalWatch(true);
            return;
          }
          const probe = await probeDashboardTabToken(tabId);
          if (!probe) return;
          if (probe.isAuthedWithoutSiteToken) {
            stopLocalWatch(true);
            setInfoHint(t('webSyncCfSsoHint'));
            if (openerTab?.id !== undefined) {
              await focusTab(openerTab.id);
            }
            tokenInputRef.current?.focus();
            return;
          }
          if (probe.token) {
            stopLocalWatch(true);
            setToken(probe.token);
            await verifyAndSave(targetUrl, probe.token, {
              successMessage: t('webSyncSuccess'),
            });
            if (openerTab?.id !== undefined) {
              await focusTab(openerTab.id);
            }
          }
        } finally {
          polling = false;
        }
      }, 1200);
    } finally {
      setSyncingWeb(false);
    }
  };

  const formContainerClass = compact
    ? 'space-y-2.5'
    : embeddedInModal
      ? 'space-y-4'
      : 'rounded-2xl border border-zinc-200/90 bg-white p-7 shadow-[0_1px_3px_rgba(15,23,42,0.03),0_12px_32px_-12px_rgba(15,23,42,0.06)] space-y-5 dark:border-zinc-800 dark:bg-surface-darkElevated';

  const primaryReadyTab = readyTabs[0] || null;

  return (
    <form ref={formRef} onSubmit={handleSubmit} className={formContainerClass}>
      {!editingInstance && !embeddedInModal && (
        <div className='text-center'>
          {!compact && (
            <div className='mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200/80 bg-zinc-50 text-zinc-900 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100'>
              <IconBrandMark className='h-8 w-8' />
            </div>
          )}
          <h2
            className={`font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 ${
              compact ? 'text-sm' : 'text-lg'
            }`}
          >
            {t('connectTitle')}
          </h2>
          <p
            className={`text-zinc-500 dark:text-zinc-400 ${
              compact ? 'mt-0.5 text-[11px]' : 'mt-1.5 text-xs leading-relaxed'
            }`}
          >
            {t('connectSubtitle')}
          </p>
        </div>
      )}

      {/* Explicit warning when local extension build updated manifest permissions but chrome://extensions wasn't reloaded */}
      {reloadNeeded && (
        <div className='flex items-center justify-between gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'>
          <div className='min-w-0'>
            <div className='font-semibold'>{t('reloadExtNeededTitle')}</div>
            <div className='mt-0.5 text-[11px] leading-snug opacity-90'>
              {t('reloadExtNeededDesc')}
            </div>
          </div>
          <button
            type='button'
            onClick={() => openExtensionsReloadPage()}
            className='shrink-0 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-amber-500'
          >
            {t('openExtensionsPage')}
          </button>
        </div>
      )}

      {/* Only shown when an open Sink dashboard tab ALREADY has a valid stored login token */}
      {!editingInstance && primaryReadyTab && (
        <div className='flex items-center justify-between gap-2 rounded-xl border border-emerald-200/90 bg-emerald-50/75 px-3 py-2 dark:border-emerald-900/60 dark:bg-emerald-950/30'>
          <div className='flex min-w-0 items-center gap-2'>
            <span className='h-2 w-2 shrink-0 rounded-full bg-emerald-500' />
            <div className='min-w-0'>
              <div className='text-[11px] font-medium text-emerald-900 dark:text-emerald-200'>
                {t('detectedDashboard')}
              </div>
              <div className='truncate font-mono text-[11px] text-emerald-700/90 dark:text-emerald-300/80'>
                {primaryReadyTab.candidate.host}
              </div>
            </div>
          </div>
          <button
            type='button'
            disabled={loading}
            onClick={() => handleDirectImport(primaryReadyTab)}
            className='shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-50'
          >
            {t('oneClickSync')}
          </button>
        </div>
      )}

      <div className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
        {/* Instance URL with integrated https/http prefix capsule */}
        <div>
          <label className='mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300'>
            {t('instanceUrl')} *
          </label>
          <div className='flex items-stretch overflow-hidden rounded-lg border border-zinc-200 bg-white transition-colors focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-900'>
            <button
              type='button'
              onClick={() => setProtocol(p => (p === 'https' ? 'http' : 'https'))}
              title={t('protocolToggleHint')}
              className='shrink-0 select-none border-r border-zinc-200 bg-zinc-50 px-2.5 font-mono text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-400 dark:hover:text-zinc-200'
            >
              {protocol}://
            </button>
            <input
              ref={urlInputRef}
              type='text'
              value={hostInput}
              onInput={e => handleHostInput((e.target as HTMLInputElement).value)}
              onBlur={handleHostBlur}
              placeholder={t('instanceUrlPlaceholder')}
              autoCapitalize='none'
              spellCheck={false}
              className={`min-w-0 flex-1 bg-transparent px-2.5 font-mono text-xs text-zinc-900 placeholder-zinc-400 dark:text-zinc-100 dark:placeholder-zinc-500 ${
                compact ? 'py-1.5' : 'py-2'
              }`}
              required
            />
          </div>
        </div>

        {/* Site Token + optional web login helper (only when no already-logged-in tab was found) */}
        <div>
          <div className='mb-1 flex items-center justify-between gap-2'>
            <label className='text-xs font-medium text-zinc-700 dark:text-zinc-300'>
              {t('siteToken')} *
            </label>
            {!primaryReadyTab && !editingInstance && (
              <button
                type='button'
                disabled={syncingWeb || loading}
                onClick={handleOpenWebDashboardLogin}
                className='inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50'
              >
                {syncingWeb && <IconSpinner className='h-3 w-3 animate-spin' />}
                <span>{t('syncFromWeb')}</span>
                <IconExternal className='h-3 w-3' />
              </button>
            )}
          </div>
          <div className='relative'>
            <input
              ref={tokenInputRef}
              type={showToken ? 'text' : 'password'}
              value={token}
              onInput={e => {
                setToken((e.target as HTMLInputElement).value);
                setError(null);
              }}
              placeholder={t('siteTokenPlaceholder')}
              autoCapitalize='none'
              spellCheck={false}
              className={`sink-input pr-9 font-mono text-xs ${
                compact ? 'py-1.5' : 'py-2'
              }`}
              required
            />
            <button
              type='button'
              onClick={() => setShowToken(v => !v)}
              title={showToken ? t('hideToken') : t('showToken')}
              className='absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
            >
              {showToken ? (
                <IconEyeOff className='h-3.5 w-3.5' />
              ) : (
                <IconEye className='h-3.5 w-3.5' />
              )}
            </button>
          </div>
        </div>

        {/* Plain 1-line note only after user explicitly clicked to open the web login tab */}
        {waitingHost && (
          <div className='flex items-center gap-2 rounded-lg border border-sky-200/80 bg-sky-50/70 px-2.5 py-1.5 text-[11px] text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-200'>
            <IconSpinner className='h-3 w-3 shrink-0 animate-spin text-sky-600 dark:text-sky-400' />
            <span className='leading-snug'>
              {t('waitingWebLogin', { host: waitingHost })}
            </span>
          </div>
        )}

        {/* Progressive disclosure for optional advanced fields */}
        <div className='rounded-xl border border-zinc-200/80 bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-900/40'>
          <button
            type='button'
            onClick={() => setAdvancedOpen(v => !v)}
            aria-expanded={advancedOpen}
            className={`flex w-full items-center justify-between px-3 text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 ${
              compact ? 'py-1.5' : 'py-2'
            }`}
          >
            <span className='flex items-center gap-1.5'>
              <IconShield className='h-3.5 w-3.5 opacity-75' />
              {t('advancedConnectOptions')}
            </span>
            <IconChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                advancedOpen ? 'rotate-0' : '-rotate-90'
              }`}
            />
          </button>

          <AnimatedCollapse open={advancedOpen}>
            <div className='space-y-2 border-t border-zinc-200/80 p-3 dark:border-zinc-800'>
              <div>
                <label className='mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400'>
                  {t('instanceName')}{' '}
                  <span className='opacity-60'>({t('optional')})</span>
                </label>
                <input
                  type='text'
                  value={name}
                  onInput={e => setName((e.target as HTMLInputElement).value)}
                  placeholder={t('instanceNamePlaceholder')}
                  className='sink-input text-xs'
                />
              </div>

              {(!compact || editingInstance) && (
                <div>
                  <label className='mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400'>
                    {t('customDomains')}
                  </label>
                  <input
                    type='text'
                    value={customDomains}
                    onInput={e => setCustomDomains((e.target as HTMLInputElement).value)}
                    placeholder={t('customDomainsPlaceholder')}
                    className='sink-input font-mono text-xs'
                  />
                </div>
              )}

              <div className='space-y-1.5 pt-0.5'>
                <div className='text-[11px] font-medium text-zinc-600 dark:text-zinc-400'>
                  {t('cfAccessTitle')}
                </div>
                <input
                  type='text'
                  value={cfId}
                  onInput={e => setCfId((e.target as HTMLInputElement).value)}
                  placeholder={t('cfAccessClientId')}
                  className='sink-input font-mono text-xs'
                />
                <input
                  type='password'
                  value={cfSecret}
                  onInput={e => setCfSecret((e.target as HTMLInputElement).value)}
                  placeholder={t('cfAccessClientSecret')}
                  className='sink-input font-mono text-xs'
                />
              </div>
            </div>
          </AnimatedCollapse>
        </div>
      </div>

      {infoHint && (
        <div className='flex items-start gap-2 rounded-xl border border-amber-200/90 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'>
          <IconAlert className='mt-0.5 h-3.5 w-3.5 shrink-0' />
          <span>{infoHint}</span>
        </div>
      )}

      {error && (
        <div className='flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'>
          <IconAlert className='mt-0.5 h-3.5 w-3.5 shrink-0' />
          <span>{error}</span>
        </div>
      )}

      <div className='flex items-center gap-2 pt-0.5'>
        {onCancel && (
          <button
            type='button'
            onClick={onCancel}
            className={`sink-btn-secondary ${compact ? 'py-2' : 'py-2.5'}`}
          >
            {t('cancel')}
          </button>
        )}
        <button
          type='submit'
          disabled={loading}
          className={`sink-btn-primary w-full font-medium ${
            compact ? 'py-2 text-xs' : 'py-2.5 text-sm'
          }`}
        >
          {loading && <IconSpinner className='h-4 w-4 animate-spin' />}
          {loading
            ? t('connecting')
            : editingInstance
              ? t('saveAndVerify')
              : t('verifyAndConnect')}
        </button>
      </div>
    </form>
  );
};
