import { useEffect, useRef, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import type { SinkInstance } from '@src/types/sink';
import { getDisplayHost } from '@src/util/url';
import { IconCheck, IconChevronDown, IconPlus } from './Icons';

interface InstanceSwitcherProps {
  instances: SinkInstance[];
  activeInstance: SinkInstance | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
}

export const InstanceSwitcher = ({
  instances,
  activeInstance,
  onSelect,
  onAdd,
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
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, []);

  if (!activeInstance) return null;

  return (
    <div className='relative' ref={rootRef}>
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

      {open && (
        <div className='absolute left-0 top-full z-50 mt-1.5 w-60 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900'>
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
                    <div className='truncate text-[10px] opacity-65'>
                      {getDisplayHost(inst.url)}
                    </div>
                  </div>
                  {isActive && <IconCheck className='h-3.5 w-3.5 shrink-0 text-emerald-600' />}
                </button>
              );
            })}
          </div>
          <div className='mt-1 border-t border-zinc-100 pt-1 dark:border-zinc-800'>
            <button
              type='button'
              onClick={() => {
                setOpen(false);
                onAdd();
              }}
              className='flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
            >
              <IconPlus className='h-3.5 w-3.5' />
              {t('addInstance')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
