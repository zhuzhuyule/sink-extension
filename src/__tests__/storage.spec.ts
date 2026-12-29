import { SETTING } from '@src/constant';
import {
  loadAppState,
  patchPreferences,
  removeInstance,
  setActiveInstanceId,
  upsertInstance,
} from '@src/services/storage';
import { clearMemoryStorageForTests, storageSet } from '@src/util/browser';

describe('storage and v0.0.5 migration', () => {
  beforeEach(() => {
    clearMemoryStorageForTests();
    localStorage.clear();
  });

  it('migrates legacy setting_key and localStorage.cachedLinks to v2 state', async () => {
    await storageSet({
      [SETTING.KEY]: {
        [SETTING.INSTANCE_URL]: 'https://s.example.com/',
        [SETTING.PASSWORD]: 'secret-token',
      },
    });
    localStorage.setItem(
      'cachedLinks',
      JSON.stringify([
        {
          id: '1',
          slug: 'gh',
          url: 'https://github.com',
          createdAt: 1700000000,
          updatedAt: 1700000000,
        },
      ])
    );

    const state = await loadAppState();
    expect(state.version).toBe(2);
    expect(state.instances).toHaveLength(1);
    expect(state.instances[0].url).toBe('https://s.example.com');
    expect(state.instances[0].token).toBe('secret-token');
    expect(state.activeInstanceId).toBe(state.instances[0].id);
    expect(state.linksCache[state.instances[0].id]).toHaveLength(1);
    expect(state.linksCache[state.instances[0].id][0].slug).toBe('gh');
  });

  it('supports multi-instance CRUD and preferences updates', async () => {
    const first = await upsertInstance({
      name: 'Personal',
      url: 'https://p.example.com',
      token: 'tok-1',
    });
    const second = await upsertInstance(
      {
        name: 'Work',
        url: 'https://w.example.com',
        token: 'tok-2',
        cfAccessClientId: 'cf-id',
        cfAccessClientSecret: 'cf-secret',
      },
      true
    );

    expect(second.state.instances).toHaveLength(2);
    expect(second.state.activeInstanceId).toBe(second.instance.id);

    const switched = await setActiveInstanceId(first.instance.id);
    expect(switched.activeInstanceId).toBe(first.instance.id);

    const prefsUpdated = await patchPreferences({
      locale: 'zh-CN',
      autoCleanTracking: true,
      openInSidePanel: true,
    });
    expect(prefsUpdated.preferences.locale).toBe('zh-CN');
    expect(prefsUpdated.preferences.autoCleanTracking).toBe(true);
    expect(prefsUpdated.preferences.openInSidePanel).toBe(true);

    const afterDelete = await removeInstance(first.instance.id);
    expect(afterDelete.instances).toHaveLength(1);
    expect(afterDelete.activeInstanceId).toBe(second.instance.id);
  });
});
