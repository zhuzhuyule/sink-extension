import {
  applyUtmParams,
  buildShortUrl,
  cleanTrackingParams,
  extractUtmParams,
  formatShortLinkCopy,
  generateRandomSlug,
  getDomainHost,
  getFaviconCandidates,
  normalizeInstanceUrl,
  parseCsvLine,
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
});
