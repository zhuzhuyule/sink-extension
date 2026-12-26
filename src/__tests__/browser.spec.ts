import {
  hasOriginPermission,
  queryTabs,
  requestOriginPermission,
  storageGet,
  storageRemove,
  storageSet,
} from '@src/util/browser';

/* eslint-disable @typescript-eslint/no-explicit-any */
describe('browser adapter (Firefox promise-only namespace)', () => {
  const globalAny = globalThis as Record<string, any>;
  const origBrowser = globalAny.browser;
  const origChrome = globalAny.chrome;

  afterEach(() => {
    if (origBrowser === undefined) {
      delete globalAny.browser;
    } else {
      globalAny.browser = origBrowser;
    }
    if (origChrome === undefined) {
      delete globalAny.chrome;
    } else {
      globalAny.chrome = origChrome;
    }
  });

  it('calls Firefox browser.* APIs without callback arguments', async () => {
    const store = new Map<string, any>();

    const assertNoCallback = (args: IArguments | any[], name: string) => {
      if (args.length > 1) {
        throw new TypeError(`${name} received unexpected callback argument`);
      }
    };

    globalAny.browser = {
      storage: {
        local: {
          get: jest.fn(function (keys: string | string[]) {
            assertNoCallback(arguments, 'storage.local.get');
            const out: Record<string, any> = {};
            const list = Array.isArray(keys) ? keys : [keys];
            for (const k of list) {
              if (store.has(k)) out[k] = store.get(k);
            }
            return Promise.resolve(out);
          }),
          set: jest.fn(function (items: Record<string, any>) {
            assertNoCallback(arguments, 'storage.local.set');
            for (const [k, v] of Object.entries(items)) {
              store.set(k, v);
            }
            return Promise.resolve();
          }),
          remove: jest.fn(function (keys: string | string[]) {
            assertNoCallback(arguments, 'storage.local.remove');
            const list = Array.isArray(keys) ? keys : [keys];
            for (const k of list) {
              store.delete(k);
            }
            return Promise.resolve();
          }),
        },
      },
      tabs: {
        query: jest.fn(function () {
          assertNoCallback(arguments, 'tabs.query');
          return Promise.resolve([
            { id: 1, url: 'https://sink.cool', title: 'Sink', active: true },
          ]);
        }),
      },
      permissions: {
        contains: jest.fn(function () {
          assertNoCallback(arguments, 'permissions.contains');
          return Promise.resolve(true);
        }),
        request: jest.fn(function () {
          assertNoCallback(arguments, 'permissions.request');
          return Promise.resolve(true);
        }),
      },
    };
    delete globalAny.chrome;

    await storageSet({ foo: 'bar' });
    const loaded = await storageGet<{ foo: string }>('foo');
    expect(loaded).toEqual({ foo: 'bar' });

    await storageRemove('foo');
    const afterRemove = await storageGet<{ foo: string }>('foo');
    expect(afterRemove).toEqual({});

    const tabs = await queryTabs({ active: true, currentWindow: true });
    expect(tabs).toHaveLength(1);
    expect(tabs[0].url).toBe('https://sink.cool');

    expect(await hasOriginPermission('https://s.example.com/abc')).toBe(true);
    expect(await requestOriginPermission('https://s.example.com/abc')).toBe(true);

    expect(globalAny.browser.storage.local.set).toHaveBeenCalledTimes(1);
    expect(globalAny.browser.storage.local.get).toHaveBeenCalledTimes(2);
    expect(globalAny.browser.storage.local.remove).toHaveBeenCalledTimes(1);
    expect(globalAny.browser.tabs.query).toHaveBeenCalledTimes(1);
    expect(globalAny.browser.permissions.contains).toHaveBeenCalledTimes(1);
    expect(globalAny.browser.permissions.request).toHaveBeenCalledTimes(1);
  });
});
