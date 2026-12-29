import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  SPONSOR_API_BASE,
  SPONSOR_PRODUCT_ID,
  SPONSOR_URL,
} from '@src/constant';
import { useI18n } from '@src/i18n';
import { useToast } from '@src/state/store';
import { copyToClipboard } from '@src/util';
import { DEFAULT_QR_OPTIONS, renderQrSvg } from '@src/util/qr-engine';
import { AnimatedCollapse, useAnimatedPresence } from './AnimatedCollapse';
import {
  IconCheck,
  IconChevronDown,
  IconCopy,
  IconExternal,
  IconHeartSpark,
  IconSpinner,
  IconX,
} from './Icons';

interface SponsorChannels {
  githubSponsorsUrl: string;
  afdianUrl: string;
  kofiUrl: string;
  hasWechatQr: boolean;
  hasAlipayQr: boolean;
  cryptoEvmAddress: string;
  cryptoEvmNetworks: string;
}

interface SponsorConfigPayload {
  visitorCountry: string;
  channels: SponsorChannels;
}

type SponsorChannel = 'wechat' | 'alipay' | 'crypto' | 'kofi';

const DEFAULT_CRYPTO_NETWORKS = 'Base · BSC · Polygon · Arbitrum';
const MAINLAND_TIMEZONES = new Set(['Asia/Shanghai', 'Asia/Urumqi']);

let cachedSponsorConfig: SponsorConfigPayload | null = null;

function isValidHttpsUrl(url?: string): boolean {
  return typeof url === 'string' && /^https:\/\/\S+/i.test(url.trim());
}

function compactNetworks(raw?: string): string {
  const value = (raw || '').trim() || DEFAULT_CRYPTO_NETWORKS;
  return value.replace(/BNB Smart Chain \(BEP20\)/gi, 'BSC');
}

function resolveSmartDefaultChannel(
  visitorCountry: string,
  hasKofi: boolean
): SponsorChannel {
  const code = (visitorCountry || '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(code) && code !== 'XX' && code !== 'T1') {
    if (code === 'CN') return 'wechat';
    return hasKofi ? 'kofi' : 'wechat';
  }
  try {
    const tz =
      typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone || ''
        : '';
    const navLang =
      typeof navigator !== 'undefined' && navigator.language
        ? navigator.language.toLowerCase()
        : '';
    if (!tz && !navLang) return 'wechat';
    if (MAINLAND_TIMEZONES.has(tz) || navLang.startsWith('zh-cn')) {
      return 'wechat';
    }
    return hasKofi ? 'kofi' : 'wechat';
  } catch {
    return 'wechat';
  }
}

export function clearSponsorConfigCacheForTests(): void {
  cachedSponsorConfig = null;
}

interface SponsorModalProps {
  open: boolean;
  onClose: () => void;
}

