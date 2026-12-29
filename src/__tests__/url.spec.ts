import {
  applyUtmParams,
  buildShortUrl,
  cleanHostInput,
  cleanTrackingParams,
  extractUtmParams,
  formatShortLinkCopy,
  generateRandomSlug,
  getDomainHost,
  getFaviconCandidates,
  normalizeInstanceUrl,
  parseCsvLine,
  parseInstanceUrlInput,
  parseSmartConnectInput,
  sanitizeSiteToken,
} from '@src/util/url';

describe('url utilities', () => {
  it('normalizes instance URLs consistently', () => {
    expect(normalizeInstanceUrl('https://s.example.com/')).toBe('https://s.example.com');
    expect(normalizeInstanceUrl('s.example.com/dashboard/links')).toBe(
      'https://s.example.com'
    );
    expect(normalizeInstanceUrl('localhost:3000/api/link/list')).toBe(
      'http://localhost:3000'
    );
    expect(normalizeInstanceUrl('')).toBe('');
  });

  it('cleans tracking parameters while preserving functional query params', () => {
    const dirty =
      'https://example.com/post?id=42&utm_source=twitter&utm_medium=social&fbclid=abc&spm=1.2&page=2';
    const res = cleanTrackingParams(dirty);
    expect(res.removedCount).toBe(4);
    expect(res.removedKeys).toEqual(
      expect.arrayContaining(['utm_source', 'utm_medium', 'fbclid', 'spm'])
    );
    expect(res.cleaned).toBe('https://example.com/post?id=42&page=2');
  });

  it('applies and extracts UTM params', () => {
    const updated = applyUtmParams('https://example.com/launch?ref=home', {
      utm_source: 'newsletter',
      utm_medium: 'email',
      utm_campaign: 'v2',
    });
    expect(extractUtmParams(updated)).toEqual({
      utm_source: 'newsletter',
      utm_medium: 'email',
      utm_campaign: 'v2',
    });
  });

  it('builds short URLs with optional custom domains', () => {
    expect(buildShortUrl('https://s.example.com/', 'abc')).toBe(
      'https://s.example.com/abc'
    );
    expect(buildShortUrl('https://s.example.com', 'abc', 'go.other.dev')).toBe(
      'https://go.other.dev/abc'
    );
  });

  it('handles invalid and non-http URLs safely without throwing', () => {
    expect(getDomainHost('chrome://extensions')).toBe('');
    expect(getDomainHost('not a url')).toBe('');
    expect(getFaviconCandidates('chrome://settings')).toEqual([]);
    expect(getFaviconCandidates('https://github.com/zhuzhuyule/sink-extension')[0]).toContain(
      'github.com'
    );
  });

  it('formats copy output and generates slugs', () => {
    expect(formatShortLinkCopy('https://s.co/x', 'url', 'Title')).toBe('https://s.co/x');
    expect(formatShortLinkCopy('https://s.co/x', 'markdown', 'My [Doc]')).toBe(
      '[My Doc](https://s.co/x)'
    );
    expect(formatShortLinkCopy('https://s.co/x', 'html', 'A & B')).toBe(
      '<a href="https://s.co/x" target="_blank" rel="noopener noreferrer">A &amp; B</a>'
    );
    const slug = generateRandomSlug(8);
    expect(slug).toHaveLength(8);
  });

  it('parses quoted CSV lines properly', () => {
    expect(parseCsvLine('https://example.com,my-slug,"tag1;tag2","hello, world"')).toEqual([
      'https://example.com',
      'my-slug',
      'tag1;tag2',
      'hello, world',
    ]);
  });

  it('parses bare domain and pasted dashboard URLs without requiring https://', () => {
    expect(parseInstanceUrlInput('s.zac.ink')).toEqual({
      protocol: 'https',
      hostInput: 's.zac.ink',
      normalizedUrl: 'https://s.zac.ink',
      hasExplicitProtocol: false,
    });

    expect(parseInstanceUrlInput('localhost:8787')).toEqual({
      protocol: 'http',
      hostInput: 'localhost:8787',
      normalizedUrl: 'http://localhost:8787',
      hasExplicitProtocol: false,
    });

    expect(parseInstanceUrlInput('https://s.zac.ink/dashboard/links?tab=1')).toEqual({
      protocol: 'https',
      hostInput: 's.zac.ink',
      normalizedUrl: 'https://s.zac.ink',
      hasExplicitProtocol: true,
    });

    expect(parseInstanceUrlInput('http://sink.internal/api/verify')).toEqual({
      protocol: 'http',
      hostInput: 'sink.internal',
      normalizedUrl: 'http://sink.internal',
      hasExplicitProtocol: true,
    });

    expect(cleanHostInput('https://https://s.zac.ink/dashboard/')).toBe('s.zac.ink');
  });

  it('parses smart clipboard payloads (.env, curl, CF Access headers, token@host, sink://, JSON)', () => {
    const envParsed = parseSmartConnectInput(`
      NUXT_PUBLIC_SITE_URL="https://s.example.com/dashboard"
      NUXT_SITE_TOKEN="super-secret-token"
      CF_ACCESS_CLIENT_ID=id-123.access
      CF_ACCESS_CLIENT_SECRET=sec-456
    `);
    expect(envParsed).toEqual({
      url: 'https://s.example.com',
      token: 'super-secret-token',
      cfAccessClientId: 'id-123.access',
      cfAccessClientSecret: 'sec-456',
      matchedFields: 4,
    });

    const curlParsed = parseSmartConnectInput(
      'curl -H "Authorization: Bearer my-tok-99" -H "CF-Access-Client-Id: cf-id" -H "CF-Access-Client-Secret: cf-sec" https://go.demo.dev/api/link/list'
    );
    expect(curlParsed).toEqual({
      url: 'https://go.demo.dev',
      token: 'my-tok-99',
      cfAccessClientId: 'cf-id',
      cfAccessClientSecret: 'cf-sec',
      matchedFields: 4,
    });

    const credUrlParsed = parseSmartConnectInput('https://my-token-abc@s.demo.dev');
    expect(credUrlParsed).toEqual({
      url: 'https://s.demo.dev',
      token: 'my-token-abc',
      matchedFields: 2,
    });

    const uriParsed = parseSmartConnectInput(
      'sink://connect?url=s.demo.dev&token=tok12345&name=Work&domains=a.co,b.co'
    );
    expect(uriParsed).toEqual({
      url: 'https://s.demo.dev',
      token: 'tok12345',
      name: 'Work',
      customDomains: ['a.co', 'b.co'],
      matchedFields: 4,
    });

    // Plain single URL or single token is not treated as a structured multi-field paste
    expect(parseSmartConnectInput('https://s.demo.dev')).toBeNull();
    expect(parseSmartConnectInput('plain-token-value')).toBeNull();
  });

  it('sanitizes accidental quotes, Bearer prefix, and zero-width characters in site tokens', () => {
    expect(sanitizeSiteToken('  "my-secret-token"  ')).toBe('my-secret-token');
    expect(sanitizeSiteToken("Bearer 'tok-123456'")).toBe("'tok-123456'");
    expect(sanitizeSiteToken('Bearer tok-123456')).toBe('tok-123456');
    expect(sanitizeSiteToken('\u200Btok-clean\uFEFF')).toBe('tok-clean');
  });
});
