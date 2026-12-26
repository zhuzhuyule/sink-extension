import { SETTING, STORAGE_KEY } from '@src/constant';
import type {
  AppStorageState,
  ExtensionPreferences,
  PendingAction,
  SinkInstance,
  SinkLink,
} from '@src/types/sink';
import { storageGet, storageSet } from '@src/util/browser';
import { getDisplayHost, normalizeInstanceUrl } from '@src/util/url';

export const DEFAULT_PREFERENCES: ExtensionPreferences = {
  locale: 'auto',
  theme: 'system',
  autoCopyOnCreate: true,
  autoCleanTracking: false,
  showTabBadge: true,
  defaultCopyFormat: 'url',
  defaultDomainByInstance: {},
  utmPresets: [
    {
      id: 'preset-twitter',
      name: 'X / Twitter',
      params: { utm_source: 'twitter', utm_medium: 'social' },
    },
    {
      id: 'preset-newsletter',
      name: 'Newsletter',
      params: { utm_source: 'newsletter', utm_medium: 'email' },
    },
  ],
};

export function createEmptyState(): AppStorageState {
  return {
    version: 2,
    instances: [],
    activeInstanceId: null,
    linksCache: {},
    preferences: { ...DEFAULT_PREFERENCES },
    pendingAction: null,
  };
}

function generateInstanceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `inst_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function mergePreferences(
  raw?: Partial<ExtensionPreferences>
): ExtensionPreferences {
  return {
    ...DEFAULT_PREFERENCES,
    ...(raw || {}),
    defaultDomainByInstance: {
      ...(raw?.defaultDomainByInstance || {}),
    },
    utmPresets: Array.isArray(raw?.utmPresets)
      ? raw.utmPresets
      : DEFAULT_PREFERENCES.utmPresets,
  };
}

function readLegacyLocalStorageLinks(): SinkLink[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem('cachedLinks');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(item => item && typeof item.url === 'string' && typeof item.slug === 'string')
      .map(item => ({
        ...item,
        id: String(item.id || item.slug),
        createdAt: Number(item.createdAt || Math.floor(Date.now() / 1000)),
        updatedAt: Number(item.updatedAt || item.createdAt || Math.floor(Date.now() / 1000)),
      }));
  } catch {
    return [];
  }
}

export async function loadAppState(): Promise<AppStorageState> {
  const result = await storageGet<Record<string, unknown>>([
    STORAGE_KEY,
    SETTING.KEY,
  ]);
  const existing = result[STORAGE_KEY] as Partial<AppStorageState> | undefined;

  if (existing && existing.version === 2 && Array.isArray(existing.instances)) {
    return {
      version: 2,
      instances: existing.instances,
      activeInstanceId: existing.activeInstanceId ?? existing.instances[0]?.id ?? null,
      linksCache: existing.linksCache || {},
      preferences: mergePreferences(existing.preferences),
      pendingAction: existing.pendingAction ?? null,
    };
  }

  // Seamless migration from v0.0.5 `setting_key` + `localStorage.cachedLinks`
  const state = createEmptyState();
  const legacy = result[SETTING.KEY] as Record<string, string> | undefined;
  const legacyUrl = normalizeInstanceUrl(legacy?.[SETTING.INSTANCE_URL] || '');
  const legacyToken = (legacy?.[SETTING.PASSWORD] || '').trim();

  if (legacyUrl && legacyToken) {
    const migratedId = generateInstanceId();
    const migratedInstance: SinkInstance = {
      id: migratedId,
      name: getDisplayHost(legacyUrl) || 'My Sink',
      url: legacyUrl,
      token: legacyToken,
    };
    state.instances = [migratedInstance];
    state.activeInstanceId = migratedId;

    const legacyLinks = readLegacyLocalStorageLinks();
    if (legacyLinks.length > 0) {
      state.linksCache[migratedId] = legacyLinks;
    }

    await saveAppState(state);
  }

  return state;
}

export async function saveAppState(state: AppStorageState): Promise<AppStorageState> {
  const normalized: AppStorageState = {
    version: 2,
    instances: state.instances,
    activeInstanceId:
      state.activeInstanceId &&
      state.instances.some(i => i.id === state.activeInstanceId)
        ? state.activeInstanceId
        : state.instances[0]?.id ?? null,
    linksCache: state.linksCache || {},
    preferences: mergePreferences(state.preferences),
    pendingAction: state.pendingAction ?? null,
  };
  await storageSet({ [STORAGE_KEY]: normalized });
  return normalized;
}

export async function getActiveInstanceState(): Promise<{
  state: AppStorageState;
  activeInstance: SinkInstance | null;
}> {
  const state = await loadAppState();
  const activeInstance =
    state.instances.find(item => item.id === state.activeInstanceId) ??
    state.instances[0] ??
    null;
  return { state, activeInstance };
}

export async function upsertInstance(
  input: Omit<SinkInstance, 'id'> & { id?: string },
  makeActive = true
): Promise<{ state: AppStorageState; instance: SinkInstance }> {
  const state = await loadAppState();
  const normalizedUrl = normalizeInstanceUrl(input.url);
  if (!normalizedUrl) {
    throw new Error('Invalid instance URL');
  }
  const existingIndex = input.id
    ? state.instances.findIndex(item => item.id === input.id)
    : -1;

  const instance: SinkInstance = {
    ...input,
    id: input.id || generateInstanceId(),
    url: normalizedUrl,
    name: input.name?.trim() || getDisplayHost(normalizedUrl) || 'Sink',
    token: input.token.trim(),
    cfAccessClientId: input.cfAccessClientId?.trim() || undefined,
    cfAccessClientSecret: input.cfAccessClientSecret?.trim() || undefined,
    customDomains: (input.customDomains || [])
      .map(d => d.trim())
      .filter(Boolean),
  };

  const instances = [...state.instances];
  if (existingIndex >= 0) {
    instances[existingIndex] = { ...instances[existingIndex], ...instance };
  } else {
    instances.push(instance);
  }

  const nextState = await saveAppState({
    ...state,
    instances,
    activeInstanceId: makeActive ? instance.id : state.activeInstanceId ?? instance.id,
  });

  // Keep legacy key mirrored for smooth downgrade awareness if needed
  await storageSet({
    [SETTING.KEY]: {
      [SETTING.INSTANCE_URL]: instance.url,
      [SETTING.PASSWORD]: instance.token,
    },
  });

  return { state: nextState, instance };
}

export async function removeInstance(instanceId: string): Promise<AppStorageState> {
  const state = await loadAppState();
  const instances = state.instances.filter(item => item.id !== instanceId);
  const linksCache = { ...state.linksCache };
  delete linksCache[instanceId];

  const nextActive =
    state.activeInstanceId === instanceId
      ? instances[0]?.id ?? null
      : state.activeInstanceId;

  return saveAppState({
    ...state,
    instances,
    activeInstanceId: nextActive,
    linksCache,
  });
}

export async function setActiveInstanceId(instanceId: string): Promise<AppStorageState> {
  const state = await loadAppState();
  if (!state.instances.some(item => item.id === instanceId)) {
    return state;
  }
  return saveAppState({
    ...state,
    activeInstanceId: instanceId,
  });
}

export async function updateInstanceLinksCache(
  instanceId: string,
  links: SinkLink[]
): Promise<AppStorageState> {
  const state = await loadAppState();
  return saveAppState({
    ...state,
    linksCache: {
      ...state.linksCache,
      [instanceId]: links,
    },
  });
}

export async function patchPreferences(
  patch: Partial<ExtensionPreferences>
): Promise<AppStorageState> {
  const state = await loadAppState();
  return saveAppState({
    ...state,
    preferences: {
      ...state.preferences,
      ...patch,
    },
  });
}

export async function setPendingAction(
  action: PendingAction | null
): Promise<AppStorageState> {
  const state = await loadAppState();
  return saveAppState({
    ...state,
    pendingAction: action,
  });
}

export async function consumePendingAction(): Promise<PendingAction | null> {
  const state = await loadAppState();
  const pending = state.pendingAction ?? null;
  if (pending) {
    await saveAppState({ ...state, pendingAction: null });
  }
  return pending;
}