export const SponsorModal = ({ open, onClose }: SponsorModalProps) => {
  const { t, locale } = useI18n();
  const { showToast } = useToast();
  const { present, visible } = useAnimatedPresence(open, 180);
  const backdropMouseDownRef = useRef<EventTarget | null>(null);

  const [config, setConfig] = useState<SponsorConfigPayload | null>(cachedSponsorConfig);
  const [channel, setChannel] = useState<SponsorChannel>('wechat');
  const [userPickedChannel, setUserPickedChannel] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [imgStatus, setImgStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  const [formOpen, setFormOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    setZoomed(false);
    setSubmitted(false);
    setFormError('');

    let active = true;
    if (cachedSponsorConfig) {
      setConfig(cachedSponsorConfig);
      if (!userPickedChannel) {
        setChannel(
          resolveSmartDefaultChannel(
            cachedSponsorConfig.visitorCountry,
            isValidHttpsUrl(cachedSponsorConfig.channels.kofiUrl)
          )
        );
      }
      return;
    }

    fetch(
      `${SPONSOR_API_BASE}/api/public/config?product=${encodeURIComponent(
        SPONSOR_PRODUCT_ID
      )}`,
      { headers: { Accept: 'application/json' } }
    )
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!active || !data?.channels) return;
        const normalized: SponsorConfigPayload = {
          visitorCountry:
            typeof data.visitorCountry === 'string' ? data.visitorCountry : '',
          channels: {
            githubSponsorsUrl: data.channels.githubSponsorsUrl || '',
            afdianUrl: data.channels.afdianUrl || '',
            kofiUrl: data.channels.kofiUrl || '',
            hasWechatQr: Boolean(data.channels.hasWechatQr),
            hasAlipayQr: Boolean(data.channels.hasAlipayQr),
            cryptoEvmAddress:
              typeof data.channels.cryptoEvmAddress === 'string'
                ? data.channels.cryptoEvmAddress.trim()
                : '',
            cryptoEvmNetworks:
              typeof data.channels.cryptoEvmNetworks === 'string'
                ? data.channels.cryptoEvmNetworks.trim()
                : DEFAULT_CRYPTO_NETWORKS,
          },
        };
        cachedSponsorConfig = normalized;
        setConfig(normalized);
        if (!userPickedChannel) {
          setChannel(
            resolveSmartDefaultChannel(
              normalized.visitorCountry,
              isValidHttpsUrl(normalized.channels.kofiUrl)
            )
          );
        }
      })
      .catch(() => {
        // Offline or unreachable: WeChat/Alipay direct QR & matrix link remain available
      });

    return () => {
      active = false;
    };
  }, [open, userPickedChannel]);

  useEffect(() => {
    if (!open) return;
    setZoomed(false);
    if (channel === 'wechat' || channel === 'alipay') {
      setImgStatus('loading');
    }
  }, [open, channel]);

  const channels = config?.channels;
  const hasCrypto = Boolean(channels?.cryptoEvmAddress);
  const hasKofi = isValidHttpsUrl(channels?.kofiUrl);

  const evmQrSvg = useMemo(() => {
    if (!present || !channels?.cryptoEvmAddress) return '';
    return renderQrSvg(channels.cryptoEvmAddress, {
      ...DEFAULT_QR_OPTIONS,
      logoMode: 'none',
      margin: 2,
      dotStyle: 'square',
      eyeStyle: 'square',
    });
  }, [present, channels?.cryptoEvmAddress]);

  if (!present) return null;

  const tabs: { id: SponsorChannel; label: string }[] = [
    { id: 'wechat', label: t('sponsorWechat') },
    { id: 'alipay', label: t('sponsorAlipay') },
  ];
  if (hasCrypto) {
    tabs.push({ id: 'crypto', label: t('sponsorCrypto') });
  }
  if (hasKofi) {
    tabs.push({ id: 'kofi', label: t('sponsorKofi') });
  }

  const qrImgUrl =
    channel === 'wechat' || channel === 'alipay'
      ? `${SPONSOR_API_BASE}/assets/qr/${channel}`
      : '';

  const handleCopyEvm = async () => {
    const addr = channels?.cryptoEvmAddress;
    if (!addr) return;
    await copyToClipboard(addr);
    showToast(t('copied'), 'success');
  };

  const handleSubmitNote = async (e: Event) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError(t('sponsorErrEmail'));
      return;
    }

    setSubmitting(true);
    setFormError('');
    setSubmitted(false);

    try {
      const res = await fetch(`${SPONSOR_API_BASE}/api/supporters/note`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product: SPONSOR_PRODUCT_ID,
          channel: channel === 'kofi' ? 'other' : channel,
          email: cleanEmail,
          note: note.trim(),
          website: '',
          locale: locale === 'en' ? 'en' : 'zh',
        }),
      });
      if (res.ok) {
        setSubmitted(true);
        setEmail('');
        setNote('');
        showToast(t('sponsorThankyouTitle'), 'success');
      } else if (res.status === 429) {
        setFormError(t('sponsorErrRate'));
      } else {
        const data = await res.json().catch(() => ({}));
        setFormError(data?.error || t('sponsorErrNetwork'));
      }
    } catch {
      setFormError(t('sponsorErrNetwork'));
    } finally {
      setSubmitting(false);
    }
  };

  const extLinks: { label: string; href: string }[] = [];
  if (isValidHttpsUrl(channels?.afdianUrl)) {
    extLinks.push({ label: t('sponsorAfdian'), href: channels!.afdianUrl.trim() });
  }
  if (isValidHttpsUrl(channels?.githubSponsorsUrl)) {
    extLinks.push({
      label: t('sponsorGithubSponsors'),
      href: channels!.githubSponsorsUrl.trim(),
    });
  }

  return (
    <div
      role='dialog'
      aria-modal='true'
      aria-label={t('sponsorModalTitle')}
      data-visible={visible ? 'true' : 'false'}
      onMouseDown={e => {
        backdropMouseDownRef.current = e.target;
      }}
      onClick={e => {
        const startedOnBackdrop =
          backdropMouseDownRef.current === null ||
          backdropMouseDownRef.current === e.currentTarget;
        backdropMouseDownRef.current = null;
        if (e.target === e.currentTarget && startedOnBackdrop) {
          onClose();
        }
      }}
      className='sink-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-sm'
    >
      <div className='sink-modal-card flex max-h-[calc(100vh-24px)] w-full max-w-[392px] flex-col overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-2xl dark:border-zinc-800 dark:bg-surface-darkElevated'>
        {/* Header */}
        <div className='flex shrink-0 items-start justify-between gap-2.5 border-b border-zinc-100 px-4 py-3 dark:border-zinc-800'>
          <div className='flex min-w-0 items-center gap-2.5'>
            <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-50 via-white to-amber-50/80 ring-1 ring-rose-200/60 dark:from-rose-950/50 dark:via-zinc-900 dark:to-amber-950/30 dark:ring-rose-800/40'>
              <IconHeartSpark className='h-4 w-4' />
            </span>
            <div className='min-w-0'>
              <div className='flex items-center gap-1.5'>
                <h3 className='truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100'>
                  {t('sponsorModalTitle')}
                </h3>
                <span className='rounded-full border border-emerald-200/80 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'>
                  sink-extension
                </span>
              </div>
              <p className='mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400'>
                {t('sponsorModalSub')}
              </p>
            </div>
          </div>
          <button
            type='button'
            onClick={onClose}
            aria-label={t('close')}
            className='sink-btn-ghost shrink-0'
          >
            <IconX className='h-4 w-4' />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className='min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3'>
          {/* Segmented Channel Tabs */}
          <div
            role='tablist'
            aria-label={t('sponsorModalTitle')}
            className={`grid gap-0.5 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800/80 ${
              tabs.length === 4
                ? 'grid-cols-4'
                : tabs.length === 3
                  ? 'grid-cols-3'
                  : 'grid-cols-2'
            }`}
          >
            {tabs.map(tabItem => {
              const active = channel === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type='button'
                  role='tab'
                  aria-selected={active}
                  onClick={() => {
                    setUserPickedChannel(true);
                    setChannel(tabItem.id);
                  }}
                  className={`whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                    active
                      ? 'bg-white text-emerald-700 shadow-sm dark:bg-zinc-900 dark:text-emerald-300'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {tabItem.label}
                </button>
              );
            })}
          </div>

          {/* Stage: WeChat / Alipay QR */}
          {(channel === 'wechat' || channel === 'alipay') && (
            <div className='flex min-h-[236px] flex-col items-center justify-center rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50'>
              {imgStatus === 'loading' && (
                <div className='flex flex-col items-center gap-2 py-12 text-xs text-zinc-400'>
                  <IconSpinner className='h-5 w-5 animate-spin text-emerald-600' />
                  <span>{t('sponsorQrLoading')}</span>
                </div>
              )}

              {imgStatus !== 'error' && (
                <img
                  key={qrImgUrl}
                  src={qrImgUrl}
                  alt={channel === 'wechat' ? t('sponsorWechat') : t('sponsorAlipay')}
                  title={t('sponsorQrZoomHint')}
                  decoding='async'
                  onLoad={() => setImgStatus('loaded')}
                  onError={() => setImgStatus('error')}
                  onClick={() => setZoomed(z => !z)}
                  className={`rounded-xl border border-zinc-200/80 bg-white object-contain shadow-sm transition-[width] duration-150 ${
                    imgStatus === 'loaded' ? 'block' : 'hidden'
                  } ${
                    zoomed ? 'w-[252px] cursor-zoom-out' : 'w-[196px] cursor-zoom-in'
                  }`}
                />
              )}

              {imgStatus === 'error' && (
                <div className='space-y-2.5 px-3 py-8 text-center'>
                  <p className='text-xs text-zinc-500 dark:text-zinc-400'>
                    {t('sponsorQrError')}
                  </p>
                  <a
                    href={SPONSOR_URL}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='sink-btn-primary inline-flex text-xs'
                  >
                    <span>{t('sponsorOpenMatrix')}</span>
                    <IconExternal className='h-3.5 w-3.5' />
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Stage: Crypto EVM */}
          {channel === 'crypto' && channels?.cryptoEvmAddress && (
            <div className='space-y-2.5'>
              <div className='flex min-h-[192px] items-center justify-center rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50'>
                <div
                  className='h-[172px] w-[172px] rounded-xl border border-zinc-200/80 bg-white p-2 shadow-sm'
                  // Safe local SVG generated deterministically by qr-engine.ts
                  dangerouslySetInnerHTML={{ __html: evmQrSvg }}
                />
              </div>
              <p className='rounded-lg border border-amber-200/80 border-l-2 border-l-amber-500 bg-amber-50/90 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200'>
                {t('sponsorCryptoNotice', {
                  networks: compactNetworks(channels.cryptoEvmNetworks),
                })}
              </p>
              <div className='rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50'>
                <div className='mb-1 text-[10.5px] font-medium text-zinc-500'>
                  {t('sponsorCryptoAddrLabel')}
                </div>
                <div className='flex items-center justify-between gap-2'>
                  <code className='min-w-0 flex-1 truncate font-mono text-[11.5px] text-zinc-900 dark:text-zinc-100'>
                    {channels.cryptoEvmAddress}
                  </code>
                  <button
                    type='button'
                    onClick={handleCopyEvm}
                    className='sink-btn-secondary shrink-0 px-2 py-1 text-[11px]'
                  >
                    <IconCopy className='h-3 w-3' />
                    <span>{t('sponsorCopyAddr')}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Stage: Global Pay (Ko-fi external checkout, MV3-safe without 3rd-party payment iframe) */}
          {channel === 'kofi' && hasKofi && (
            <div className='flex min-h-[210px] flex-col items-center justify-center gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-6 text-center dark:border-zinc-800 dark:bg-zinc-900/50'>
              <span className='flex h-11 w-11 items-center justify-center rounded-2xl bg-white ring-1 ring-zinc-200/80 shadow-sm dark:bg-zinc-800 dark:ring-zinc-700'>
                <IconHeartSpark className='h-5 w-5' />
              </span>
              <p className='max-w-[260px] text-xs leading-relaxed text-zinc-600 dark:text-zinc-300'>
                {t('sponsorKofiDesc')}
              </p>
              <a
                href={channels!.kofiUrl.trim()}
                target='_blank'
                rel='noopener noreferrer'
                className='sink-btn-primary px-4 py-2 text-xs'
              >
                <span>{t('sponsorKofiCta')}</span>
                <IconExternal className='h-3.5 w-3.5' />
              </a>
            </div>
          )}

          {/* Collapsible Email Registration (keeps Popup 1-screen without scrollbars) */}
          <div className='rounded-xl border border-zinc-200/80 bg-zinc-50/50 dark:border-zinc-800 dark:bg-zinc-900/30'>
            <button
              type='button'
              onClick={() => setFormOpen(o => !o)}
              aria-expanded={formOpen}
              className='flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11.5px] font-medium text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100'
            >
              <span className='truncate'>{t('sponsorEmailToggle')}</span>
              <IconChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform duration-150 ${
                  formOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatedCollapse open={formOpen}>
              <form
                onSubmit={handleSubmitNote}
                noValidate
                className='space-y-2 border-t border-zinc-200/70 px-3 py-2.5 dark:border-zinc-800'
              >
                <div>
                  <label className='mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400'>
                    {t('sponsorEmailLabel')}
                  </label>
                  <input
                    type='email'
                    value={email}
                    onInput={e => {
                      setEmail((e.target as HTMLInputElement).value);
                      if (formError) setFormError('');
                      if (submitted) setSubmitted(false);
                    }}
                    placeholder={t('sponsorEmailPlaceholder')}
                    className='sink-input py-1.5 text-xs'
                    required
                  />
                </div>
                <div>
                  <label className='mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400'>
                    {t('sponsorNoteLabel')}
                  </label>
                  <input
                    type='text'
                    maxLength={200}
                    value={note}
                    onInput={e => setNote((e.target as HTMLInputElement).value)}
                    placeholder={t('sponsorNotePlaceholder')}
                    className='sink-input py-1.5 text-xs'
                  />
                </div>

                {submitted && (
                  <div className='flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200'>
                    <IconCheck className='mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600' />
                    <div>
                      <div className='font-semibold'>{t('sponsorThankyouTitle')}</div>
                      <div className='mt-0.5 opacity-90'>{t('sponsorThankyouDesc')}</div>
                    </div>
                  </div>
                )}

                {formError && (
                  <p className='text-[11px] text-rose-600 dark:text-rose-400'>
                    {formError}
                  </p>
                )}

                <button
                  type='submit'
                  disabled={submitting}
                  className='sink-btn-primary w-full py-1.5 text-xs'
                >
                  {submitting ? t('sponsorSubmittingBtn') : t('sponsorSubmitBtn')}
                </button>
              </form>
            </AnimatedCollapse>
          </div>
        </div>

        {/* Footer: External channels + source-attributed link to support.ause.cc */}
        <div className='flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-100 bg-zinc-50/70 px-4 py-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400'>
          <div className='flex items-center gap-2.5'>
            {extLinks.map(item => (
              <a
                key={item.href}
                href={item.href}
                target='_blank'
                rel='noopener noreferrer'
                className='font-medium text-emerald-700 hover:underline dark:text-emerald-400'
              >
                {item.label} ↗
              </a>
            ))}
          </div>
          <a
            href={SPONSOR_URL}
            target='_blank'
            rel='noopener noreferrer'
            className='ml-auto inline-flex items-center gap-1 font-medium text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100'
          >
            <span>{t('sponsorOpenMatrix')}</span>
            <IconExternal className='h-3 w-3 opacity-75' />
          </a>
        </div>
      </div>
    </div>
  );
};
