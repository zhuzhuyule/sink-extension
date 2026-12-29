import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { Provider } from 'jotai';
import { TrendAreaChart } from '@src/components/Charts';
import { QRStudioPanel } from '@src/components/QRStudioPanel';
import { clearSponsorConfigCacheForTests } from '@src/components/SponsorModal';
import { LinksManager } from '@src/options/components/LinksManager';
import Options from '@src/options/components/Options';
import { PreferencesPanel } from '@src/options/components/PreferencesPanel';
import Popup from '@src/popup/Popup';
import { readSyncStateSnapshot, upsertInstance } from '@src/services/storage';
import type { SinkInstance, SinkLink } from '@src/types/sink';
import { clearMemoryStorageForTests } from '@src/util/browser';
import { mergeUniqueLinks } from '@src/util/useLinks';

const demoInstance: SinkInstance = {
  id: 'inst-1',
  name: 'Main Sink',
  url: 'https://s.example.com',
  token: 'tok-123',
};

const nowSec = Math.floor(Date.now() / 1000);

const sampleLinks: SinkLink[] = [
  {
    id: 'link-id-1',
    slug: 'docs',
    url: 'https://docs.example.com/guide',
    comment: 'Official documentation',
    tags: ['work', 'docs'],
    createdAt: nowSec - 3600,
    updatedAt: nowSec - 3600,
  },
  {
    id: 'link-id-2',
    slug: 'secret',
    url: 'https://private.example.com/vault',
    password: 'pw',
    tags: ['private'],
    createdAt: nowSec - 40 * 86400,
    updatedAt: nowSec - 40 * 86400,
  },
  {
    id: 'link-id-3',
    slug: 'old',
    url: 'https://expired.example.com/promo',
    expiration: nowSec - 100,
    tags: ['promo'],
    createdAt: nowSec - 60 * 86400,
    updatedAt: nowSec - 60 * 86400,
  },
];

describe('mergeUniqueLinks stability', () => {
  it('preserves existing id and createdAt when edit response omits them', () => {
    const edited: SinkLink = {
      id: 'docs', // fallback id=slug synthesized by parseLink
      slug: 'docs',
      url: 'https://docs.example.com/v2',
      comment: 'Updated doc',
      createdAt: nowSec + 500, // fallback createdAt=now
      updatedAt: nowSec + 500,
    };

    const merged = mergeUniqueLinks(sampleLinks, [edited]);
    const updatedDoc = merged.find(l => l.slug === 'docs');
    expect(updatedDoc).toBeDefined();
    expect(updatedDoc?.id).toBe('link-id-1');
    expect(updatedDoc?.createdAt).toBe(sampleLinks[0].createdAt);
    expect(updatedDoc?.url).toBe('https://docs.example.com/v2');
  });
});

