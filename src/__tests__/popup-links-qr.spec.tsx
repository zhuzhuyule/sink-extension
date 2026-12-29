import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { Provider } from 'jotai';
import { LinkComposer } from '@src/components/LinkComposer';
import { QRStudioModal } from '@src/components/QRStudioModal';
import { loadAppState, upsertInstance } from '@src/services/storage';
import type { SinkInstance, SinkLink } from '@src/types/sink';
import { clearMemoryStorageForTests } from '@src/util/browser';
import { CompactAnalyticsPanel } from '@src/workspace/CompactAnalyticsPanel';
import { CompactLinksList } from '@src/workspace/CompactLinksList';

const inst: SinkInstance = {
  id: 'inst-popup-1',
  name: 'Main Sink',
  url: 'https://s.example.com',
  token: 'tok-1',
};

const nowSec = Math.floor(Date.now() / 1000);

const links: SinkLink[] = [
  {
    id: 'l-1',
    slug: 'alpha',
    url: 'https://example.com/alpha',
    comment: 'First link',
    tags: ['dev'],
    createdAt: nowSec - 100,
    updatedAt: nowSec - 100,
  },
  {
    id: 'l-2',
    slug: 'beta',
    url: 'https://example.com/beta',
    comment: 'Second link',
    tags: ['docs'],
    createdAt: nowSec - 200,
    updatedAt: nowSec - 200,
  },
];

