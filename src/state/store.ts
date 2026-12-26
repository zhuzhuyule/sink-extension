import { atom, useAtom } from 'jotai';
import { useEffect, useCallback } from 'preact/hooks';
import { STORAGE_KEY } from '@src/constant';
import {
  createEmptyState,
  loadAppState,
  patchPreferences,
  removeInstance,
  setActiveInstanceId,
  updateInstanceLinksCache,
  upsertInstance,
} from '@src/services/storage';
import type {
  AppStorageState,
  ExtensionPreferences,
  SinkInstance,
  SinkLink,
  ThemePreference,
} from '@src/types/sink';
import { addStorageListener } from '@src/util/browser';

export const appStateAtom = atom<AppStorageState>(createEmptyState());
export const appLoadedAtom = atom<boolean>(false);

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

export const toastAtom = atom<ToastMessage | null>(null);

let toastSeq = 1;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

export function applyThemeClass(theme: ThemePreference): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  let isDark = false;
  if (theme === 'dark') {
    isDark = true;
  } else if (theme === 'light') {
    isDark = false;
  } else if (typeof window !== 'undefined' && window.matchMedia) {
    isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  root.classList.toggle('dark', isDark);
}

export function useToast() {
  const [toast, setToast] = useAtom(toastAtom);
  const showToast = useCallback(
    (text: string, kind: ToastMessage['kind'] = 'success', duration = 2600) => {
      if (toastTimer) clearTimeout(toastTimer);
      const id = ++toastSeq;
      setToast({ id, kind, text });
      toastTimer = setTimeout(() => {
        setToast(prev => (prev?.id === id ? null : prev));
      }, duration);
    },
    [setToast]
  );
  return { toast, showToast, dismissToast: () => setToast(null) };
}

const EMPTY_LINKS: SinkLink[] = [];

export function useAppState() {
  const [state, setState] = useAtom(appStateAtom);
  const [loaded, setLoaded] = useAtom(appLoadedAtom);

  useEffect(() => {
    let active = true;
    loadAppState().then(initial => {
      if (!active) return;
      setState(initial);
      applyThemeClass(initial.preferences.theme);
      setLoaded(true);
    });

    const unsub = addStorageListener((changes, area) => {
      if (area !== 'local' || !changes[STORAGE_KEY]?.newValue) return;
      const next = changes[STORAGE_KEY].newValue as AppStorageState;
      setState(next);
      if (next.preferences?.theme) {
        applyThemeClass(next.preferences.theme);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [setState, setLoaded]);

  useEffect(() => {
    applyThemeClass(state.preferences.theme);
    if (
      state.preferences.theme !== 'system' ||
      typeof window === 'undefined' ||
      !window.matchMedia
    ) {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyThemeClass('system');
    media.addEventListener?.('change', handler);
    return () => media.removeEventListener?.('change', handler);
  }, [state.preferences.theme]);

  const activeInstance: SinkInstance | null =
    state.instances.find(i => i.id === state.activeInstanceId) ??
    state.instances[0] ??
    null;

  const activeLinks: SinkLink[] = activeInstance
    ? state.linksCache[activeInstance.id] || EMPTY_LINKS
    : EMPTY_LINKS;

  const saveInstance = useCallback(
    async (input: Omit<SinkInstance, 'id'> & { id?: string }, makeActive = true) => {
      const res = await upsertInstance(input, makeActive);
      setState(res.state);
      return res.instance;
    },
    [setState]
  );

  const deleteInstance = useCallback(
    async (id: string) => {
      const next = await removeInstance(id);
      setState(next);
    },
    [setState]
  );

  const switchInstance = useCallback(
    async (id: string) => {
      const next = await setActiveInstanceId(id);
      setState(next);
    },
    [setState]
  );

  const setLinksForInstance = useCallback(
    async (instanceId: string, links: SinkLink[]) => {
      const next = await updateInstanceLinksCache(instanceId, links);
      setState(next);
    },
    [setState]
  );

  const updatePreferences = useCallback(
    async (patch: Partial<ExtensionPreferences>) => {
      const next = await patchPreferences(patch);
      setState(next);
    },
    [setState]
  );

  return {
    state,
    loaded,
    activeInstance,
    activeLinks,
    saveInstance,
    deleteInstance,
    switchInstance,
    setLinksForInstance,
    updatePreferences,
  };
}

export function getInstanceDomains(instance: SinkInstance | null): string[] {
  if (!instance) return [];
  const combined = [
    ...(instance.discoveredDomains || []),
    ...(instance.customDomains || []),
  ]
    .map(d => d.trim())
    .filter(Boolean);
  return Array.from(new Set(combined));
}