describe('LinksManager Table/Card views and compound filtering', () => {
  beforeEach(() => {
    clearMemoryStorageForTests();
    clearSponsorConfigCacheForTests();
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL): Promise<unknown> => {
      const url = String(input);
      if (url.includes('/api/public/config')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({
            product: 'sink-extension',
            visitorCountry: 'CN',
            channels: {
              afdianUrl: 'https://afdian.com/a/ause',
              kofiUrl: 'https://ko-fi.com/zaczhu',
              githubSponsorsUrl: '',
              hasWechatQr: true,
              hasAlipayQr: true,
              cryptoEvmAddress: '0x1111111111111111111111111111111111111111',
              cryptoEvmNetworks: 'Base · BSC',
            },
            supporterCount: 12,
          }),
          text: async () => '{}',
        };
      }
      if (url.includes('/api/supporters/note')) {
        return {
          ok: true,
          status: 201,
          headers: { get: () => 'application/json' },
          json: async () => ({ ok: true, status: 'pending' }),
          text: async () => JSON.stringify({ ok: true }),
        };
      }
      if (url.includes('/api/stats/metrics')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () =>
            JSON.stringify({
              data: [
                { name: 'docs', count: 128 },
                { name: 'secret', count: 14 },
              ],
            }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify({ links: sampleLinks, list_complete: true }),
      };
    }) as unknown as typeof fetch;
  });

  it('defaults to Table view with batch visit counts, filters via cards/tokens, and switches to Card view', async () => {
    const { container } = render(
      <Provider>
        <LinksManager
          instance={demoInstance}
          links={sampleLinks}
          availableTags={[
            { name: 'work', count: 1 },
            { name: 'private', count: 1 },
          ]}
          isRefreshing={false}
          hasMore={false}
          onRefresh={jest.fn()}
          onLoadMore={jest.fn()}
          onSaved={jest.fn()}
          onDeletedMany={jest.fn()}
          onOpenQr={jest.fn()}
          onInspectAnalytics={jest.fn()}
        />
      </Provider>
    );

    // Default Table view renders <table> and loads batch visits
    await waitFor(() => {
      expect(container.querySelector('table')).toBeTruthy();
      expect(screen.getByText('128')).toBeTruthy();
    });

    // Click "Protected / Cloaked" summary filter card
    fireEvent.click(screen.getByText('Protected / Cloaked'));
    await waitFor(() => {
      expect(screen.getByText('/secret')).toBeTruthy();
      expect(screen.queryByText('/docs')).toBeNull();
    });

    // Reset filters
    fireEvent.click(screen.getByText('Reset filters'));
    await waitFor(() => {
      expect(screen.getByText('/docs')).toBeTruthy();
      expect(screen.getByText('/old')).toBeTruthy();
    });

    // Filter using `tag:work` search token
    const searchInput = screen.getByPlaceholderText(
      'Search slug, URL, note, or tag: / domain: (press /)'
    ) as HTMLInputElement;
    fireEvent.input(searchInput, { target: { value: 'tag:work' } });
    await waitFor(() => {
      expect(screen.getByText('/docs')).toBeTruthy();
      expect(screen.queryByText('/secret')).toBeNull();
    });

    // Switch to Card view
    fireEvent.click(screen.getByText('Cards'));
    await waitFor(() => {
      expect(container.querySelector('table')).toBeNull();
      expect(screen.getByText('/docs')).toBeTruthy();
    });
  });

  it('opens in-app SponsorModal directly with sink-extension attribution and handles drag-safe modal dismissal', async () => {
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
      expect(screen.getByText('Support Sink')).toBeTruthy();
      expect(screen.getByText('Tip')).toBeTruthy();
    });

    // Clicking sidebar SupportDeveloperCard opens in-app SponsorModal directly (no external redirect)
    const sponsorBtn = screen.getByText('Support Sink').closest('button');
    expect(sponsorBtn).toBeTruthy();
    fireEvent.click(sponsorBtn!);

    await waitFor(() => {
      expect(screen.getByText('Choose Support Method')).toBeTruthy();
      expect(screen.getByText('WeChat Pay')).toBeTruthy();
      expect(screen.getByText('Alipay')).toBeTruthy();
      expect(screen.getByText('USDC/USDT')).toBeTruthy();
      expect(screen.getByText('Global Pay')).toBeTruthy();
      const sponsorDialog = screen.getByRole('dialog');
      expect(sponsorDialog.getAttribute('data-visible')).toBe('true');
    });

    // Footer matrix link carries ?product=sink-extension source attribution
    const matrixLink = screen.getByText('Support Hub').closest('a');
    expect(matrixLink?.getAttribute('href')).toBe(
      'https://support.ause.cc/?product=sink-extension'
    );

    // Switch to Crypto tab & Global Pay tab
    fireEvent.click(screen.getByText('USDC/USDT'));
    await waitFor(() => {
      expect(
        screen.getByText('0x1111111111111111111111111111111111111111')
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Global Pay'));
    await waitFor(() => {
      const kofiBtn = screen.getByText('Open Ko-fi Checkout').closest('a');
      expect(kofiBtn?.getAttribute('href')).toBe('https://ko-fi.com/zaczhu');
    });

    // Close SponsorModal via Escape
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByText('Choose Support Method')).toBeNull();
    });

    // Open New Link modal and test drag-protection + Escape + backdrop click
    fireEvent.click(screen.getByText('New Link'));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });

    // Dragging selection from inside an input onto backdrop must NOT accidentally close modal
    const modalBackdrop = screen.getByRole('dialog');
    const urlField = screen.getByPlaceholderText('https://example.com/long-url');
    fireEvent.mouseDown(urlField);
    fireEvent.click(modalBackdrop);
    expect(screen.getByRole('dialog')).toBeTruthy();

    // Clicking blank backdrop directly closes modal
    fireEvent.mouseDown(modalBackdrop);
    fireEvent.click(modalBackdrop);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // Pressing Escape also closes modal cleanly
    fireEvent.click(screen.getByText('New Link'));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('renders TrendAreaChart with unique SVG linearGradient fill and square QRStudioPanel without bottom diagnostic labels', async () => {
    const { container: chartContainer } = render(
      <TrendAreaChart
        data={[
          { time: '2026-12-25', visits: 12, visitors: 5 },
          { time: '2026-12-26', visits: 30, visitors: 11 },
        ]}
        visitsLabel='Visits'
        visitorsLabel='Visitors'
      />
    );
    const grad = chartContainer.querySelector('linearGradient');
    expect(grad).toBeTruthy();
    expect(grad?.id).toMatch(/^sink-area-grad-\d+$/);
    const areaPath = chartContainer.querySelector(`path[fill="url(#${grad?.id})"]`);
    expect(areaPath).toBeTruthy();

    const { container: qrContainer } = render(
      <Provider>
        <QRStudioPanel initialUrl='https://sink.cool' />
      </Provider>
    );
    expect(screen.getByAltText('QR Preview')).toBeTruthy();
    expect(screen.getByText('Copy')).toBeTruthy();
    expect(screen.getByText('PNG')).toBeTruthy();
    expect(screen.getByText('SVG')).toBeTruthy();
    expect(qrContainer.textContent).not.toContain('· V');

    // Popup renders 4 clean tabs (no Batch Tabs filler) and <main> uses flex-auto + overflow-y-scroll
    const { container: popupContainer } = render(
      <Provider>
        <Popup />
      </Provider>
    );
    const popupMain = popupContainer.querySelector('main');
    expect(popupMain?.className).toContain('flex-auto');
    expect(popupMain?.className).toContain('overflow-y-scroll');
    expect(popupMain?.className).not.toContain('flex-1');
    await waitFor(() => {
      expect(screen.getByText('Shorten')).toBeTruthy();
      expect(screen.queryByText('Batch Tabs')).toBeNull();
    });

    // Sync snapshot mirrors storage state and clears on clearMemoryStorageForTests()
    await upsertInstance({
      name: 'Snap Sink',
      url: 'https://snap.example.com',
      token: 'snap-tok',
    });
    expect(readSyncStateSnapshot()?.instances[0]?.name).toBe('Snap Sink');
    clearMemoryStorageForTests();
    expect(readSyncStateSnapshot()).toBeNull();
  });

  it('renders accessible tactile pill switches in PreferencesPanel', async () => {
    render(
      <Provider>
        <PreferencesPanel />
      </Provider>
    );

    const switches = await screen.findAllByRole('switch');
    expect(switches.length).toBeGreaterThanOrEqual(4);
    await waitFor(() => {
      expect(switches[0].getAttribute('aria-checked')).toBe('true');
    });

    fireEvent.click(switches[0]);
    await waitFor(() => {
      expect(switches[0].getAttribute('aria-checked')).toBe('false');
    });
  });
});
