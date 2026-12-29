import {
  fillTrendViewsSeries,
  SinkApiClient,
  SinkApiError,
} from '@src/services/sink-api';

function makeResponse(
  body: unknown,
  options: { status?: number; contentType?: string } = {}
): Response {
  const status = options.status ?? 200;
  const contentType = options.contentType ?? 'application/json';
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'content-type' ? contentType : null,
    },
    text: async () => text,
  } as unknown as Response;
}

describe('SinkApiClient', () => {
  it('sends Bearer token and Cloudflare Access headers', async () => {
    const mockFetch = jest.fn(async () =>
      makeResponse({ userEmail: 'me@example.com', isAdmin: true })
    );
    const client = new SinkApiClient(
      {
        url: 'https://s.example.com/',
        token: 'my-token',
        cfAccessClientId: 'id-123',
        cfAccessClientSecret: 'sec-456',
      },
      mockFetch as unknown as typeof fetch
    );

    const res = await client.verify();
    expect(res.userEmail).toBe('me@example.com');
    const [url, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://s.example.com/api/verify');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer my-token',
      'CF-Access-Client-Id': 'id-123',
      'CF-Access-Client-Secret': 'sec-456',
    });
  });

  it('falls back to /api/link/list?limit=1 when /api/verify returns 404 (legacy Sink)', async () => {
    const mockFetch = jest.fn(async (url: string) => {
      if (url.includes('/api/verify')) {
        return makeResponse({ statusMessage: 'Not Found' }, { status: 404 });
      }
      if (url.includes('/api/config')) {
        return makeResponse({ statusMessage: 'Not Found' }, { status: 404 });
      }
      return makeResponse({ links: [], list_complete: true });
    });
    const client = new SinkApiClient(
      { url: 'https://old.example.com', token: 'tok' },
      mockFetch as unknown as typeof fetch
    );

    const probe = await client.probeInstance();
    expect(probe.legacyMode).toBe(true);
    expect(probe.verify).toBeNull();
  });

  it('encodes query parameters for /api/link/ai properly', async () => {
    const mockFetch = jest.fn(async () => makeResponse({ slug: 'ai-doc' }));
    const client = new SinkApiClient(
      { url: 'https://s.example.com', token: 'tok' },
      mockFetch as unknown as typeof fetch
    );

    const slug = await client.generateAiSlug('https://example.com/a?foo=1&bar=2');
    expect(slug).toBe('ai-doc');
    const [calledUrl] = mockFetch.mock.calls[0] as unknown as [string];
    const parsed = new URL(calledUrl);
    expect(parsed.searchParams.get('url')).toBe('https://example.com/a?foo=1&bar=2');
  });

  it('omits empty slug on createLink so server auto-generates one', async () => {
    const mockFetch = jest.fn(async () =>
      makeResponse(
        { link: { id: 'id1', slug: 'auto99', url: 'https://example.com', createdAt: 1, updatedAt: 1 } },
        { status: 201 }
      )
    );
    const client = new SinkApiClient(
      { url: 'https://s.example.com', token: 'tok' },
      mockFetch as unknown as typeof fetch
    );

    const created = await client.createLink({ url: 'https://example.com', slug: '   ' });
    expect(created.slug).toBe('auto99');
    const [, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).not.toHaveProperty('slug');
  });

  it('detects Cloudflare Access HTML login responses', async () => {
    const mockFetch = jest.fn(async () =>
      makeResponse('<!DOCTYPE html><html><title>Login</title></html>', {
        status: 200,
        contentType: 'text/html; charset=utf-8',
      })
    );
    const client = new SinkApiClient(
      { url: 'https://s.example.com', token: 'tok' },
      mockFetch as unknown as typeof fetch
    );

    await expect(client.verify()).rejects.toMatchObject({
      name: 'SinkApiError',
      code: 'access',
    });
  });

  it('maps 409 response to conflict error', async () => {
    const mockFetch = jest.fn(async () =>
      makeResponse({ statusMessage: 'Slug exists' }, { status: 409 })
    );
    const client = new SinkApiClient(
      { url: 'https://s.example.com', token: 'tok' },
      mockFetch as unknown as typeof fetch
    );

    try {
      await client.createLink({ url: 'https://example.com', slug: 'dup' });
      fail('Expected conflict error');
    } catch (err) {
      expect(err).toBeInstanceOf(SinkApiError);
      expect((err as SinkApiError).code).toBe('conflict');
    }
  });

  it('strips __SINK_MASKED__ password on editLink and sends empty string when explicitly clearing', async () => {
    const mockFetch = jest.fn(async () =>
      makeResponse({
        link: {
          id: 'id-1',
          slug: 'secret',
          url: 'https://example.com',
          createdAt: 1000,
          updatedAt: 1000,
        },
      })
    );
    const client = new SinkApiClient(
      { url: 'https://s.example.com', token: 'tok' },
      mockFetch as unknown as typeof fetch
    );

    await client.editLink({
      url: 'https://example.com',
      slug: 'secret',
      password: '__SINK_MASKED__•••abc',
    });
    const [, firstInit] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(firstInit.body))).not.toHaveProperty('password');

    await client.editLink({
      url: 'https://example.com',
      slug: 'secret',
      password: '',
    });
    const [, secondInit] = mockFetch.mock.calls[1] as unknown as [string, RequestInit];
    expect(JSON.parse(String(secondInit.body))).toHaveProperty('password', '');
  });

  it('zero-fills missing calendar day buckets in fillTrendViewsSeries', () => {
    const startAt = Math.floor(Date.UTC(2026, 11, 20, 0, 0, 0) / 1000);
    const endAt = Math.floor(Date.UTC(2026, 11, 23, 0, 0, 0) / 1000);
    const filled = fillTrendViewsSeries(
      [
        { time: '2026-12-20', visits: 12, visitors: 5 },
        { time: '2026-12-23', visits: 8, visitors: 4 },
      ],
      'day',
      startAt,
      endAt,
      'UTC'
    );

    expect(filled).toEqual([
      { time: '2026-12-20', visits: 12, visitors: 5 },
      { time: '2026-12-21', visits: 0, visitors: 0 },
      { time: '2026-12-22', visits: 0, visitors: 0 },
      { time: '2026-12-23', visits: 8, visitors: 4 },
    ]);
  });
});
