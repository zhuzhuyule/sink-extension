import { useEffect, useMemo, useRef } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { useToast } from '@src/state/store';
import {
  copyBlobToClipboard,
  downloadDataUrl,
  downloadTextFile,
} from '@src/util';
import {
  DEFAULT_QR_OPTIONS,
  renderQrCanvas,
  renderQrSvg,
} from '@src/util/qr-engine';
import { useAnimatedPresence } from './AnimatedCollapse';
import {
  IconCopy,
  IconDownload,
  IconSparkles,
  IconX,
} from './Icons';

interface QRStudioModalProps {
  open: boolean;
  text: string;
  label?: string;
  onClose: () => void;
  onCustomize?: (url: string) => void;
}

export const QRStudioModal = ({
  open,
  text,
  label,
  onClose,
  onCustomize,
}: QRStudioModalProps) => {
  const { t } = useI18n();
  const { showToast } = useToast();
  const backdropMouseDownRef = useRef<EventTarget | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { present, visible } = useAnimatedPresence(open, 150);

  // Retain latest non-empty text/label during exit animation
  const lastContentRef = useRef({ text, label });
  if (open && text) {
    lastContentRef.current = { text, label };
  }
  const activeText = text || lastContentRef.current.text || 'https://sink.cool';
  const activeLabel = label ?? lastContentRef.current.label;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const qrOpts = useMemo(
    () => ({
      ...DEFAULT_QR_OPTIONS,
      logoMode: 'sink' as const,
      margin: 2,
    }),
    []
  );

  const svgMarkup = useMemo(
    () => (present ? renderQrSvg(activeText, qrOpts) : ''),
    [present, activeText, qrOpts]
  );

  if (!present) return null;

  const fileSlug = (activeLabel || 'sink-qr')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 32);

  const handleCopyPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    await renderQrCanvas(canvas, activeText, qrOpts);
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
    await renderQrCanvas(canvas, activeText, qrOpts);
    downloadDataUrl(canvas.toDataURL('image/png'), `${fileSlug}.png`);
  };

  const handleDownloadSvg = () => {
    downloadTextFile(svgMarkup, `${fileSlug}.svg`, 'image/svg+xml;charset=utf-8');
  };

  return (
    <div
      role='dialog'
      aria-modal='true'
      aria-label={t('qrCode')}
      data-visible={visible ? 'true' : 'false'}
      className='sink-modal-backdrop fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-black/45 p-5 backdrop-blur-[2px]'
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
    >
      <div className='sink-modal-card my-auto w-full max-w-[304px] rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900'>
        <div className='mb-3 flex items-center justify-between gap-2'>
          <h3 className='truncate font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100'>
            {activeLabel ? `/${activeLabel}` : t('qrCode')}
          </h3>
          <button
            type='button'
            onClick={onClose}
            className='sink-btn-ghost shrink-0'
            aria-label={t('close')}
          >
            <IconX className='h-4 w-4' />
          </button>
        </div>

        <div className='mx-auto flex aspect-square w-[212px] items-center justify-center rounded-2xl border border-zinc-200/80 bg-[#F8FAFC] p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60'>
          <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`}
            alt='QR Code'
            decoding='sync'
            className='h-full w-full rounded-lg object-contain'
          />
          <canvas ref={canvasRef} className='hidden' />
        </div>

        <p
          title={activeText}
          className='mt-2.5 truncate text-center font-mono text-[11px] text-zinc-500 dark:text-zinc-400'
        >
          {activeText.replace(/^https?:\/\//i, '')}
        </p>

        <div className='mt-3 flex items-center gap-1.5'>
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

        {onCustomize && (
          <button
            type='button'
            onClick={() => {
              onClose();
              onCustomize(activeText);
            }}
            className='mt-2.5 flex w-full items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
          >
            <IconSparkles className='h-3 w-3 text-emerald-600 dark:text-emerald-400' />
            <span>{t('customizeQrStyle')}</span>
          </button>
        )}
      </div>
    </div>
  );
};
