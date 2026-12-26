import { useAtomValue } from 'jotai';
import { toastAtom } from '@src/state/store';
import { IconAlert, IconCheck, IconSparkles } from './Icons';

export const Toast = () => {
  const toast = useAtomValue(toastAtom);
  if (!toast) return null;

  const tone =
    toast.kind === 'error'
      ? 'bg-red-600 text-white'
      : toast.kind === 'info'
        ? 'bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900'
        : 'bg-emerald-600 text-white';

  return (
    <div className='pointer-events-none fixed bottom-3 left-1/2 z-[100] -translate-x-1/2'>
      <div
        className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium shadow-lg ${tone}`}
      >
        {toast.kind === 'error' ? (
          <IconAlert className='h-3.5 w-3.5 shrink-0' />
        ) : toast.kind === 'info' ? (
          <IconSparkles className='h-3.5 w-3.5 shrink-0' />
        ) : (
          <IconCheck className='h-3.5 w-3.5 shrink-0' />
        )}
        <span className='max-w-[300px] truncate'>{toast.text}</span>
      </div>
    </div>
  );
};
