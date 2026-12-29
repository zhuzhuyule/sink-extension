import { atom, useAtom } from 'jotai';
import { useCallback, useEffect, useLayoutEffect, useMemo } from 'preact/hooks';
import { STORAGE_KEY } from '@src/constant';
import {
  createEmptyState,
  loadAppState,
  patchPreferences,
  readSyncStateSnapshot,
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
let lastWrittenStateJson = '';

export function useAppState() {
  const [state, setState] = useAtom(appStateAtom);
  const [loaded, setLoaded] = useAtom(appLoadedAtom);

  const commitLocalState = useCallback(
    (next: AppStorageState) => {
      try {
        lastWrittenStateJson = JSON.stringify(next);
      } catch {
        lastWrittenStateJson = '';
      }
      setState(next);
    },
    [setState]
  );

  useLayoutEffect(() => {
    if (loaded) return;
    const snap = readSyncStateSnapshot();
    if (snap) {
      commitLocalState(snap);
      applyThemeClass(snap.preferences.theme);
      setLoaded(true);
    }
  }, [loaded, commitLocalState, setLoaded]);

  useEffect(() => {
    let active = true;
    loadAppState().then(initial => {
      if (!active) return;
      commitLocalState(initial);
      applyThemeClass(initial.preferences.theme);
      setLoaded(true);
    });

    const unsub = addStorageListener((changes, area) => {
      if (area !== 'local' || !changes[STORAGE_KEY]?.newValue) return;
      const next = changes[STORAGE_KEY].newValue as AppStorageState;
      let incomingJson = '';
      try {
        incomingJson = JSON.stringify(next);
      } catch {
        incomingJson = '';
      }
      if (incomingJson && incomingJson === lastWrittenStateJson) {
        return;
      }
      lastWrittenStateJson = incomingJson;
      setState(next);
      if (next.preferences?.theme) {
        applyThemeClass(next.preferences.theme);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [commitLocalState, setState, setLoaded]);

  useLayoutEffect(() => {
    if (loaded) return;
    const snap = readSyncStateSnapshot();
    if (snap) {
      commitLocalState(snap);
      applyThemeClass(snap.preferences.theme);
      setLoaded(true);
    }
  }, [loaded, commitLocalState, setLoaded]);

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

  const rawActive: SinkInstance | null =
    state.instances.find(i => i.id === state.activeInstanceId) ??
    state.instances[0] ??
    null;

  const customDomainsKey = (rawActive?.customDomains || []).join(',');
  const discoveredDomainsKey = (rawActive?.discoveredDomains || []).join(',');

  const activeInstance = useMemo<SinkInstance | null>(
    () => rawActive,
    // Keep object reference stable across linksCache / preferences updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      rawActive?.id,
      rawActive?.name,
      rawActive?.url,
      rawActive?.token,
      rawActive?.cfAccessClientId,
      rawActive?.cfAccessClientSecret,
      rawActive?.userEmail,
      rawActive?.isAdmin,
      rawActive?.linkProxyEnabled,
      rawActive?.maxUrlLength,
      rawActive?.disableOg,
      rawActive?.redirectWithQuery,
      rawActive?.legacyMode,
      rawActive?.lastVerifiedAt,
      customDomainsKey,
      discoveredDomainsKey,
    ]
  );

  const activeLinks: SinkLink[] = activeInstance
    ? state.linksCache[activeInstance.id] || EMPTY_LINKS
    : EMPTY_LINKS;

  const saveInstance = useCallback(
    async (input: Omit<SinkInstance, 'id'> & { id?: string }, makeActive = true) => {
      const res = await upsertInstance(input, makeActive);
      commitLocalState(res.state);
      return res.instance;
    },
    [commitLocalState]
  );

  const deleteInstance = useCallback(
    async (id: string) => {
      const next = await removeInstance(id);
      commitLocalState(next);
    },
    [commitLocalState]
  );

  const switchInstance = useCallback(
    async (id: string) => {
      const next = await setActiveInstanceId(id);
      commitLocalState(next);
    },
    [commitLocalState]
  );

  const setLinksForInstance = useCallback(
    async (instanceId: string, links: SinkLink[]) => {
      const next = await updateInstanceLinksCache(instanceId, links);
      commitLocalState(next);
    },
    [commitLocalState]
  );

  const updatePreferences = useCallback(
    async (patch: Partial<ExtensionPreferences>) => {
      const next = await patchPreferences(patch);
      commitLocalState(next);
    },
    [commitLocalState]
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
