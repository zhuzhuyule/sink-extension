import { useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { SinkApiClient, SinkApiError } from '@src/services/sink-api';
import { useAppState, useToast } from '@src/state/store';
import type { SinkInstance } from '@src/types/sink';
import { requestOriginPermission } from '@src/util/browser';
import { getDisplayHost, normalizeInstanceUrl } from '@src/util/url';
import {
  IconAlert,
  IconBrandMark,
  IconChevronDown,
  IconChevronRight,
  IconShield,
  IconSpinner,
} from './Icons';

interface QuickConnectCardProps {
  editingInstance?: SinkInstance | null;
  compact?: boolean;
  onSuccess?: (instance: SinkInstance) => void;
  onCancel?: () => void;
}

export const QuickConnectCard = ({
  editingInstance = null,
  compact = false,
  onSuccess,
  onCancel,
}: QuickConnectCardProps) => {
  const { t } = useI18n();
  const { saveInstance } = useAppState();
  const { showToast } = useToast();

  const [name, setName] = useState(editingInstance?.name || '');
  const [url, setUrl] = useState(editingInstance?.url || '');
  const [token, setToken] = useState(editingInstance?.token || '');
  const [customDomains, setCustomDomains] = useState(
    (editingInstance?.customDomains || []).join(', ')
  );
  const [cfOpen, setCfOpen] = useState(
    Boolean(editingInstance?.cfAccessClientId || editingInstance?.cfAccessClientSecret)
  );
  const [cfId, setCfId] = useState(editingInstance?.cfAccessClientId || '');
  const [cfSecret, setCfSecret] = useState(editingInstance?.cfAccessClientSecret || '');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    const normalized = normalizeInstanceUrl(url);
    if (!normalized) {
      setError(t('errInvalidUrl'));
      return;
    }
    if (!token.trim()) {
      setError(t('errTokenRequired'));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Request optional host permission strictly for the configured Sink origin
      const granted = await requestOriginPermission(normalized);
      if (!granted) {
        setError(t('permissionDenied'));
        setLoading(false);
        return;
      }

      const client = new SinkApiClient({
        url: normalized,
        token: token.trim(),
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
          name: name.trim() || getDisplayHost(normalized) || 'Sink',
          url: normalized,
          token: token.trim(),
          cfAccessClientId: cfId.trim() || undefined,
          cfAccessClientSecret: cfSecret.trim() || undefined,
          customDomains: extraDomains,
          discoveredDomains: probe.config?.domains || [],
          userEmail: probe.verify?.userEmail,
          isAdmin: probe.verify?.isAdmin,
          linkProxyEnabled: probe.config?.linkProxyEnabled,
          lastVerifiedAt: Math.floor(Date.now() / 1000),
          legacyMode: probe.legacyMode,
        },
        true
      );

      showToast(t('connected'), 'success');
      onSuccess?.(saved);
    } catch (err) {
      if (err instanceof SinkApiError) {
        if (err.code === 'unauthorized') setError(t('errUnauthorized'));
        else if (err.code === 'access') setError(t('errAccess'));
        else if (err.code === 'rateLimited') setError(t('errRateLimited'));
        else if (err.code === 'network') setError(t('errNetwork'));
        else setError(err.detail || err.message);
      } else {
        setError(t('errUnknown'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={compact ? 'space-y-3' : 'sink-card space-y-4 p-5'}
    >
      {!editingInstance && (
        <div className='text-center'>
          <div className='mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl text-zinc-900 dark:text-zinc-100'>
            <IconBrandMark className='h-9 w-9' />
          </div>
          <h2 className='text-base font-semibold text-zinc-900 dark:text-zinc-100'>
            {t('connectTitle')}
          </h2>
          <p className='mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400'>
            {t('connectSubtitle')}
          </p>
        </div>
      )}

      <div className='space-y-2.5'>
        <div>
          <label className='mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400'>
            {t('instanceName')} <span className='opacity-60'>({t('optional')})</span>
          </label>
          <input
            type='text'
            value={name}
            onInput={e => setName((e.target as HTMLInputElement).value)}
            placeholder={t('instanceNamePlaceholder')}
            className='sink-input text-xs'
          />
        </div>

        <div>
          <label className='mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400'>
            {t('instanceUrl')} *
          </label>
          <input
            type='text'
            value={url}
            onInput={e => {
              setUrl((e.target as HTMLInputElement).value);
              setError(null);
            }}
            placeholder={t('instanceUrlPlaceholder')}
            className='sink-input font-mono text-xs'
            required
          />
        </div>

        <div>
          <label className='mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400'>
            {t('siteToken')} *
          </label>
          <input
            type='password'
            value={token}
            onInput={e => {
              setToken((e.target as HTMLInputElement).value);
              setError(null);
            }}
            placeholder={t('siteTokenPlaceholder')}
            className='sink-input font-mono text-xs'
            required
          />
        </div>

        {!compact && (
          <div>
            <label className='mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400'>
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

        <div className='rounded-lg border border-zinc-200 dark:border-zinc-800'>
          <button
            type='button'
            onClick={() => setCfOpen(v => !v)}
            className='flex w-full items-center justify-between px-2.5 py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
          >
            <span className='flex items-center gap-1.5'>
              <IconShield className='h-3.5 w-3.5' />
              {t('cfAccessTitle')}
            </span>
            {cfOpen ? (
              <IconChevronDown className='h-3.5 w-3.5' />
            ) : (
              <IconChevronRight className='h-3.5 w-3.5' />
            )}
          </button>
          {cfOpen && (
            <div className='space-y-2 border-t border-zinc-200 p-2.5 dark:border-zinc-800'>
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
          )}
        </div>
      </div>

      {error && (
        <div className='flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'>
          <IconAlert className='mt-0.5 h-3.5 w-3.5 shrink-0' />
          <span>{error}</span>
        </div>
      )}

      <div className='flex items-center gap-2'>
        {onCancel && (
          <button
            type='button'
            onClick={onCancel}
            className='sink-btn-secondary py-2'
          >
            {t('cancel')}
          </button>
        )}
        <button
          type='submit'
          disabled={loading}
          className='sink-btn-primary w-full py-2 font-semibold'
        >
          {loading && <IconSpinner className='h-4 w-4 animate-spin' />}
          {loading ? t('connecting') : t('verifyAndConnect')}
        </button>
      </div>
    </form>
  );
};
