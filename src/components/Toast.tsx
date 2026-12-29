import { useAtomValue } from 'jotai';
import { useRef } from 'preact/hooks';
import { toastAtom, type ToastMessage } from '@src/state/store';
import { useAnimatedPresence } from './AnimatedCollapse';
import { IconAlert, IconCheck, IconSparkles } from './Icons';

export const Toast = () => {
  const toast = useAtomValue(toastAtom);
  const lastToastRef = useRef<ToastMessage | null>(null);
  if (toast) {
    lastToastRef.current = toast;
  }
  const { present, visible } = useAnimatedPresence(Boolean(toast), 160);
  const active = toast || lastToastRef.current;
  if (!present || !active) return null;

  const tone =
    active.kind === 'error'
      ? 'bg-red-600 text-white'
      : active.kind === 'info'
        ? 'bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900'
        : 'bg-emerald-600 text-white';

  return (
    <div className='pointer-events-none fixed bottom-3 left-1/2 z-[100] -translate-x-1/2'>
      <div
        className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium shadow-lg transition-[opacity,transform] duration-150 ease-out ${tone} ${
          visible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
        }`}
      >
        {active.kind === 'error' ? (
          <IconAlert className='h-3.5 w-3.5 shrink-0' />
        ) : active.kind === 'info' ? (
          <IconSparkles className='h-3.5 w-3.5 shrink-0' />
        ) : (
          <IconCheck className='h-3.5 w-3.5 shrink-0' />
        )}
        <span className='max-w-[300px] truncate'>{active.text}</span>
      </div>
    </div>
  );
};
