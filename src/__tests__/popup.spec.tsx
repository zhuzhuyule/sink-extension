import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { Provider } from 'jotai';
import { upsertInstance } from '@src/services/storage';
import { clearMemoryStorageForTests } from '@src/util/browser';
import Popup from '@src/popup/Popup';

describe('Popup CompactWorkspace', () => {
  beforeEach(() => {
    clearMemoryStorageForTests();
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ links: [], list_complete: true }),
    })) as unknown as typeof fetch;
  });

  it('shows inline QuickConnect onboarding and still allows standalone QR and Demo Stats', async () => {
    render(
      <Provider>
        <Popup />
      </Provider>
    );
    await waitFor(() => {
      expect(screen.getByText('Connect your Sink instance')).toBeTruthy();
    });

    // Standalone QR Studio works without connecting Sink
    fireEvent.click(screen.getByText('QR'));
    await waitFor(() => {
      expect(screen.getByText('Generate')).toBeTruthy();
      expect(screen.getByText('Decode')).toBeTruthy();
      expect(screen.getByAltText('QR Preview')).toBeTruthy();
    });

    // Stats tab shows Demo Data preview without connecting Sink
    fireEvent.click(screen.getByText('Stats'));
    await waitFor(() => {
      expect(screen.getByText('DEMO')).toBeTruthy();
      expect(screen.getAllByText('Visits').length).toBeGreaterThan(0);
    });
  });

  it('renders LinkComposer and cleans tracking parameters when clicked', async () => {
    await upsertInstance({
      name: 'My Sink',
      url: 'https://s.example.com',
      token: 'secret',
    });

    render(
      <Provider>
        <Popup />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByPlaceholderText('https://example.com/long-url')).toBeTruthy();
    });

    const urlInput = screen.getByPlaceholderText(
      'https://example.com/long-url'
    ) as HTMLInputElement;
    fireEvent.input(urlInput, {
      target: {
        value: 'https://example.com/article?id=7&utm_source=x&fbclid=xyz',
      },
    });

    await waitFor(() => {
      expect(screen.getByText('Clean -2')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Clean -2'));
    expect(urlInput.value).toBe('https://example.com/article?id=7');
  });
});
