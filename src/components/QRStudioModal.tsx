import { useEffect } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { IconX } from './Icons';
import { QRStudioPanel } from './QRStudioPanel';

interface QRStudioModalProps {
  open: boolean;
  text: string;
  label?: string;
  onClose: () => void;
}

export const QRStudioModal = ({
  open,
  text,
  label,
  onClose,
}: QRStudioModalProps) => {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className='fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]'
      onClick={onClose}
    >
      <div
        className='my-auto w-full max-w-[390px] rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900'
        onClick={e => e.stopPropagation()}
      >
        <div className='mb-3 flex items-center justify-between'>
          <h3 className='text-sm font-semibold text-zinc-900 dark:text-zinc-100'>
            {t('qrStudioTitle')}
          </h3>
          <button
            type='button'
            onClick={onClose}
            className='sink-btn-ghost'
            aria-label={t('close')}
          >
            <IconX className='h-4 w-4' />
          </button>
        </div>

        <QRStudioPanel
          initialMode='generate'
          initialUrl={text}
          initialTitle={label}
          lockedContent
        />
      </div>
    </div>
  );
};
