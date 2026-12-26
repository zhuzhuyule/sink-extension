import { useEffect, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { SinkApiClient } from '@src/services/sink-api';
import { getInstanceDomains, useAppState, useToast } from '@src/state/store';
import type { SinkInstance } from '@src/types/sink';
import { hasOriginPermission, requestOriginPermission } from '@src/util/browser';
import { getDisplayHost } from '@src/util/url';
import { QuickConnectCard } from '@src/components/QuickConnectCard';
import {
  IconCheck,
  IconEdit,
  IconPlus,
  IconServer,
  IconShield,
  IconSpinner,
  IconTrash,
} from '@src/components/Icons';

export const InstancesPanel = () => {
  const { t } = useI18n();
  const { state, activeInstance, switchInstance, deleteInstance, saveInstance } =
    useAppState();
  const { showToast } = useToast();

  const [editing, setEditing] = useState<SinkInstance | null>(null);
  const [showAdd, setShowAdd] = useState(state.instances.length === 0);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [permMap, setPermMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    Promise.all(
      state.instances.map(async inst => [
        inst.id,
        await hasOriginPermission(inst.url),
      ] as const)
    ).then(entries => {
      if (!active) return;
      setPermMap(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [state.instances]);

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
    await deleteInstance(inst.id);
  };

  return (
    <div className='space-y-4'>
      <div className='flex items-center justify-between'>
        <div>
          <h1 className='text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
            {t('navInstances')}
          </h1>
          <p className='text-xs text-zinc-500 tabular-nums dark:text-zinc-400'>
            {state.instances.length}
          </p>
        </div>
        {!showAdd && !editing && (
          <button
            type='button'
            onClick={() => setShowAdd(true)}
            className='sink-btn-primary text-xs'
          >
            <IconPlus className='h-3.5 w-3.5' />
            {t('addInstance')}
          </button>
        )}
      </div>

      {/* Existing Instances */}
      {state.instances.length > 0 && (
        <div className='space-y-2.5'>
          {state.instances.map(inst => {
            const isActive = inst.id === activeInstance?.id;
            const domains = getInstanceDomains(inst);
            const hasPerm = permMap[inst.id] !== false;
            return (
              <div
                key={inst.id}
                className={`sink-card flex flex-wrap items-center justify-between gap-3 p-4 ${
                  isActive
                    ? 'border-emerald-400/80 ring-1 ring-emerald-500/20 dark:border-emerald-700'
                    : ''
                }`}
              >
                <div className='flex min-w-0 items-start gap-3'>
                  <span
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isActive
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    <IconServer className='h-4 w-4' />
                  </span>
                  <div className='min-w-0'>
                    <div className='flex flex-wrap items-center gap-2'>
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
                    <div className='mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400'>
                      {inst.userEmail && <span>{inst.userEmail}</span>}
                      {domains.length > 0 && (
                        <span>
                          {t('shortDomain')}: {domains.map(d => getDisplayHost(inst.url, d)).join(', ')}
                        </span>
                      )}
                    </div>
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
                      {t('activeBadge')}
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
                      setShowAdd(false);
                      setEditing(inst);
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

      {/* Add or Edit Form */}
      {(showAdd || editing) && (
        <div className='max-w-lg'>
          <h3 className='mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500'>
            {editing ? t('editInstance') : t('addInstance')}
          </h3>
          <QuickConnectCard
            key={editing?.id || 'new'}
            editingInstance={editing}
            onSuccess={() => {
              setEditing(null);
              setShowAdd(false);
            }}
            onCancel={
              state.instances.length > 0
                ? () => {
                    setEditing(null);
                    setShowAdd(false);
                  }
                : undefined
            }
          />
        </div>
      )}
    </div>
  );
};
