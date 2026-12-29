import { useEffect, useRef, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { SinkApiClient } from '@src/services/sink-api';
import { getInstanceDomains, useAppState, useToast } from '@src/state/store';
import type { SinkInstance } from '@src/types/sink';
import { hasOriginPermission, requestOriginPermission } from '@src/util/browser';
import { getDisplayHost } from '@src/util/url';
import { useAnimatedPresence } from '@src/components/AnimatedCollapse';
import { QuickConnectCard } from '@src/components/QuickConnectCard';
import {
  IconArrowLeft,
  IconCheck,
  IconEdit,
  IconPlus,
  IconServer,
  IconShield,
  IconSpinner,
  IconTrash,
  IconX,
} from '@src/components/Icons';

interface InstancesModalProps {
  open: boolean;
  initialMode?: 'list' | 'add';
  onClose: () => void;
}

export const InstancesModal = ({
  open,
  initialMode = 'list',
  onClose,
}: InstancesModalProps) => {
  const { t } = useI18n();
  const { state, activeInstance, switchInstance, deleteInstance, saveInstance } =
    useAppState();
  const { showToast } = useToast();
  const backdropMouseDownRef = useRef<EventTarget | null>(null);

  const [mode, setMode] = useState<'list' | 'add' | 'edit'>(initialMode);
  const [editing, setEditing] = useState<SinkInstance | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [permMap, setPermMap] = useState<Record<string, boolean>>({});
  const { present, visible } = useAnimatedPresence(open, 160);

  useEffect(() => {
    if (!open) return;
    setEditing(null);
    setMode(state.instances.length === 0 ? 'add' : initialMode);
  }, [open, initialMode, state.instances.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all(
      state.instances.map(
        async inst => [inst.id, await hasOriginPermission(inst.url)] as const
      )
    ).then(entries => {
      if (!active) return;
      setPermMap(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [open, state.instances]);

  if (!present) return null;

  const handleTest = async (inst: SinkInstance) => {
    setTestingId(inst.id);
    try {
      const granted = await requestOriginPermission(inst.url);
      setPermMap(prev => ({ ...prev, [inst.id]: granted }));
      if (!granted) {
        showToast(t('permissionDenied'), 'error');
        return;
      }
      const client = new SinkApiClient(inst);
      const probe = await client.probeInstance();
      await saveInstance(
        {
          ...inst,
          discoveredDomains: probe.config?.domains || inst.discoveredDomains || [],
          userEmail: probe.verify?.userEmail ?? inst.userEmail,
          isAdmin: probe.verify?.isAdmin ?? inst.isAdmin,
          linkProxyEnabled:
            probe.config?.linkProxyEnabled ?? inst.linkProxyEnabled,
          maxUrlLength: probe.config?.maxUrlLength ?? inst.maxUrlLength,
          disableOg: probe.verify?.disableOg ?? inst.disableOg,
          redirectWithQuery:
            probe.verify?.redirectWithQuery ?? inst.redirectWithQuery,
          legacyMode: probe.legacyMode,
          lastVerifiedAt: Math.floor(Date.now() / 1000),
        },
        inst.id === activeInstance?.id
      );
      showToast(t('connected'), 'success');
    } catch {
      showToast(t('errUnauthorized'), 'error');
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (inst: SinkInstance) => {
    if (!window.confirm(t('deleteInstanceConfirm'))) return;
    const willBeEmpty = state.instances.length <= 1;
    await deleteInstance(inst.id);
    if (willBeEmpty) {
      onClose();
    }
  };

  const isFormView = mode === 'add' || mode === 'edit';

  return (
    <div
      data-visible={visible ? 'true' : 'false'}
      className='sink-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 p-4 backdrop-blur-[2px]'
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
      <div
        role='dialog'
        aria-modal='true'
        aria-label={isFormView ? (editing ? t('editInstance') : t('addInstance')) : t('navInstances')}
        className={`sink-modal-card max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-zinc-200/90 bg-white shadow-2xl dark:border-zinc-800 dark:bg-surface-darkElevated ${
          isFormView ? 'max-w-[460px]' : 'max-w-xl'
        }`}
      >
        {/* Modal Header */}
        <div className='flex items-center justify-between gap-3 border-b border-zinc-100 px-6 py-4 dark:border-zinc-800'>
          <div className='flex min-w-0 items-center gap-2.5'>
            {isFormView && state.instances.length > 0 && (
              <button
                type='button'
                onClick={() => {
                  setEditing(null);
                  setMode('list');
                }}
                className='sink-btn-ghost -ml-1.5'
                title={t('backToList')}
              >
                <IconArrowLeft className='h-4 w-4' />
              </button>
            )}
            <h2 className='truncate text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
              {isFormView
                ? editing
                  ? t('editInstance')
                  : t('addInstance')
                : t('navInstances')}
            </h2>
            {!isFormView && (
              <span className='rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'>
                {state.instances.length}
              </span>
            )}
          </div>

          <div className='flex shrink-0 items-center gap-2'>
            {!isFormView && (
              <button
                type='button'
                onClick={() => {
                  setEditing(null);
                  setMode('add');
                }}
                className='sink-btn-primary px-2.5 py-1.5 text-xs'
              >
                <IconPlus className='h-3.5 w-3.5' />
                {t('addInstance')}
              </button>
            )}
            <button
              type='button'
              onClick={onClose}
              className='sink-btn-ghost'
              title={t('close')}
            >
              <IconX className='h-4 w-4' />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className='p-6'>
          {isFormView ? (
            <QuickConnectCard
              key={editing?.id || 'new'}
              editingInstance={editing}
              embeddedInModal
              onSuccess={() => {
                setEditing(null);
                onClose();
              }}
              onCancel={
                state.instances.length > 0
                  ? () => {
                      setEditing(null);
                      setMode('list');
                    }
                  : undefined
              }
            />
          ) : (
            <div className='space-y-2.5'>
              {state.instances.map(inst => {
                const isActive = inst.id === activeInstance?.id;
                const domains = getInstanceDomains(inst);
                const hasPerm = permMap[inst.id] !== false;
                return (
                  <div
                    key={inst.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      isActive
                        ? 'border-emerald-300/90 bg-emerald-50/30 dark:border-emerald-800 dark:bg-emerald-950/20'
                        : 'border-zinc-200/90 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/40'
                    }`}
                  >
                    <div className='flex min-w-0 items-start gap-3'>
                      <span
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          isActive
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        <IconServer className='h-4 w-4' />
                      </span>
                      <div className='min-w-0'>
                        <div className='flex flex-wrap items-center gap-1.5'>
                          <span className='truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100'>
                            {inst.name}
                          </span>
                          {isActive && (
                            <span className='rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'>
                              {t('activeBadge')}
                            </span>
                          )}
                          {inst.legacyMode && (
                            <span className='rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200'>
                              {t('legacyServer')}
                            </span>
                          )}
                          {inst.cfAccessClientId && (
                            <span className='inline-flex items-center gap-0.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'>
                              <IconShield className='h-2.5 w-2.5' />
                              CF Access
                            </span>
                          )}
                          {!hasPerm && (
                            <span className='rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'>
                              {t('permissionNeededTitle')}
                            </span>
                          )}
                        </div>
                        <p className='mt-0.5 truncate font-mono text-xs text-zinc-500 dark:text-zinc-400'>
                          {inst.url}
                        </p>
                        {(inst.userEmail || domains.length > 0) && (
                          <div className='mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400'>
                            {inst.userEmail && <span>{inst.userEmail}</span>}
                            {domains.length > 0 && (
                              <span>
                                {t('shortDomain')}:{' '}
                                {domains.map(d => getDisplayHost(inst.url, d)).join(', ')}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className='flex items-center gap-1.5'>
                      {!isActive && (
                        <button
                          type='button'
                          onClick={() => switchInstance(inst.id)}
                          className='sink-btn-secondary'
                        >
                          <IconCheck className='h-3.5 w-3.5' />
                          {t('useInstance')}
                        </button>
                      )}
                      <button
                        type='button'
                        onClick={() => handleTest(inst)}
                        disabled={testingId === inst.id}
                        className='sink-btn-secondary'
                      >
                        {testingId === inst.id && (
                          <IconSpinner className='h-3 w-3 animate-spin' />
                        )}
                        {hasPerm ? t('testConnection') : t('grantPermission')}
                      </button>
                      <button
                        type='button'
                        onClick={() => {
                          setEditing(inst);
                          setMode('edit');
                        }}
                        className='sink-btn-ghost'
                        title={t('edit')}
                      >
                        <IconEdit className='h-4 w-4' />
                      </button>
                      <button
                        type='button'
                        onClick={() => handleDelete(inst)}
                        className='sink-btn-ghost hover:text-red-600 dark:hover:text-red-400'
                        title={t('delete')}
                      >
                        <IconTrash className='h-4 w-4' />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const InstancesPanel = () => (
  <div className='mx-auto w-full max-w-[440px]'>
    <QuickConnectCard />
  </div>
);