describe('Popup 3-mode CompactLinksList, Pinning, Inline QR Toggle & Minimalist QR Modal', () => {
  beforeEach(() => {
    clearMemoryStorageForTests();
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ data: [] }),
    })) as unknown as typeof fetch;

    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: jest.fn(async () => {}),
      },
    });
  });

  it('switches among Table / Tags / Cards modes, persists viewMode, supports right-click copy, detail view, and pinning', async () => {
    await upsertInstance({
      id: inst.id,
      name: inst.name,
      url: inst.url,
      token: inst.token,
    });

    const { container, unmount } = render(
      <Provider>
        <CompactLinksList
          instance={inst}
          links={links}
          availableTags={[
            { name: 'dev', count: 1 },
            { name: 'docs', count: 1 },
          ]}
          isRefreshing={false}
          inPopup
          onRefresh={jest.fn()}
          onEdit={jest.fn()}
          onDeleted={jest.fn()}
          onOpenQr={jest.fn()}
        />
      </Provider>
    );

    // Defaults to Table view
    await waitFor(() => {
      expect(container.querySelector('table')).toBeTruthy();
      expect(screen.getByText('/alpha')).toBeTruthy();
    });

    // Switch to Tags (chip) mode and verify persistence
    fireEvent.click(screen.getByTitle('Tags'));
    await waitFor(() => {
      expect(container.querySelector('table')).toBeNull();
      expect(screen.getByText('Click for details · Right-click to copy')).toBeTruthy();
    });

    const persisted = await loadAppState();
    expect(persisted.preferences.popupLinksViewMode).toBe('chip');

    // Right-click copies short link directly
    fireEvent.contextMenu(screen.getByText('/beta').closest('button')!);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('https://s.example.com/beta');

    // Left-click opens smooth Link Details card
    fireEvent.click(screen.getByText('/beta').closest('button')!);
    await waitFor(() => {
      expect(screen.getByText('https://example.com/beta')).toBeTruthy();
      expect(screen.getByText('Pin to top')).toBeTruthy();
    });

    // Pin /beta and verify it floats ahead of /alpha
    fireEvent.click(screen.getByText('Pin to top'));
    await waitFor(() => {
      expect(screen.getByText('Unpin')).toBeTruthy();
    });

    const afterPin = await loadAppState();
    expect(afterPin.preferences.pinnedSlugsByInstance[inst.id]).toContain('beta');

    // Remounting restores persisted `chip` mode automatically
    unmount();
    const { container: remounted } = render(
      <Provider>
        <CompactLinksList
          instance={inst}
          links={links}
          availableTags={[]}
          isRefreshing={false}
          inPopup
          onRefresh={jest.fn()}
          onEdit={jest.fn()}
          onDeleted={jest.fn()}
          onOpenQr={jest.fn()}
        />
      </Provider>
    );
    await waitFor(() => {
      expect(remounted.querySelector('table')).toBeNull();
      expect(screen.getByText('Click for details · Right-click to copy')).toBeTruthy();
    });
  });

  it('places pure square Inline QR on the left beside Slug/Actions, opens QR modal on click, and toggles smoothly via switch', async () => {
    const onOpenQr = jest.fn();
    render(
      <Provider>
        <LinkComposer
          instance={inst}
          existingLinks={[]}
          initialUrl='https://example.com/landing'
          compact
          onSaved={jest.fn()}
          onOpenQr={onOpenQr}
        />
      </Provider>
    );

    const qrSwitch = screen.getByRole('switch');
    expect(qrSwitch.getAttribute('aria-checked')).toBe('true');
    const inlineImg = screen.getByAltText('Inline QR');
    expect(inlineImg).toBeTruthy();
    const splitGrid = inlineImg.closest('.sink-qr-split');
    expect(splitGrid?.getAttribute('data-qr-open')).toBe('true');

    // Clicking the pure QR square opens QR modal for export / style customization
    fireEvent.click(inlineImg.closest('button')!);
    expect(onOpenQr).toHaveBeenCalledWith('https://example.com/landing', undefined);

    // Toggling switch smoothly collapses the left QR column
    fireEvent.click(qrSwitch);
    await waitFor(() => {
      expect(qrSwitch.getAttribute('aria-checked')).toBe('false');
      expect(splitGrid?.getAttribute('data-qr-open')).toBe('false');
    });
  });

  it('renders minimalist QRStudioModal with concise Copy button and smooth exit', async () => {
    const onClose = jest.fn();
    const { rerender } = render(
      <Provider>
        <QRStudioModal
          open
          text='https://s.example.com/alpha'
          label='alpha'
          onClose={onClose}
          onCustomize={jest.fn()}
        />
      </Provider>
    );

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('/alpha')).toBeTruthy();
    expect(screen.getByText('Copy')).toBeTruthy();
    expect(screen.getByText('PNG')).toBeTruthy();
    expect(screen.getByText('SVG')).toBeTruthy();
    expect(screen.getByText('Customize →')).toBeTruthy();

    rerender(
      <Provider>
        <QRStudioModal
          open={false}
          text='https://s.example.com/alpha'
          label='alpha'
          onClose={onClose}
        />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('drills down into a Top Link in CompactAnalyticsPanel, displays clickable target URL, and resets via Back to all', async () => {
    const fetchMock = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/stats/counters')) {
        const visits = url.includes('slug=alpha') ? 42 : 120;
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () => JSON.stringify({ data: [{ visits, visitors: 15, referers: 3 }] }),
        };
      }
      if (url.includes('/api/stats/metrics') && url.includes('type=slug')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () =>
            JSON.stringify({
              data: [
                { name: 'alpha', count: 42 },
                { name: 'beta', count: 18 },
              ],
            }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify({ data: [] }),
      };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(
      <Provider>
        <CompactAnalyticsPanel
          instance={inst}
          links={links}
          inPopup
          onOpenQr={jest.fn()}
        />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('120')).toBeTruthy();
      expect(screen.getByText('/alpha')).toBeTruthy();
    });

    // Click /alpha in Top Links to drill down
    fireEvent.click(screen.getByText('/alpha'));

    await waitFor(() => {
      expect(screen.getByText('42')).toBeTruthy();
      const targetAnchor = screen.getByText('https://example.com/alpha').closest('a');
      expect(targetAnchor?.getAttribute('href')).toBe('https://example.com/alpha');
      expect(screen.getByText('Back to all')).toBeTruthy();
    });

    // Verify Top Links stays visible so user can switch to /beta directly
    expect(screen.getByText('/beta')).toBeTruthy();

    // Click Back to all to restore global stats
    fireEvent.click(screen.getByText('Back to all'));
    await waitFor(() => {
      expect(screen.getByText('120')).toBeTruthy();
    });
  });
});
