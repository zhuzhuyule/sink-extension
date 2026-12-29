import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { Provider } from 'jotai';
import { LinkComposer } from '@src/components/LinkComposer';
import type { SinkInstance, SinkLink } from '@src/types/sink';

const instanceA: SinkInstance = {
  id: 'inst-a',
  name: 'Instance A',
  url: 'https://a.example.com',
  token: 'token-a',
};

const instanceB: SinkInstance = {
  id: 'inst-b',
  name: 'Instance B',
  url: 'https://b.example.com',
  token: 'token-b',
};

const linkFromA: SinkLink = {
  id: 'id-a1',
  url: 'https://example.com/matched',
  slug: 'match-a',
  comment: 'Link on instance A',
  createdAt: 1000,
  updatedAt: 1000,
};

describe('LinkComposer edit state regression tests', () => {
  beforeEach(() => {
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ data: [] }),
    })) as unknown as typeof fetch;
  });

  it('exits edit mode when Cancel is clicked after inline duplicate Edit', async () => {
    render(
      <Provider>
        <LinkComposer
          instance={instanceA}
          existingLinks={[linkFromA]}
          initialUrl={linkFromA.url}
          onSaved={jest.fn()}
          onOpenQr={jest.fn()}
        />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Edit')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Edit'));

    await waitFor(() => {
      expect(screen.getByText('Save Changes')).toBeTruthy();
      expect(screen.getByText('Cancel')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Cancel'));

    await waitFor(() => {
      expect(screen.queryByText('Save Changes')).toBeNull();
      expect(screen.getByText('Create & Copy')).toBeTruthy();
    });
  });

  it('clears edit mode and prevents leaking link fields when instance changes', async () => {
    const onCancelEdit = jest.fn();

    const { rerender } = render(
      <Provider>
        <LinkComposer
          instance={instanceA}
          existingLinks={[linkFromA]}
          initialUrl=''
          editingLink={linkFromA}
          onSaved={jest.fn()}
          onCancelEdit={onCancelEdit}
          onOpenQr={jest.fn()}
        />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Save Changes')).toBeTruthy();
      const input = screen.getByPlaceholderText(
        'https://example.com/long-url'
      ) as HTMLInputElement;
      expect(input.value).toBe(linkFromA.url);
    });

    // Simulate parent switching instance while editingLink briefly still points at old instance
    rerender(
      <Provider>
        <LinkComposer
          instance={instanceB}
          existingLinks={[]}
          initialUrl='https://new-tab.example.com'
          editingLink={linkFromA}
          onSaved={jest.fn()}
          onCancelEdit={onCancelEdit}
          onOpenQr={jest.fn()}
        />
      </Provider>
    );

    await waitFor(() => {
      expect(onCancelEdit).toHaveBeenCalled();
      expect(screen.queryByText('Save Changes')).toBeNull();
      expect(screen.getByText('Create & Copy')).toBeTruthy();
      const input = screen.getByPlaceholderText(
        'https://example.com/long-url'
      ) as HTMLInputElement;
      expect(input.value).toBe('https://new-tab.example.com');
    });
  });

  it('hydrates edit fields synchronously on Frame 0 and exits edit mode when editingLink clears to null', async () => {
    const { rerender } = render(
      <Provider>
        <LinkComposer
          instance={instanceA}
          existingLinks={[linkFromA]}
          initialUrl='https://current-tab.example.com'
          editingLink={linkFromA}
          compact
          onSaved={jest.fn()}
          onOpenQr={jest.fn()}
        />
      </Provider>
    );

    // Synchronous Frame-0 assertions (no waitFor needed)
    expect(screen.getByText('Save Changes')).toBeTruthy();
    const urlInput = screen.getByPlaceholderText(
      'https://example.com/long-url'
    ) as HTMLInputElement;
    expect(urlInput.value).toBe(linkFromA.url);
    const slugInput = screen.getByPlaceholderText(
      'Leave empty to auto-generate'
    ) as HTMLInputElement;
    expect(slugInput.value).toBe(linkFromA.slug);

    // Clearing editingLink prop returns composer to create mode with initialUrl
    rerender(
      <Provider>
        <LinkComposer
          instance={instanceA}
          existingLinks={[linkFromA]}
          initialUrl='https://current-tab.example.com'
          editingLink={null}
          compact
          onSaved={jest.fn()}
          onOpenQr={jest.fn()}
        />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.queryByText('Save Changes')).toBeNull();
      expect(screen.getByText('Create & Copy')).toBeTruthy();
      expect(urlInput.value).toBe('https://current-tab.example.com');
    });
  });

  it('hides __SINK_MASKED__ password raw value, blocks reserved slugs, and supports Use page title', async () => {
    const maskedLink: SinkLink = {
      ...linkFromA,
      id: 'id-masked',
      slug: 'vault',
      password: '__SINK_MASKED__•••xyz',
    };

    const { unmount } = render(
      <Provider>
        <LinkComposer
          instance={instanceA}
          existingLinks={[maskedLink]}
          editingLink={maskedLink}
          compact={false}
          onSaved={jest.fn()}
          onOpenQr={jest.fn()}
        />
      </Provider>
    );

    // Masked password must NOT populate raw __SINK_MASKED__ string into the input
    const pwdInput = screen.getByPlaceholderText(
      /Leave empty to keep existing password/i
    ) as HTMLInputElement;
    expect(pwdInput.value).toBe('');
    expect(pwdInput.placeholder).toContain('•••xyz');
    expect(screen.getByText('Remove')).toBeTruthy();
    unmount();

    // Create mode: reserved slug validation + Use page title shortcut
    render(
      <Provider>
        <LinkComposer
          instance={instanceA}
          existingLinks={[]}
          initialUrl='https://docs.example.com/guide'
          initialTitle='Sink Getting Started Guide'
          compact={false}
          onSaved={jest.fn()}
          onOpenQr={jest.fn()}
        />
      </Provider>
    );

    // Open Tags & Note section and click Use page title
    fireEvent.click(screen.getByText('Tags & Note'));
    const useTitleBtn = screen.getByText('Use page title');
    fireEvent.click(useTitleBtn);
    const noteArea = screen.getByPlaceholderText(
      'Optional note to remember this link'
    ) as HTMLTextAreaElement;
    expect(noteArea.value).toBe('Sink Getting Started Guide');

    // Attempt reserved slug 'dashboard'
    const slugInput = screen.getByPlaceholderText(
      'Leave empty to auto-generate'
    ) as HTMLInputElement;
    fireEvent.input(slugInput, { target: { value: 'dashboard' } });
    fireEvent.click(screen.getByText('Create & Copy'));

    await waitFor(() => {
      expect(
        screen.getByText('This slug is reserved by Sink system routes.')
      ).toBeTruthy();
    });
  });
});
