import { useEffect, useRef, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import type { SinkInstance } from '@src/types/sink';
import { getDisplayHost } from '@src/util/url';
import {
  IconCheck,
  IconChevronDown,
  IconChevronsUpDown,
  IconPlus,
  IconServer,
} from './Icons';

interface InstanceSwitcherProps {
  instances: SinkInstance[];
  activeInstance: SinkInstance | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onManage?: () => void;
  variant?: 'compact' | 'sidebar';
}

export const InstanceSwitcher = ({
  instances,
  activeInstance,
  onSelect,
  onAdd,
  onManage,
  variant = 'compact',
}: InstanceSwitcherProps) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!activeInstance) return null;

  const isSidebar = variant === 'sidebar';

  return (
    <div className='relative' ref={rootRef}>
      {isSidebar ? (
        <button
          type='button'
          onClick={() => setOpen(v => !v)}
          title={t('switchInstance')}
          className='group flex w-full items-center gap-2.5 rounded-xl border border-zinc-200/90 bg-zinc-50/70 px-2.5 py-2 text-left transition-colors hover:border-zinc-300 hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/80'
        >
          <span className='relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200/80 bg-white text-zinc-700 shadow-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'>
            <IconServer className='h-4 w-4' />
            <span className='absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-white bg-emerald-500 dark:border-zinc-800' />
          </span>
          <div className='min-w-0 flex-1'>
            <div className='truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100'>
              {activeInstance.name}
            </div>
            <div className='truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400'>
              {getDisplayHost(activeInstance.url)}
            </div>
          </div>
          <IconChevronsUpDown className='h-3.5 w-3.5 shrink-0 text-zinc-400 transition-colors group-hover:text-zinc-700 dark:group-hover:text-zinc-200' />
        </button>
      ) : (
        <button
          type='button'
          onClick={() => setOpen(v => !v)}
          title={t('switchInstance')}
          className='flex max-w-[165px] items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-700'
        >
          <span className='h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500' />
          <span className='truncate'>{activeInstance.name}</span>
          <IconChevronDown className='h-3 w-3 shrink-0 opacity-60' />
        </button>
      )}

      {open && (
        <div
          className={`sink-popover-in origin-top-left absolute left-0 top-full z-50 mt-1.5 rounded-xl border border-zinc-200/90 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900 ${
            isSidebar ? 'w-full min-w-[216px]' : 'w-60'
          }`}
        >
          <div className='max-h-52 space-y-0.5 overflow-y-auto'>
            {instances.map(inst => {
              const isActive = inst.id === activeInstance.id;
              return (
                <button
                  key={inst.id}
                  type='button'
                  onClick={() => {
                    onSelect(inst.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                >
                  <div className='min-w-0 pr-2'>
                    <div className='truncate font-medium'>{inst.name}</div>
                    <div className='truncate font-mono text-[10px] opacity-65'>
                      {getDisplayHost(inst.url)}
                    </div>
                  </div>
                  {isActive && (
                    <IconCheck className='h-3.5 w-3.5 shrink-0 text-emerald-600' />
                  )}
                </button>
              );
            })}
          </div>
          <div className='mt-1 space-y-0.5 border-t border-zinc-100 pt-1 dark:border-zinc-800'>
            <button
              type='button'
              onClick={() => {
                setOpen(false);
                onAdd();
              }}
              className='flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
            >
              <IconPlus className='h-3.5 w-3.5' />
              {t('addInstance')}
            </button>
            {onManage && (
              <button
                type='button'
                onClick={() => {
                  setOpen(false);
                  onManage();
                }}
                className='flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
              >
                <span className='flex items-center gap-1.5'>
                  <IconServer className='h-3.5 w-3.5' />
                  {t('manageInstances')}
                </span>
                <span className='rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] leading-none tabular-nums text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'>
                  {instances.length}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
