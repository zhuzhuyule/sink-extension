import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { SinkApiClient } from '@src/services/sink-api';
import { useToast } from '@src/state/store';
import type { SinkInstance, SinkLink } from '@src/types/sink';
import {
  copyBlobToClipboard,
  copyToClipboard,
  downloadDataUrl,
  downloadTextFile,
} from '@src/util';
import {
  analyzeAndCreateQr,
  buildEmailPayload,
  buildSmsPayload,
  buildVCardPayload,
  buildWifiPayload,
  decodeQrFromBlobOrUrl,
  DEFAULT_QR_OPTIONS,
  QR_COLOR_PRESETS,
  renderQrCanvas,
  renderQrSvg,
  type QrCardStyle,
  type QrDotStyle,
  type QrEyeStyle,
  type QrLogoMode,
  type QrStyleOptions,
  type QrTemplateType,
} from '@src/util/qr-engine';
import { buildShortUrl, isHttpUrl } from '@src/util/url';
import {
  IconAlert,
  IconCheck,
  IconCopy,
  IconDownload,
  IconExternal,
  IconQr,
  IconSparkles,
  IconSpinner,
  IconUpload,
} from './Icons';

interface QRStudioPanelProps {
  initialMode?: 'generate' | 'decode' | 'batch';
  initialUrl?: string;
  initialTitle?: string;
  initialDecodeImageUrl?: string;
  instance?: SinkInstance | null;
  links?: SinkLink[];
  showBatchTab?: boolean;
  lockedContent?: boolean;
  onShortLinkCreated?: (link: SinkLink) => void;
  onSendToShorten?: (url: string) => void;
}

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const QRStudioPanel = ({
  initialMode = 'generate',
  initialUrl = '',
  initialTitle = '',
  initialDecodeImageUrl = '',
  instance = null,
  links = [],
  showBatchTab = false,
  lockedContent = false,
  onShortLinkCreated,
  onSendToShorten,
}: QRStudioPanelProps) => {
  const { t } = useI18n();
  const { showToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const decodeInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<'generate' | 'decode' | 'batch'>(initialMode);
  const [tpl, setTpl] = useState<QrTemplateType>('url');

  // Template fields
  const [urlValue, setUrlValue] = useState(initialUrl || 'https://sink.cool');
  const [textValue, setTextValue] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiEnc, setWifiEnc] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [wifiPwd, setWifiPwd] = useState('');
  const [wifiHidden, setWifiHidden] = useState(false);
  const [vcName, setVcName] = useState('');
  const [vcOrg, setVcOrg] = useState('');
  const [vcPhone, setVcPhone] = useState('');
  const [vcEmail, setVcEmail] = useState('');
  const [vcUrl, setVcUrl] = useState('');
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [smsPhone, setSmsPhone] = useState('');
  const [smsBody, setSmsBody] = useState('');

  // Styling options
  const [opts, setOpts] = useState<QrStyleOptions>({
    ...DEFAULT_QR_OPTIONS,
    captionTitle: initialTitle || '',
  });
  const [shortening, setShortening] = useState(false);
  const [shortenedFlag, setShortenedFlag] = useState(false);

  // Decode state
  const [decodeBusy, setDecodeBusy] = useState(false);
  const [decodePreviewUrl, setDecodePreviewUrl] = useState('');
  const [decodeResult, setDecodeResult] = useState<string | null>(null);
  const [decodeError, setDecodeError] = useState<string | null>(null);

  // Batch Sheet state
  const [selectedSlugs, setSelectedSlugs] = useState<Set<string>>(
    () => new Set(links.slice(0, 6).map(l => l.slug))
  );
  const [batchCustomText, setBatchCustomText] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialUrl) {
      setUrlValue(initialUrl);
      setShortenedFlag(false);
    }
  }, [initialUrl]);

  useEffect(() => {
    if (initialTitle && !opts.captionTitle) {
      setOpts(prev => ({ ...prev, captionTitle: initialTitle }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTitle]);

  useEffect(() => {
    if (initialDecodeImageUrl) {
      setMode('decode');
      handleDecodeSource(initialDecodeImageUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDecodeImageUrl]);

  // Listen for Ctrl+V image paste while in Decode mode
  useEffect(() => {
    if (mode !== 'decode') return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            handleDecodeSource(blob);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const effectiveContent = useMemo(() => {
    if (lockedContent) return initialUrl || 'https://sink.cool';
    switch (tpl) {
      case 'text':
        return textValue.trim() || 'Hello from Sink QR Studio';
      case 'wifi':
        return buildWifiPayload({
          ssid: wifiSsid || 'MyWiFi',
          encryption: wifiEnc,
          password: wifiPwd,
          hidden: wifiHidden,
        });
      case 'vcard':
        return buildVCardPayload({
          name: vcName || 'Alex',
          org: vcOrg,
          phone: vcPhone,
          email: vcEmail,
          url: vcUrl,
        });
      case 'email':
        return buildEmailPayload({
          to: mailTo || 'hello@example.com',
          subject: mailSubject,
          body: mailBody,
        });
      case 'sms':
        return buildSmsPayload({ phone: smsPhone || '+10000000000', body: smsBody });
      case 'url':
      default:
        return urlValue.trim() || 'https://sink.cool';
    }
  }, [
    lockedContent,
    initialUrl,
    tpl,
    urlValue,
    textValue,
    wifiSsid,
    wifiEnc,
    wifiPwd,
    wifiHidden,
    vcName,
    vcOrg,
    vcPhone,
    vcEmail,
    vcUrl,
    mailTo,
    mailSubject,
    mailBody,
    smsPhone,
    smsBody,
  ]);

  const resolvedOpts: QrStyleOptions = useMemo(
    () => ({
      ...opts,
      captionSub:
        opts.captionSub ||
        (tpl === 'url'
          ? effectiveContent.replace(/^https?:\/\//i, '')
          : tpl.toUpperCase()),
    }),
    [opts, tpl, effectiveContent]
  );

  const hasLogo =
    opts.logoMode === 'sink' ||
    (opts.logoMode === 'text' && Boolean(opts.logoText?.trim())) ||
    (opts.logoMode === 'custom' && Boolean(opts.logoDataUrl));

  const { diagnostics } = useMemo(
    () => analyzeAndCreateQr(effectiveContent, hasLogo, opts),
    [effectiveContent, hasLogo, opts]
  );

  const svgMarkup = useMemo(
    () => renderQrSvg(effectiveContent, resolvedOpts),
    [effectiveContent, resolvedOpts]
  );

  useEffect(() => {
    if (mode !== 'generate' || !canvasRef.current) return;
    void renderQrCanvas(canvasRef.current, effectiveContent, resolvedOpts);
  }, [mode, effectiveContent, resolvedOpts]);

  const fileSlug = (opts.captionTitle || tpl || 'sink-qr')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 32);

  const handleCopyPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    await renderQrCanvas(canvas, effectiveContent, resolvedOpts);
    const blob = await new Promise<Blob | null>(resolve =>
      canvas.toBlob(b => resolve(b), 'image/png')
    );
    if (blob && (await copyBlobToClipboard(blob))) {
      showToast(t('qrPngCopied'), 'success');
    } else {
      showToast(t('qrPngCopyFailed'), 'info');
    }
  };

  const handleDownloadPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    await renderQrCanvas(canvas, effectiveContent, resolvedOpts);
    downloadDataUrl(canvas.toDataURL('image/png'), `${fileSlug}.png`);
  };

  const handleDownloadSvg = () => {
    downloadTextFile(svgMarkup, `${fileSlug}.svg`, 'image/svg+xml;charset=utf-8');
  };

  const handleShortenForQr = async () => {
    if (!instance || !isHttpUrl(urlValue)) return;
    setShortening(true);
    try {
      const client = new SinkApiClient(instance);
      const created = await client.createLink({
        url: urlValue.trim(),
        comment: initialTitle ? initialTitle.slice(0, 120) : undefined,
      });
      const shortUrl = buildShortUrl(instance.url, created.slug, created.domain);
      setUrlValue(shortUrl);
      setShortenedFlag(true);
      onShortLinkCreated?.(created);
      showToast(t('createdToast'), 'success');
    } catch {
      showToast(t('errUnknown'), 'error');
    } finally {
      setShortening(false);
    }
  };

  const handleUploadLogo = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setOpts(prev => ({
          ...prev,
          logoMode: 'custom',
          logoDataUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDecodeSource = async (source: Blob | string) => {
    setDecodeBusy(true);
    setDecodeError(null);
    setDecodeResult(null);
    if (typeof source === 'string') {
      setDecodePreviewUrl(source);
    } else {
      setDecodePreviewUrl(URL.createObjectURL(source));
    }
    try {
      const text = await decodeQrFromBlobOrUrl(source);
      if (text) {
        setDecodeResult(text);
        showToast(t('qrDecodeSuccess'), 'success');
      } else {
        setDecodeError(t('qrDecodeFailed'));
      }
    } catch {
      setDecodeError(`${t('qrDecodeFailed')} ${t('qrCorsHint')}`);
    } finally {
      setDecodeBusy(false);
    }
  };

  const batchItems = useMemo(() => {
    const list: { label: string; value: string }[] = [];
    if (instance) {
      for (const link of links) {
        if (selectedSlugs.has(link.slug)) {
          list.push({
            label: link.title || link.comment || `/${link.slug}`,
            value: buildShortUrl(instance.url, link.slug, link.domain),
          });
        }
      }
    }
    for (const line of batchCustomText.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed.includes('|')) {
        const [label, ...rest] = trimmed.split('|');
        const val = rest.join('|').trim();
        if (val) list.push({ label: label.trim() || val, value: val });
      } else {
        list.push({ label: trimmed.replace(/^https?:\/\//i, '').slice(0, 26), value: trimmed });
      }
    }
    return list;
  }, [instance, links, selectedSlugs, batchCustomText]);

  return (
    <div className='space-y-2.5'>
      {/* Mode Switch (combined inline with templates on compact 2-mode bar to save vertical space) */}
      {!lockedContent && (
        <div className='flex flex-wrap items-center justify-between gap-1.5'>
          <div
            className={`grid gap-1 rounded-xl bg-zinc-200/70 p-0.5 dark:bg-zinc-800/80 ${
              showBatchTab ? 'w-full grid-cols-3 p-1' : 'inline-grid grid-cols-2'
            }`}
          >
            {(
              [
                { id: 'generate', label: t('qrGenerateTab') },
                { id: 'decode', label: t('qrDecodeTab') },
                ...(showBatchTab ? [{ id: 'batch', label: t('qrBatchTab') }] : []),
              ] as { id: 'generate' | 'decode' | 'batch'; label: string }[]
            ).map(item => (
              <button
                key={item.id}
                type='button'
                onClick={() => setMode(item.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                  mode === item.id
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {mode === 'generate' && !showBatchTab && (
            <div className='flex flex-wrap gap-1'>
              {(
                [
                  { id: 'url', label: t('qrTplUrl') },
                  { id: 'text', label: t('qrTplText') },
                  { id: 'wifi', label: t('qrTplWifi') },
                  { id: 'vcard', label: t('qrTplVcard') },
                  { id: 'email', label: t('qrTplEmail') },
                  { id: 'sms', label: t('qrTplSms') },
                ] as const
              ).map(item => (
                <button
                  key={item.id}
                  type='button'
                  onClick={() => setTpl(item.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                    tpl === item.id
                      ? 'bg-zinc-900 text-white dark:bg-emerald-600'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === 'generate' && (
        <div className='space-y-2.5'>
          {/* Template Selector (separate row only when 3-tab Batch mode is shown) */}
          {!lockedContent && showBatchTab && (
            <div className='flex flex-wrap gap-1'>
              {(
                [
                  { id: 'url', label: t('qrTplUrl') },
                  { id: 'text', label: t('qrTplText') },
                  { id: 'wifi', label: t('qrTplWifi') },
                  { id: 'vcard', label: t('qrTplVcard') },
                  { id: 'email', label: t('qrTplEmail') },
                  { id: 'sms', label: t('qrTplSms') },
                ] as const
              ).map(item => (
                <button
                  key={item.id}
                  type='button'
                  onClick={() => setTpl(item.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                    tpl === item.id
                      ? 'bg-zinc-900 text-white dark:bg-emerald-600'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {/* Template Inputs */}
          {!lockedContent && (
            <div className='space-y-1.5'>
              {tpl === 'url' && (
                <div className='flex items-center gap-1.5'>
                  <input
                    type='url'
                    value={urlValue}
                    onInput={e => {
                      setUrlValue((e.target as HTMLInputElement).value);
                      setShortenedFlag(false);
                    }}
                    placeholder={t('destinationPlaceholder')}
                    className='sink-input flex-1 font-mono text-xs'
                  />
                  {instance &&
                    isHttpUrl(urlValue) &&
                    urlValue.length > 45 &&
                    !shortenedFlag && (
                      <button
                        type='button'
                        disabled={shortening}
                        onClick={handleShortenForQr}
                        className='inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-50'
                      >
                        {shortening ? (
                          <IconSpinner className='h-3 w-3 animate-spin' />
                        ) : (
                          <IconSparkles className='h-3 w-3' />
                        )}
                        {t('qrShortenForCleaner')}
                      </button>
                    )}
                  {shortenedFlag && (
                    <span className='inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/70'>
                      <IconCheck className='h-3 w-3' />
                      {t('qrShortenedBadge')}
                    </span>
                  )}
                </div>
              )}
              {tpl === 'text' && (
                <textarea
                  rows={2}
                  value={textValue}
                  onInput={e => setTextValue((e.target as HTMLTextAreaElement).value)}
                  placeholder={t('qrTextPlaceholder')}
                  className='sink-input resize-none text-xs'
                />
              )}
              {tpl === 'wifi' && (
                <div className='grid grid-cols-2 gap-1.5'>
                  <input
                    value={wifiSsid}
                    onInput={e => setWifiSsid((e.target as HTMLInputElement).value)}
                    placeholder={t('qrWifiSsid')}
                    className='sink-input col-span-2 text-xs'
                  />
                  <select
                    value={wifiEnc}
                    onChange={e =>
                      setWifiEnc((e.target as HTMLSelectElement).value as 'WPA' | 'WEP' | 'nopass')
                    }
                    className='sink-input text-xs'
                  >
                    <option value='WPA'>WPA / WPA2</option>
                    <option value='WEP'>WEP</option>
                    <option value='nopass'>Open (No Password)</option>
                  </select>
                  {wifiEnc !== 'nopass' && (
                    <input
                      value={wifiPwd}
                      onInput={e => setWifiPwd((e.target as HTMLInputElement).value)}
                      placeholder={t('qrWifiPassword')}
                      className='sink-input text-xs'
                    />
                  )}
                  <label className='col-span-2 flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-400'>
                    <input
                      type='checkbox'
                      checked={wifiHidden}
                      onChange={e => setWifiHidden((e.target as HTMLInputElement).checked)}
                      className='rounded accent-emerald-600'
                    />
                    {t('qrWifiHidden')}
                  </label>
                </div>
              )}
              {tpl === 'vcard' && (
                <div className='grid grid-cols-2 gap-1.5'>
                  <input
                    value={vcName}
                    onInput={e => setVcName((e.target as HTMLInputElement).value)}
                    placeholder={t('qrVcardName')}
                    className='sink-input text-xs'
                  />
                  <input
                    value={vcOrg}
                    onInput={e => setVcOrg((e.target as HTMLInputElement).value)}
                    placeholder={t('qrVcardOrg')}
                    className='sink-input text-xs'
                  />
                  <input
                    value={vcPhone}
                    onInput={e => setVcPhone((e.target as HTMLInputElement).value)}
                    placeholder={t('qrVcardPhone')}
                    className='sink-input text-xs'
                  />
                  <input
                    value={vcEmail}
                    onInput={e => setVcEmail((e.target as HTMLInputElement).value)}
                    placeholder={t('qrVcardEmail')}
                    className='sink-input text-xs'
                  />
                  <input
                    value={vcUrl}
                    onInput={e => setVcUrl((e.target as HTMLInputElement).value)}
                    placeholder={t('qrVcardUrl')}
                    className='sink-input col-span-2 text-xs'
                  />
                </div>
              )}
              {tpl === 'email' && (
                <div className='space-y-1.5'>
                  <input
                    type='email'
                    value={mailTo}
                    onInput={e => setMailTo((e.target as HTMLInputElement).value)}
                    placeholder={t('qrEmailTo')}
                    className='sink-input text-xs'
                  />
                  <input
                    value={mailSubject}
                    onInput={e => setMailSubject((e.target as HTMLInputElement).value)}
                    placeholder={t('qrEmailSubject')}
                    className='sink-input text-xs'
                  />
                  <textarea
                    rows={2}
                    value={mailBody}
                    onInput={e => setMailBody((e.target as HTMLTextAreaElement).value)}
                    placeholder={t('qrEmailBody')}
                    className='sink-input resize-none text-xs'
                  />
                </div>
              )}
              {tpl === 'sms' && (
                <div className='space-y-1.5'>
                  <input
                    value={smsPhone}
                    onInput={e => setSmsPhone((e.target as HTMLInputElement).value)}
                    placeholder={t('qrSmsPhone')}
                    className='sink-input text-xs'
                  />
                  <textarea
                    rows={2}
                    value={smsBody}
                    onInput={e => setSmsBody((e.target as HTMLTextAreaElement).value)}
                    placeholder={t('qrSmsBody')}
                    className='sink-input resize-none text-xs'
                  />
                </div>
              )}
            </div>
          )}

          {/* Responsive 2-Column Split: Pure Square QR Preview (Left) + Aligned Style & Export Card (Right) */}
          <div className='grid grid-cols-1 items-stretch gap-3 min-[500px]:grid-cols-[196px_minmax(0,1fr)] md:grid-cols-[252px_minmax(0,1fr)]'>
            {/* Left Column: Pure Square QR Stage (no bottom diagnostic clutter) */}
            <div className='sink-card flex aspect-square w-full items-center justify-center bg-[#F8FAFC] p-3.5 dark:bg-zinc-950/60'>
              <img
                src={svgToDataUri(svgMarkup)}
                alt='QR Preview'
                decoding='sync'
                className='h-full w-full rounded-lg object-contain'
              />
              <canvas ref={canvasRef} className='hidden' />
            </div>

            {/* Right Column: Style Controls + Bottom-Aligned Export Footer */}
            <div className='sink-card flex flex-col justify-between p-3 text-xs md:p-3.5'>
              <div className='space-y-2'>
            {/* Presets + Gradient */}
            <div className='flex items-center justify-between gap-2'>
              <span className='text-[11px] font-medium text-zinc-500'>{t('qrTheme')}</span>
              <div className='flex items-center gap-1.5'>
                {QR_COLOR_PRESETS.map(p => (
                  <button
                    key={p.id}
                    type='button'
                    title={p.name}
                    onClick={() =>
                      setOpts(prev => ({
                        ...prev,
                        fg: p.fg,
                        fgEnd: p.fgEnd,
                        bg: p.bg,
                        useGradient: Boolean(p.useGradient),
                      }))
                    }
                    className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                      opts.fg === p.fg && opts.bg === p.bg
                        ? 'border-emerald-500 ring-2 ring-emerald-500/40'
                        : 'border-zinc-300 dark:border-zinc-600'
                    }`}
                    style={{
                      background: p.useGradient
                        ? `linear-gradient(135deg, ${p.fg}, ${p.fgEnd})`
                        : `linear-gradient(135deg, ${p.fg} 50%, ${p.bg} 50%)`,
                    }}
                  />
                ))}
              </div>
            </div>

            <div className='flex flex-wrap items-center gap-2'>
              <label className='flex items-center gap-1 rounded-md border border-zinc-200 px-1.5 py-0.5 text-[11px] dark:border-zinc-700'>
                <span>{t('qrFg')}</span>
                <input
                  type='color'
                  value={opts.fg}
                  onInput={e =>
                    setOpts(prev => ({ ...prev, fg: (e.target as HTMLInputElement).value }))
                  }
                  className='h-4 w-5 cursor-pointer border-0 bg-transparent p-0'
                />
              </label>
              <label className='flex items-center gap-1 rounded-md border border-zinc-200 px-1.5 py-0.5 text-[11px] dark:border-zinc-700'>
                <span>{t('qrBg')}</span>
                <input
                  type='color'
                  value={opts.bg}
                  onInput={e =>
                    setOpts(prev => ({ ...prev, bg: (e.target as HTMLInputElement).value }))
                  }
                  className='h-4 w-5 cursor-pointer border-0 bg-transparent p-0'
                />
              </label>
              <label className='flex cursor-pointer items-center gap-1 text-[11px] text-zinc-600 dark:text-zinc-300'>
                <input
                  type='checkbox'
                  checked={opts.useGradient}
                  onChange={e =>
                    setOpts(prev => ({
                      ...prev,
                      useGradient: (e.target as HTMLInputElement).checked,
                    }))
                  }
                  className='rounded accent-emerald-600'
                />
                {t('qrGradient')}
              </label>
              {opts.useGradient && (
                <input
                  type='color'
                  value={opts.fgEnd}
                  title={t('qrFgEnd')}
                  onInput={e =>
                    setOpts(prev => ({ ...prev, fgEnd: (e.target as HTMLInputElement).value }))
                  }
                  className='h-5 w-6 cursor-pointer rounded border border-zinc-200 bg-transparent p-0 dark:border-zinc-700'
                />
              )}
              {diagnostics.scanReliability === 'low_contrast' && (
                <span className='ml-auto inline-flex items-center gap-0.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300'>
                  <IconAlert className='h-2.5 w-2.5' />
                  {t('qrReliabilityLowContrast')}
                </span>
              )}
            </div>

            {/* Dot Style */}
            <div className='flex items-center justify-between gap-2'>
              <span className='text-[11px] font-medium text-zinc-500'>{t('qrDotStyle')}</span>
              <div className='flex gap-1'>
                {(
                  [
                    { id: 'square', label: t('qrDotSquare') },
                    { id: 'rounded', label: t('qrDotRounded') },
                    { id: 'dots', label: t('qrDotDots') },
                    { id: 'diamond', label: t('qrDotDiamond') },
                  ] as const
                ).map(item => (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => setOpts(prev => ({ ...prev, dotStyle: item.id as QrDotStyle }))}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      opts.dotStyle === item.id
                        ? 'bg-zinc-900 text-white dark:bg-emerald-600'
                        : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Eye Style */}
            <div className='flex items-center justify-between gap-2'>
              <span className='text-[11px] font-medium text-zinc-500'>{t('qrEyeStyle')}</span>
              <div className='flex gap-1'>
                {(
                  [
                    { id: 'square', label: t('qrEyeSquare') },
                    { id: 'rounded', label: t('qrEyeRounded') },
                    { id: 'circle', label: t('qrEyeCircle') },
                  ] as const
                ).map(item => (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => setOpts(prev => ({ ...prev, eyeStyle: item.id as QrEyeStyle }))}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      opts.eyeStyle === item.id
                        ? 'bg-zinc-900 text-white dark:bg-emerald-600'
                        : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Logo Mode */}
            <div className='flex items-center justify-between gap-2'>
              <span className='text-[11px] font-medium text-zinc-500'>{t('qrLogoMode')}</span>
              <div className='flex gap-1'>
                {(
                  [
                    { id: 'none', label: t('qrLogoNone') },
                    { id: 'sink', label: t('qrLogoSink') },
                    { id: 'text', label: t('qrLogoText') },
                    { id: 'custom', label: t('qrLogoCustom') },
                  ] as const
                ).map(item => (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => {
                      if (item.id === 'custom') {
                        logoInputRef.current?.click();
                      } else {
                        setOpts(prev => ({ ...prev, logoMode: item.id as QrLogoMode }));
                      }
                    }}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      opts.logoMode === item.id
                        ? 'bg-zinc-900 text-white dark:bg-emerald-600'
                        : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <input
                ref={logoInputRef}
                type='file'
                accept='image/*'
                className='hidden'
                onChange={e => {
                  const file = (e.target as HTMLInputElement).files?.[0];
                  if (file) handleUploadLogo(file);
                }}
              />
            </div>

            {opts.logoMode === 'text' && (
              <input
                maxLength={3}
                value={opts.logoText || ''}
                onInput={e =>
                  setOpts(prev => ({ ...prev, logoText: (e.target as HTMLInputElement).value }))
                }
                placeholder={t('qrLogoTextPlaceholder')}
                className='sink-input py-1 text-center font-mono text-xs uppercase'
              />
            )}

            {/* Card Frame */}
            <div className='flex items-center justify-between gap-2'>
              <span className='text-[11px] font-medium text-zinc-500'>{t('qrCardStyle')}</span>
              <div className='flex gap-1'>
                {(
                  [
                    { id: 'minimal', label: t('qrCardMinimal') },
                    { id: 'badge', label: t('qrCardBadge') },
                  ] as const
                ).map(item => (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => setOpts(prev => ({ ...prev, cardStyle: item.id as QrCardStyle }))}
                    className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                      opts.cardStyle === item.id
                        ? 'bg-zinc-900 text-white dark:bg-emerald-600'
                        : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {opts.cardStyle === 'badge' && (
              <input
                value={opts.captionTitle || ''}
                onInput={e =>
                  setOpts(prev => ({ ...prev, captionTitle: (e.target as HTMLInputElement).value }))
                }
                placeholder={t('qrCaptionPlaceholder')}
                className='sink-input py-1 text-xs'
              />
            )}
              </div>

              {/* Export Actions Bar (aligned with bottom of Left QR Square) */}
              <div className='mt-2.5 flex items-center gap-1.5 border-t border-zinc-100 pt-2.5 dark:border-zinc-800'>
                <button
                  type='button'
                  onClick={handleCopyPng}
                  className='sink-btn-primary flex-1 whitespace-nowrap py-1.5 text-xs'
                >
                  <IconCopy className='h-3.5 w-3.5 shrink-0' />
                  <span>{t('qrCopyPng')}</span>
                </button>
                <button
                  type='button'
                  onClick={handleDownloadPng}
                  className='sink-btn-secondary whitespace-nowrap px-2.5 py-1.5 text-[11px]'
                >
                  <IconDownload className='h-3 w-3 shrink-0' />
                  <span>PNG</span>
                </button>
                <button
                  type='button'
                  onClick={handleDownloadSvg}
                  className='sink-btn-secondary whitespace-nowrap px-2.5 py-1.5 text-[11px]'
                >
                  <IconDownload className='h-3 w-3 shrink-0' />
                  <span>SVG</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {mode === 'decode' && (
        <div className='space-y-3'>
          <div
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              const file = e.dataTransfer?.files?.[0];
              if (file) handleDecodeSource(file);
            }}
            onClick={() => decodeInputRef.current?.click()}
            className='flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50 px-4 py-7 text-center transition-colors hover:border-emerald-400 hover:bg-emerald-50/30 dark:border-zinc-700 dark:bg-zinc-900/50 dark:hover:border-emerald-600'
          >
            {decodeBusy ? (
              <IconSpinner className='h-6 w-6 animate-spin text-emerald-600' />
            ) : (
              <IconUpload className='h-6 w-6 text-zinc-400' />
            )}
            <p className='mt-2 text-xs font-medium text-zinc-700 dark:text-zinc-300'>
              {t('qrDropOrPaste')}
            </p>
            <span className='mt-2 inline-flex rounded-lg bg-zinc-900 px-3 py-1 text-[11px] font-medium text-white dark:bg-emerald-600'>
              {t('qrUploadImage')}
            </span>
            <input
              ref={decodeInputRef}
              type='file'
              accept='image/*'
              className='hidden'
              onChange={e => {
                const file = (e.target as HTMLInputElement).files?.[0];
                if (file) handleDecodeSource(file);
              }}
            />
          </div>

          {decodePreviewUrl && (
            <div className='flex justify-center rounded-xl border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900'>
              <img
                src={decodePreviewUrl}
                alt='QR decode preview'
                className='max-h-36 rounded object-contain'
              />
            </div>
          )}

          {decodeError && (
            <div className='flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'>
              <IconAlert className='mt-0.5 h-3.5 w-3.5 shrink-0' />
              <span>{decodeError}</span>
            </div>
          )}

          {decodeResult && (
            <div className='sink-card space-y-2.5 p-3'>
              <div className='text-[11px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400'>
                {t('qrDecodeResult')}
              </div>
              <div className='break-all rounded-lg bg-zinc-100 p-2.5 font-mono text-xs text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'>
                {decodeResult}
              </div>
              <div className='flex flex-wrap gap-1.5'>
                <button
                  type='button'
                  onClick={() => copyToClipboard(decodeResult, () => showToast(t('copied'), 'success'))}
                  className='sink-btn-primary text-xs'
                >
                  <IconCopy className='h-3.5 w-3.5' />
                  {t('copy')}
                </button>
                {isHttpUrl(decodeResult) && (
                  <a
                    href={decodeResult}
                    target='_blank'
                    rel='noreferrer'
                    className='sink-btn-secondary'
                  >
                    <IconExternal className='h-3.5 w-3.5' />
                    {t('open')}
                  </a>
                )}
                {isHttpUrl(decodeResult) && onSendToShorten && (
                  <button
                    type='button'
                    onClick={() => onSendToShorten(decodeResult)}
                    className='sink-btn-secondary'
                  >
                    <IconSparkles className='h-3.5 w-3.5 text-emerald-600' />
                    {t('qrShortenDecoded')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {mode === 'batch' && showBatchTab && (
        <div className='space-y-4'>
          {instance && links.length > 0 && (
            <div className='sink-card space-y-2 p-3.5'>
              <div className='flex items-center justify-between text-xs'>
                <span className='font-semibold text-zinc-700 dark:text-zinc-300'>
                  {t('navLinks')} ({selectedSlugs.size}/{links.length})
                </span>
                <button
                  type='button'
                  onClick={() =>
                    setSelectedSlugs(
                      selectedSlugs.size === links.length
                        ? new Set()
                        : new Set(links.map(l => l.slug))
                    )
                  }
                  className='text-[11px] font-medium text-emerald-600 hover:underline'
                >
                  {selectedSlugs.size === links.length ? t('clear') : t('selectAll')}
                </button>
              </div>
              <div className='flex max-h-32 flex-wrap gap-1.5 overflow-y-auto'>
                {links.map(l => {
                  const active = selectedSlugs.has(l.slug);
                  return (
                    <button
                      key={l.slug}
                      type='button'
                      onClick={() => {
                        setSelectedSlugs(prev => {
                          const next = new Set(prev);
                          if (next.has(l.slug)) next.delete(l.slug);
                          else next.add(l.slug);
                          return next;
                        });
                      }}
                      className={`rounded-md px-2 py-1 font-mono text-[11px] transition-colors ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                      }`}
                    >
                      /{l.slug}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <textarea
            rows={3}
            value={batchCustomText}
            onInput={e => setBatchCustomText((e.target as HTMLTextAreaElement).value)}
            placeholder={t('qrBatchCustomPlaceholder')}
            className='sink-input font-mono text-xs'
          />

          <div className='flex items-center justify-between'>
            <span className='text-xs text-zinc-500 tabular-nums'>
              {batchItems.length} QR
            </span>
            <button
              type='button'
              disabled={batchItems.length === 0}
              onClick={() => window.print()}
              className='sink-btn-primary text-xs'
            >
              <IconQr className='h-3.5 w-3.5' />
              {t('qrBatchPrint')}
            </button>
          </div>

          {batchItems.length === 0 ? (
            <div className='sink-card py-12 text-center text-xs text-zinc-400'>
              {t('qrBatchEmpty')}
            </div>
          ) : (
            <div className='grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4'>
              {batchItems.map((item, idx) => {
                const svg = renderQrSvg(item.value, {
                  ...opts,
                  cardStyle: 'badge',
                  captionTitle: item.label,
                  captionSub: item.value.replace(/^https?:\/\//i, ''),
                });
                return (
                  <div key={`${item.value}-${idx}`} className='sink-card flex flex-col items-center p-2.5'>
                    <img
                      src={svgToDataUri(svg)}
                      alt={item.label}
                      className='w-full rounded-lg'
                    />
                    <button
                      type='button'
                      onClick={() =>
                        downloadTextFile(
                          svg,
                          `${item.label.replace(/[^a-zA-Z0-9_-]/g, '_')}.svg`,
                          'image/svg+xml;charset=utf-8'
                        )
                      }
                      className='sink-btn-secondary mt-2 w-full py-1 text-[11px]'
                    >
                      <IconDownload className='h-3 w-3' />
                      SVG
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
