import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { Provider } from 'jotai';
import { upsertInstance } from '@src/services/storage';
import { clearMemoryStorageForTests } from '@src/util/browser';
import Options from '@src/options/components/Options';

describe('Options dual-state onboarding & instances modal', () => {
  beforeEach(() => {
    clearMemoryStorageForTests();
    window.location.hash = '';
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/verify')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () =>
            JSON.stringify({
              name: 'Sink',
              userEmail: 'zac@example.com',
              isAdmin: true,
            }),
        };
      }
      if (url.includes('/api/config')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () =>
            JSON.stringify({
              previewMode: false,
              slugDefaultLength: 6,
              maxUrlLength: 2048,
              domains: ['s.example.com'],
              linkProxyEnabled: false,
            }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify({ links: [], list_complete: true }),
      };
    }) as unknown as typeof fetch;
  });

  it('shows centered onboarding without disabled sidebar and connects using bare domain without https://', async () => {
    render(
      <Provider>
        <Options />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Connect your Sink instance')).toBeTruthy();
    });

    // No disabled business nav sidebar when unconnected
    expect(screen.queryByText('Analytics')).toBeNull();

    const domainInput = screen.getByPlaceholderText('s.example.com') as HTMLInputElement;
    const tokenInput = screen.getByPlaceholderText('SINK_SITE_TOKEN') as HTMLInputElement;

    fireEvent.input(domainInput, { target: { value: 's.example.com' } });
    fireEvent.input(tokenInput, { target: { value: 'my-secret-token' } });

    fireEvent.click(screen.getByText('Verify & Connect'));

    // Transitions into connected workspace with Workspace Identity Card & business nav
    await waitFor(() => {
      expect(screen.getByText('Analytics')).toBeTruthy();
      expect(screen.getAllByText('s.example.com').length).toBeGreaterThan(0);
    });

    // Verify fetch was called with auto-prepended https://
    const fetchCalls = (globalThis.fetch as jest.Mock).mock.calls.map(c => String(c[0]));
    expect(fetchCalls.some(u => u.startsWith('https://s.example.com/api/verify'))).toBe(
      true
    );
  });

  it('auto-fills URL, token, and Cloudflare Access fields on smart paste', async () => {
    render(
      <Provider>
        <Options />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByPlaceholderText('s.example.com')).toBeTruthy();
    });

    const domainInput = screen.getByPlaceholderText('s.example.com') as HTMLInputElement;
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: { getData: (type: string) => string };
    };
    pasteEvent.clipboardData = {
      getData: () =>
        'SINK_URL=https://go.demo.dev/dashboard\nSINK_SITE_TOKEN=tok-987654\nCF-Access-Client-Id: cf-id-1\nCF-Access-Client-Secret: cf-sec-2',
    };

    fireEvent(domainInput, pasteEvent);

    await waitFor(() => {
      expect(domainInput.value).toBe('go.demo.dev');
      expect(
        (screen.getByPlaceholderText('SINK_SITE_TOKEN') as HTMLInputElement).value
      ).toBe('tok-987654');
      expect(
        (screen.getByPlaceholderText('CF-Access-Client-Id') as HTMLInputElement).value
      ).toBe('cf-id-1');
      expect(
        (screen.getByPlaceholderText('CF-Access-Client-Secret') as HTMLInputElement).value
      ).toBe('cf-sec-2');
    });
  });

  it('opens centered InstancesModal from top-left Workspace Identity Card when connected', async () => {
    await upsertInstance({
      name: 'Personal Sink',
      url: 'https://s.example.com',
      token: 'secret-token',
    });

    render(
      <Provider>
        <Options />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Personal Sink')).toBeTruthy();
    });

    // Instances is not cluttering primary nav; it lives inside the workspace identity card
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByTitle('Switch Instance'));
    fireEvent.click(screen.getByText('Manage Instances'));

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByText('Instances')).toBeTruthy();
    });
  });

  it('imports login directly in 1 click when an open dashboard tab already holds SinkSiteToken', async () => {
    const globalAny = globalThis as Record<string, unknown>;
    const origChrome = globalAny.chrome;
    globalAny.chrome = {
      storage: {
        local: {
          get: (_k: unknown, cb: (res: Record<string, unknown>) => void) => cb({}),
          set: (_v: unknown, cb: () => void) => cb(),
          remove: (_k: unknown, cb: () => void) => cb(),
        },
        onChanged: {
          addListener: () => {},
          removeListener: () => {},
        },
      },
      runtime: {
        getManifest: () => ({
          permissions: ['storage', 'tabs', 'scripting'],
          host_permissions: ['http://*/*', 'https://*/*'],
        }),
      },
      tabs: {
        query: (_q: unknown, cb: (tabs: Array<Record<string, unknown>>) => void) =>
          cb([{ id: 42, url: 'https://ause.cc/dashboard/links', active: true }]),
      },
      scripting: {
        executeScript: (
          _opts: unknown,
          cb: (res: Array<{ result: Record<string, unknown> }>) => void
        ) =>
          cb([
            {
              result: {
                token: 'ause-live-token-99',
                isCfAccessPage: false,
                isAuthedWithoutSiteToken: false,
              },
            },
          ]),
      },
    };

    try {
      render(
        <Provider>
          <Options />
        </Provider>
      );

      await waitFor(() => {
        expect(screen.getByText('Logged-in dashboard detected')).toBeTruthy();
        expect(screen.getByText('Import & Connect')).toBeTruthy();
      });

      fireEvent.click(screen.getByText('Import & Connect'));

      await waitFor(() => {
        expect(screen.getByText('Analytics')).toBeTruthy();
      });

      const fetchCalls = (globalThis.fetch as jest.Mock).mock.calls;
      expect(
        fetchCalls.some(
          ([u, init]) =>
            String(u).startsWith('https://ause.cc/api/verify') &&
            (init as { headers?: Record<string, string> })?.headers?.Authorization ===
              'Bearer ause-live-token-99'
        )
      ).toBe(true);
    } finally {
      if (origChrome === undefined) delete globalAny.chrome;
      else globalAny.chrome = origChrome;
    }
  });
});
