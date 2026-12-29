import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'sink-tool');
const DOC_DIR = path.join(ROOT, 'doc');
const STORE_DIR = path.join(ROOT, 'releases', 'store-assets');
const RAW_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sink-shots-raw-'));
const CHROME_PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'sink-chrome-prof-'));

const CHROME_BIN =
  process.env.CHROME_BIN ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
};

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'src/options/index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.join(DIST_DIR, rel);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        const ext = path.extname(fullPath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        fs.createReadStream(fullPath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not Found');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function launchHeadlessChrome() {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      CHROME_BIN,
      [
        '--headless=new',
        '--disable-extensions',
        '--disable-component-extensions-with-background-pages',
        '--disable-default-apps',
        '--mute-audio',
        '--no-first-run',
        '--no-default-browser-check',
        '--hide-scrollbars',
        '--disable-gpu-sandbox',
        `--user-data-dir=${CHROME_PROFILE}`,
        '--remote-debugging-port=0',
        'about:blank',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error(`Timed out waiting for headless Chrome DevTools URL. stderr:\n${stderr}`));
    }, 15_000);

    proc.stderr.on('data', chunk => {
      stderr += chunk.toString('utf8');
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ proc, wsUrl: m[1] });
      }
    });

    proc.on('exit', code => {
      clearTimeout(timer);
      reject(new Error(`Headless Chrome exited early (${code}):\n${stderr}`));
    });
  });
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.pending = new Map();
    ws.addEventListener('message', ev => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      }
    });
  }

  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    return new CdpClient(ws);
  }

  send(method, params = {}, sessionId = undefined) {
    const id = ++this.seq;
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    this.ws.close();
  }
}

function buildDemoData() {
  const nowSec = Math.floor(Date.now() / 1000);
  const links = [
    {
      id: 'lnk-docs',
      slug: 'docs',
      url: 'https://github.com/zhuzhuyule/sink-extension',
      title: 'Sink Browser Extension',
      comment: 'Chrome & Firefox MV3 shortener workspace',
      tags: ['opensource', 'docs'],
      createdAt: nowSec - 3600 * 5,
      updatedAt: nowSec - 3600 * 2,
    },
    {
      id: 'lnk-release',
      slug: 'release',
      url: 'https://github.com/zhuzhuyule/sink-extension/releases',
      title: 'Sink v2.1 Release Notes',
      comment: 'Changelog, signed packages & browser store links',
      tags: ['release', 'launch'],
      createdAt: nowSec - 86400 * 2,
      updatedAt: nowSec - 86400 * 2,
    },
    {
      id: 'lnk-qr',
      slug: 'qr-kit',
      url: 'https://sink.cool/docs/getting-started',
      title: 'Self-Hosted Sink Quickstart',
      comment: 'Deploy Sink on Cloudflare Workers in 2 minutes',
      tags: ['guide', 'cloudflare'],
      createdAt: nowSec - 86400 * 4,
      updatedAt: nowSec - 86400 * 4,
    },
    {
      id: 'lnk-roadmap',
      slug: 'roadmap',
      url: 'https://docs.example.com/sink/roadmap',
      title: 'Product Roadmap & Changelog',
      comment: 'Q1 milestones & community requests',
      tags: ['product'],
      createdAt: nowSec - 86400 * 7,
      updatedAt: nowSec - 86400 * 6,
    },
    {
      id: 'lnk-vault',
      slug: 'beta-access',
      url: 'https://blog.example.com/sink-v2-architecture',
      title: 'Zero-Flicker Extension Architecture',
      comment: 'Password-protected preview build notes',
      password: 'demo',
      tags: ['engineering', 'private'],
      createdAt: nowSec - 86400 * 11,
      updatedAt: nowSec - 86400 * 11,
    },
    {
      id: 'lnk-api',
      slug: 'api-ref',
      url: 'https://developer.chrome.com/docs/extensions',
      title: 'Manifest V3 API Reference',
      comment: 'Minimal permissions & activeTab notes',
      tags: ['dev'],
      createdAt: nowSec - 86400 * 16,
      updatedAt: nowSec - 86400 * 16,
    },
  ];

  const connectedState = {
    version: 2,
    activeInstanceId: 'inst-main',
    instances: [
      {
        id: 'inst-main',
        name: 's.example.com',
        url: 'https://s.example.com',
        token: 'demo-token-2026',
        discoveredDomains: ['s.example.com', 'go.example.com'],
        customDomains: [],
        userEmail: 'alex@example.com',
        isAdmin: true,
        lastVerifiedAt: nowSec,
      },
      {
        id: 'inst-team',
        name: 'team.example.io',
        url: 'https://team.example.io',
        token: 'demo-token-team',
        discoveredDomains: ['team.example.io'],
        customDomains: [],
        cfAccessClientId: 'cf-demo-id',
        lastVerifiedAt: nowSec - 3600,
      },
    ],
    linksCache: {
      'inst-main': links,
    },
    preferences: {
      locale: 'en',
      theme: 'light',
      defaultCopyFormat: 'url',
      autoCopyOnCreate: true,
      autoCleanTracking: false,
      showTabBadge: true,
      autoShowInlineQr: true,
      openInSidePanel: false,
      linksViewMode: 'table',
      popupLinksViewMode: 'table',
      popupLinksSort: 'newest',
      pinnedSlugsByInstance: { 'inst-main': ['docs', 'release'] },
      defaultDomainByInstance: {},
      utmPresets: [
        { id: 'u1', name: 'X / Twitter', params: { utm_source: 'twitter', utm_medium: 'social' } },
        { id: 'u2', name: 'Newsletter', params: { utm_source: 'newsletter', utm_medium: 'email' } },
      ],
    },
    pendingAction: null,
  };

  const onboardingState = {
    ...connectedState,
    activeInstanceId: null,
    instances: [],
    linksCache: {},
  };

  // Build deterministic smooth 14-day views & 7x24 heatmap
  const views = [];
  const visitSeries = [410, 520, 485, 640, 710, 690, 860, 940, 895, 1060, 1190, 1120, 1280, 1390];
  const visitorSeries = [180, 235, 220, 295, 325, 310, 395, 430, 405, 480, 540, 515, 590, 645];
  for (let i = 0; i < visitSeries.length; i += 1) {
    const day = 14 + i;
    views.push({
      time: `2026-12-${String(day).padStart(2, '0')}`,
      visits: visitSeries[i],
      visitors: visitorSeries[i],
    });
  }

  const heatmap = [];
  for (let wd = 0; wd < 7; wd += 1) {
    for (let h = 0; h < 24; h += 1) {
      const workBoost = wd >= 1 && wd <= 5 && h >= 9 && h <= 21 ? 1.5 : 0.55;
      const peak = Math.exp(-Math.pow((h - 15) / 4.5, 2));
      const wave = 0.65 + 0.35 * Math.sin(wd * 1.4 + h * 0.7);
      const visits = Math.max(0, Math.round(68 * workBoost * (0.2 + 0.8 * peak) * wave));
      heatmap.push({ weekday: wd, hour: h, visits, visitors: Math.round(visits * 0.48) });
    }
  }

  const metrics = {
    slug: [
      { name: 'docs', count: 4820 },
      { name: 'release', count: 3190 },
      { name: 'qr-kit', count: 2140 },
      { name: 'roadmap', count: 1490 },
      { name: 'beta-access', count: 820 },
      { name: 'api-ref', count: 380 },
    ],
    country: [
      { name: 'US', count: 4620 },
      { name: 'DE', count: 2140 },
      { name: 'SG', count: 1980 },
      { name: 'JP', count: 1650 },
      { name: 'GB', count: 1290 },
      { name: 'CA', count: 1160 },
    ],
    referer: [
      { name: 'github.com', count: 5240 },
      { name: '(direct)', count: 3680 },
      { name: 'news.ycombinator.com', count: 1840 },
      { name: 'x.com', count: 1290 },
      { name: 'docs.example.com', count: 790 },
    ],
    browser: [
      { name: 'Chrome', count: 8120 },
      { name: 'Arc', count: 1940 },
      { name: 'Firefox', count: 1580 },
      { name: 'Safari', count: 1200 },
    ],
    os: [
      { name: 'macOS', count: 6840 },
      { name: 'Windows', count: 3610 },
      { name: 'Linux', count: 1540 },
      { name: 'iOS', count: 850 },
    ],
    deviceType: [
      { name: 'Desktop', count: 11260 },
      { name: 'Mobile', count: 1580 },
    ],
    utm_source: [
      { name: 'github', count: 4120 },
      { name: 'twitter', count: 2290 },
      { name: 'newsletter', count: 1480 },
    ],
  };

  return { connectedState, onboardingState, links, views, heatmap, metrics };
}

function makeInitScript({ state, mode, links, views, heatmap, metrics }) {
  return `(() => {
    const STORAGE_KEY = 'sink_v2_state';
    const SNAPSHOT_KEY = 'sink_v2_sync_snapshot';
    let memState = ${JSON.stringify(state)};
    const demoLinks = ${JSON.stringify(links)};
    const demoViews = ${JSON.stringify(views)};
    const demoHeatmap = ${JSON.stringify(heatmap)};
    const demoMetrics = ${JSON.stringify(metrics)};
    const mode = ${JSON.stringify(mode)};

    try {
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(memState));
    } catch {}

    // Mock chrome.* APIs cleanly so zero OriginPermissionBanner flashes & real demo tabs appear
    const listeners = [];
    window.chrome = {
      runtime: {
        getManifest: () => ({
          manifest_version: 3,
          version: '2.1.2',
          permissions: ['storage', 'activeTab', 'scripting', 'contextMenus', 'sidePanel', 'notifications'],
          optional_host_permissions: ['http://*/*', 'https://*/*'],
        }),
        getURL: p => '/' + String(p || '').replace(/^\\/+/, ''),
        sendMessage: (_msg, cb) => { cb && cb({ ok: true }); return Promise.resolve({ ok: true }); },
      },
      storage: {
        local: {
          get: (keys, cb) => {
            const out = { [STORAGE_KEY]: memState };
            if (typeof cb === 'function') cb(out);
            return Promise.resolve(out);
          },
          set: (items, cb) => {
            if (items && items[STORAGE_KEY]) {
              memState = items[STORAGE_KEY];
              try { localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(memState)); } catch {}
            }
            if (typeof cb === 'function') cb();
            return Promise.resolve();
          },
          remove: (_keys, cb) => {
            if (typeof cb === 'function') cb();
            return Promise.resolve();
          },
        },
        onChanged: {
          addListener: fn => listeners.push(fn),
          removeListener: () => {},
        },
      },
      permissions: {
        contains: (_q, cb) => { if (cb) cb(true); return Promise.resolve(true); },
        request: (_q, cb) => { if (cb) cb(true); return Promise.resolve(true); },
      },
      tabs: {
        query: (q, cb) => {
          const tabs = mode === 'onboarding'
            ? [{ id: 2, active: false, url: 'https://s.example.com/dashboard/links', title: 'Sink Dashboard' }]
            : [{ id: 1, active: true, windowId: 1, url: 'https://github.com/zhuzhuyule/sink-extension?utm_source=github&fbclid=demo21', title: 'Sink Browser Extension' }];
          if (typeof cb === 'function') cb(tabs);
          return Promise.resolve(tabs);
        },
      },
      scripting: {
        executeScript: (_opts, cb) => {
          const res = [{ result: { token: 'demo-site-token', isCfAccessPage: false, isAuthedWithoutSiteToken: false } }];
          if (typeof cb === 'function') cb(res);
          return Promise.resolve(res);
        },
      },
      sidePanel: { open: () => Promise.resolve(), setPanelBehavior: () => Promise.resolve() },
      i18n: { getUILanguage: () => 'en' },
    };

    // Deterministic SVG vector favicons (instant 0ms load, crisp at @2x, zero external network flake)
    function makeSvgFavicon(bg, fg, glyph) {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
        + '<rect width="32" height="32" rx="7" fill="' + bg + '"/>'
        + glyph.replace(/CURRENT/g, fg)
        + '</svg>';
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    const FAVICON_BY_HOST = {
      'github.com': makeSvgFavicon('#18181B', '#FFFFFF', '<path fill="CURRENT" d="M16 6.5a9.5 9.5 0 0 0-3 18.5c.48.09.65-.2.65-.46v-1.6c-2.65.58-3.2-1.27-3.2-1.27-.43-1.1-1.06-1.4-1.06-1.4-.87-.6.06-.58.06-.58.96.07 1.46.99 1.46.99.85 1.46 2.24 1.04 2.79.8.09-.62.33-1.04.6-1.28-2.12-.24-4.34-1.06-4.34-4.7 0-1.04.37-1.89.98-2.56-.1-.24-.42-1.21.09-2.52 0 0 .8-.26 2.62.98a9.1 9.1 0 0 1 4.76 0c1.82-1.24 2.62-.98 2.62-.98.51 1.31.19 2.28.1 2.52.61.67.98 1.52.98 2.56 0 3.65-2.23 4.46-4.36 4.7.34.3.65.88.65 1.77v2.63c0 .26.17.56.66.46A9.5 9.5 0 0 0 16 6.5Z"/>'),
      'support.ause.cc': makeSvgFavicon('#0F766E', '#FFFFFF', '<path fill="none" stroke="CURRENT" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M16 22.8s-6.5-4-6.5-8.7a3.9 3.9 0 0 1 6.5-2.9 3.9 3.9 0 0 1 6.5 2.9c0 4.7-6.5 8.7-6.5 8.7Z"/>'),
      'sink.cool': makeSvgFavicon('#111827', '#34D399', '<path fill="CURRENT" d="M17.6 6.5 9.8 17.1h5.6l-1 8.4 7.8-10.6h-5.6l1-8.4Z"/>'),
      'docs.example.com': makeSvgFavicon('#2563EB', '#FFFFFF', '<path fill="none" stroke="CURRENT" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M9.5 9h13v14h-13zM13 13.5h6M13 17.5h4.5"/>'),
      'blog.example.com': makeSvgFavicon('#7C3AED', '#FFFFFF', '<path fill="none" stroke="CURRENT" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M10 21.5 20.5 11l-3-3L7 18.5V21.5h3Z"/>'),
      'developer.chrome.com': makeSvgFavicon('#059669', '#FFFFFF', '<circle cx="16" cy="16" r="6.8" fill="none" stroke="CURRENT" stroke-width="2.2"/><circle cx="16" cy="16" r="2.5" fill="CURRENT"/>'),
    };

    const origImgSrcDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    if (origImgSrcDesc && origImgSrcDesc.set) {
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        get() { return origImgSrcDesc.get.call(this); },
        set(val) {
          const str = String(val || '');
          if (str.includes('favicon.ico') || str.includes('duckduckgo.com/ip3/')) {
            let host = '';
            const ddg = str.match(/duckduckgo\\.com\\/ip3\\/([^/]+)\\.ico/);
            if (ddg) host = ddg[1];
            else {
              try { host = new URL(str).hostname; } catch {}
            }
            const replacement = FAVICON_BY_HOST[host] || FAVICON_BY_HOST['sink.cool'];
            origImgSrcDesc.set.call(this, replacement);
            return;
          }
          origImgSrcDesc.set.call(this, val);
        },
        configurable: true,
      });
    }

    // Intercept Sink API fetches for live demo numbers & charts
    const origFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.startsWith('https://s.example.com/api/')) {
        const u = new URL(url);
        const p = u.pathname;
        const jsonResp = data => new Response(JSON.stringify(data), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
        if (p === '/api/link/list') return jsonResp({ links: demoLinks, list_complete: true });
        if (p === '/api/link/tags') {
          return jsonResp({
            tags: [
              { name: 'opensource', count: 1 },
              { name: 'docs', count: 1 },
              { name: 'release', count: 1 },
              { name: 'guide', count: 1 },
            ],
          });
        }
        if (p === '/api/stats/counters') {
          const isSingle = Boolean(u.searchParams.get('slug') || u.searchParams.get('id'));
          return jsonResp({
            data: [isSingle ? { visits: 4820, visitors: 1940, referers: 18 } : { visits: 12840, visitors: 4920, referers: 38 }],
          });
        }
        if (p === '/api/stats/views') return jsonResp({ data: demoViews });
        if (p === '/api/stats/heatmap') return jsonResp({ data: demoHeatmap });
        if (p === '/api/stats/metrics') {
          const type = u.searchParams.get('type') || 'slug';
          return jsonResp({ data: demoMetrics[type] || [] });
        }
        if (p === '/api/logs/events') return jsonResp({ data: [] });
        return jsonResp({ ok: true });
      }
      return origFetch(input, init);
    };
  })();`;
}

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function captureScene(cdp, { url, width, height, initScript, afterLoadJs, outPath, clipSelector }) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  try {
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send(
      'Emulation.setDeviceMetricsOverride',
      { width, height, deviceScaleFactor: 2, mobile: false },
      sessionId
    );
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: initScript }, sessionId);
    await cdp.send('Page.navigate', { url }, sessionId);
    await sleep(1200);

    if (afterLoadJs) {
      await cdp.send(
        'Runtime.evaluate',
        { expression: afterLoadJs, awaitPromise: true, returnByValue: true },
        sessionId
      );
      await sleep(500);
    }

    let clip;
    if (clipSelector) {
      const evalRes = await cdp.send(
        'Runtime.evaluate',
        {
          expression: `(() => {
            const el = document.querySelector(${JSON.stringify(clipSelector)});
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.left, y: r.top, width: r.width, height: r.height, scale: 1 };
          })()`,
          returnByValue: true,
        },
        sessionId
      );
      if (evalRes?.result?.value) {
        clip = evalRes.result.value;
      }
    }

    const shot = await cdp.send(
      'Page.captureScreenshot',
      clip ? { format: 'png', clip } : { format: 'png' },
      sessionId
    );
    fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
    console.log(`✓ Captured ${path.basename(outPath)} (${width}x${height} @2x)`);
  } finally {
    await cdp.send('Target.closeTarget', { targetId }).catch(() => {});
  }
}

function composeImages() {
  fs.mkdirSync(STORE_DIR, { recursive: true });
  // Remove stale old screenshots in STORE_DIR
  for (const existing of fs.readdirSync(STORE_DIR)) {
    if (existing.endsWith('.png')) {
      fs.unlinkSync(path.join(STORE_DIR, existing));
    }
  }

  const pyScript = `
import os, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont

raw_dir = ${JSON.stringify(RAW_DIR)}
doc_dir = ${JSON.stringify(DOC_DIR)}
store_dir = ${JSON.stringify(STORE_DIR)}
icon_path = ${JSON.stringify(path.join(ROOT, 'public', 'icon256.png'))}

def load_font(size, bold=False):
    candidates = (
        [
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
            "/System/Library/Fonts/HelveticaNeue.ttc",
            "/System/Library/Fonts/SFNS.ttf",
        ]
        if bold
        else [
            "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/System/Library/Fonts/HelveticaNeue.ttc",
            "/System/Library/Fonts/SFNS.ttf",
        ]
    )
    for p in candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()

def make_studio_bg(w, h):
    # Subtle Cupertino cool-neutral backdrop with soft ambient radial highlight
    img = Image.new("RGBA", (w, h), (244, 247, 250, 255))
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([int(w * 0.12), -int(h * 0.25), int(w * 0.88), int(h * 0.65)], fill=(16, 185, 129, 20))
    gd.ellipse([int(w * 0.55), int(h * 0.45), int(w * 1.15), int(h * 1.15)], fill=(56, 189, 248, 16))
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    img.alpha_composite(glow)
    return img

def round_corners(img, radius):
    mask = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([(0, 0), img.size], radius=radius, fill=255)
    out = img.convert("RGBA")
    out.putalpha(mask)
    return out

def place_card(canvas, raw_img, box_x, box_y, target_w, target_h, radius=16, shadow_alpha=36):
    resized = raw_img.convert("RGBA").resize((target_w, target_h), Image.Resampling.LANCZOS)
    rounded = round_corners(resized, radius)

    pad = 44
    sh = Image.new("RGBA", (target_w + pad * 2, target_h + pad * 2), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.rounded_rectangle([(pad, pad + 12), (pad + target_w, pad + target_h + 12)], radius=radius, fill=(15, 23, 42, shadow_alpha))
    sh = sh.filter(ImageFilter.GaussianBlur(20))
    canvas.alpha_composite(sh, (box_x - pad, box_y - pad))
    canvas.alpha_composite(rounded, (box_x, box_y))

    bd = ImageDraw.Draw(canvas)
    bd.rounded_rectangle([(box_x, box_y), (box_x + target_w, box_y + target_h)], radius=radius, outline=(203, 213, 225, 210), width=1)

def draw_header(canvas, title, subtitle):
    W = canvas.width
    d = ImageDraw.Draw(canvas)
    f_title = load_font(32, bold=True)
    f_sub = load_font(16, bold=False)

    tb = d.textbbox((0, 0), title, font=f_title)
    tw = tb[2] - tb[0]
    d.text(((W - tw) // 2, 26), title, font=f_title, fill=(15, 23, 42, 255))

    sb = d.textbbox((0, 0), subtitle, font=f_sub)
    sw = sb[2] - sb[0]
    d.text(((W - sw) // 2, 70), subtitle, font=f_sub, fill=(71, 85, 105, 255))

# 1. Popup 2-up (Store 1280x800 + Doc 1280x720)
pop_shorten = Image.open(os.path.join(raw_dir, "raw-popup-shorten.png"))
pop_links = Image.open(os.path.join(raw_dir, "raw-popup-links.png"))

def build_popup_2up(out_path, H, with_header=True):
    W = 1280
    bg = make_studio_bg(W, H)
    top_y = 114 if with_header else 36
    if with_header:
        draw_header(
            bg,
            "Instant Short Links, Live QR & 3-Mode Link Manager",
            "Clean tracking parameters, scan inline QR codes, and inspect link sparklines right inside the popup",
        )
    avail_h = H - top_y - 34
    # Place both 540px popups cleanly side-by-side at readable scale (~565px wide each)
    col_w = 572
    gap = 36
    left_x = (W - col_w * 2 - gap) // 2
    right_x = left_x + col_w + gap

    # Scale each maintaining exact aspect ratio
    lh = int(pop_shorten.height * (col_w / pop_shorten.width))
    if lh > avail_h:
        col_w_l = int(pop_shorten.width * (avail_h / pop_shorten.height))
        lh = avail_h
    else:
        col_w_l = col_w

    rh = int(pop_links.height * (col_w / pop_links.width))
    if rh > avail_h:
        col_w_r = int(pop_links.width * (avail_h / pop_links.height))
        rh = avail_h
    else:
        col_w_r = col_w

    total_w = col_w_l + gap + col_w_r
    lx = (W - total_w) // 2
    rx = lx + col_w_l + gap
    ly = top_y + (avail_h - lh) // 2
    ry = top_y + (avail_h - rh) // 2

    place_card(bg, pop_shorten, lx, ly, col_w_l, lh, radius=18, shadow_alpha=40)
    place_card(bg, pop_links, rx, ry, col_w_r, rh, radius=18, shadow_alpha=40)
    bg.convert("RGB").save(out_path, format="PNG", optimize=True)
    print(f"Saved {out_path} ({W}x{H} RGB)")

build_popup_2up(os.path.join(store_dir, "screenshot-1-popup.png"), 800, with_header=True)
build_popup_2up(os.path.join(doc_dir, "popup.png"), 680, with_header=False)

# 2. Single-window Desktop Showcase helper (fills ~86% width with razor-sharp readable UI)
def build_single_slide(raw_name, store_out, doc_out, title, subtitle):
    raw = Image.open(os.path.join(raw_dir, raw_name))
    rw, rh = raw.size

    # Store 1280x800 RGB with header
    if store_out:
        W, H = 1280, 800
        bg = make_studio_bg(W, H)
        draw_header(bg, title, subtitle)
        top_y = 112
        max_w, max_h = 1168, H - top_y - 26
        scale = min(max_w / rw, max_h / rh)
        nw, nh = int(rw * scale), int(rh * scale)
        x = (W - nw) // 2
        y = top_y + (max_h - nh) // 2
        place_card(bg, raw, x, y, nw, nh, radius=16, shadow_alpha=38)
        bg.convert("RGB").save(store_out, format="PNG", optimize=True)
        print(f"Saved {store_out} ({W}x{H} RGB, ui={nw}x{nh})")

    # Doc clean framed screenshot (1280x800 RGB without marketing header)
    if doc_out:
        W, H = 1280, 800
        bg = make_studio_bg(W, H)
        max_w, max_h = 1200, 736
        scale = min(max_w / rw, max_h / rh)
        nw, nh = int(rw * scale), int(rh * scale)
        x = (W - nw) // 2
        y = (H - nh) // 2
        place_card(bg, raw, x, y, nw, nh, radius=16, shadow_alpha=34)
        bg.convert("RGB").save(doc_out, format="PNG", optimize=True)
        print(f"Saved {doc_out} ({W}x{H} RGB, ui={nw}x{nh})")

build_single_slide(
    "raw-workspace.png",
    os.path.join(store_dir, "screenshot-2-workspace.png"),
    os.path.join(doc_dir, "option.png"),
    "Centered Short Link Workspace & Compound Filtering",
    "Table & card views, batch visit counts, tags, pinning, CSV/JSON import-export, and multi-instance switching",
)

build_single_slide(
    "raw-analytics.png",
    os.path.join(store_dir, "screenshot-3-analytics.png"),
    os.path.join(doc_dir, "analytics.png"),
    "Interactive Traffic Analytics & 7x24 Activity Heatmap",
    "Track visits, unique visitors, referrers, hourly heatmaps, and click any top link to drill down",
)

build_single_slide(
    "raw-qr-studio.png",
    os.path.join(store_dir, "screenshot-4-qr-studio.png"),
    os.path.join(doc_dir, "QRCode.png"),
    "Artistic QR Studio & Offline QR Decoder",
    "Style module dots, finder eyes, gradients, and center logos — copy PNG or export crisp vector SVG",
)

build_single_slide(
    "raw-onboarding.png",
    None,
    os.path.join(doc_dir, "login.png"),
    "",
    "",
)

# 3. High-craft Small Promo Tile: 440x280 24-bit RGB PNG (no alpha)
PW, PH = 440, 280
promo = make_studio_bg(PW, PH)
pd = ImageDraw.Draw(promo)

# Subtle floating inner white card for depth & architectural polish
card_box = (24, 24, PW - 24, PH - 24)
sh = Image.new("RGBA", (PW, PH), (0, 0, 0, 0))
sd = ImageDraw.Draw(sh)
sd.rounded_rectangle([(24, 30), (PW - 24, PH - 18)], radius=20, fill=(15, 23, 42, 22))
sh = sh.filter(ImageFilter.GaussianBlur(12))
promo.alpha_composite(sh)

pd.rounded_rectangle(card_box, radius=20, fill=(255, 255, 255, 245), outline=(226, 232, 240, 255), width=1)

# Supersampled crisp brand mark from 256px source
icon_src = Image.open(icon_path).convert("RGBA")
icon = icon_src.resize((72, 72), Image.Resampling.LANCZOS)
promo.alpha_composite(icon, ((PW - 72) // 2, 50))

pf_title = load_font(28, bold=True)
pf_pill = load_font(12, bold=True)
pf_sub = load_font(14, bold=False)

title_txt = "Sink Tool"
tb = pd.textbbox((0, 0), title_txt, font=pf_title)
tw = tb[2] - tb[0]
pd.text(((PW - tw) // 2, 134), title_txt, font=pf_title, fill=(15, 23, 42, 255))

# Subtle emerald version pill
pill_txt = "Self-Hosted URL Shortener"
pb = pd.textbbox((0, 0), pill_txt, font=pf_pill)
pw_txt = pb[2] - pb[0]
pill_w = pw_txt + 22
pill_x = (PW - pill_w) // 2
pd.rounded_rectangle([(pill_x, 174), (pill_x + pill_w, 198)], radius=12, fill=(236, 253, 245, 255), outline=(167, 243, 208, 255), width=1)
pd.text((pill_x + 11, 179), pill_txt, font=pf_pill, fill=(4, 120, 87, 255))

sub_txt = "Short Links  •  Analytics  •  QR Studio"
sb = pd.textbbox((0, 0), sub_txt, font=pf_sub)
sw = sb[2] - sb[0]
pd.text(((PW - sw) // 2, 214), sub_txt, font=pf_sub, fill=(71, 85, 105, 255))

promo_path = os.path.join(store_dir, "promo-small-440x280.png")
promo.convert("RGB").save(promo_path, format="PNG", optimize=True)
print(f"Saved {promo_path} ({PW}x{PH} RGB)")
`;

  execFileSync('python3', ['-c', pyScript], { stdio: 'inherit' });
}

async function main() {
  if (!fs.existsSync(path.join(DIST_DIR, 'manifest.json'))) {
    throw new Error('sink-tool/ build missing. Run `pnpm build:chrome` first.');
  }

  const { server, baseUrl } = await startStaticServer();
  const { proc, wsUrl } = await launchHeadlessChrome();
  const cdp = await CdpClient.connect(wsUrl);
  const demo = buildDemoData();

  try {
    const connectedInit = makeInitScript({
      state: demo.connectedState,
      mode: 'connected',
      links: demo.links,
      views: demo.views,
      heatmap: demo.heatmap,
      metrics: demo.metrics,
    });

    const onboardingInit = makeInitScript({
      state: demo.onboardingState,
      mode: 'onboarding',
      links: [],
      views: [],
      heatmap: [],
      metrics: {},
    });

    // 1. Popup Shortener + Live Inline QR + Tracking Param Cleaner
    await captureScene(cdp, {
      url: `${baseUrl}/src/popup/index.html`,
      width: 540,
      height: 410,
      initScript: connectedInit,
      clipSelector: '.sink-popup-body',
      outPath: path.join(RAW_DIR, 'raw-popup-shorten.png'),
    });

    // 2. Popup Links Tab (Table mode + clicked first row expanding Sparkline detail)
    await captureScene(cdp, {
      url: `${baseUrl}/src/popup/index.html`,
      width: 540,
      height: 590,
      initScript: connectedInit,
      afterLoadJs: `(async () => {
        const tabs = Array.from(document.querySelectorAll('button'));
        const linksBtn = tabs.find(b => /Links\\s*\\(/i.test(b.textContent || ''));
        if (linksBtn) linksBtn.click();
        await new Promise(r => setTimeout(r, 350));
        const firstRow = document.querySelector('tbody tr');
        if (firstRow) firstRow.click();
        await new Promise(r => setTimeout(r, 550));
      })()`,
      clipSelector: '.sink-popup-body',
      outPath: path.join(RAW_DIR, 'raw-popup-links.png'),
    });

    // 3. Centered Options Workspace (Links Manager Table)
    await captureScene(cdp, {
      url: `${baseUrl}/src/options/index.html#links`,
      width: 1240,
      height: 740,
      initScript: connectedInit,
      outPath: path.join(RAW_DIR, 'raw-workspace.png'),
    });

    // 4. Centered Options Analytics Studio (KPIs + TrendAreaChart + 7x24 Heatmap)
    await captureScene(cdp, {
      url: `${baseUrl}/src/options/index.html#analytics`,
      width: 1220,
      height: 860,
      initScript: connectedInit,
      afterLoadJs: `(async () => { await new Promise(r => setTimeout(r, 450)); })()`,
      outPath: path.join(RAW_DIR, 'raw-analytics.png'),
    });

    // 5. Centered Options Artistic QR Studio (Connected + Emerald Gradient Preset + Rounded Dots)
    await captureScene(cdp, {
      url: `${baseUrl}/src/options/index.html#qr`,
      width: 1080,
      height: 670,
      initScript: connectedInit,
      afterLoadJs: `(async () => {
        const input = document.querySelector('input[type="url"]');
        if (input) {
          input.value = 'https://s.example.com/docs';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
        // Click Emerald / Mint gradient color preset (last preset circle) so the QR showcases vibrant gradient styling
        const presetBtns = Array.from(document.querySelectorAll('button[title]')).filter(b =>
          b.className.includes('rounded-full') && b.className.includes('h-5') && b.className.includes('w-5')
        );
        if (presetBtns.length >= 2) {
          presetBtns[presetBtns.length - 1].click();
        }
        await new Promise(r => setTimeout(r, 400));
      })()`,
      outPath: path.join(RAW_DIR, 'raw-qr-studio.png'),
    });

    // 6. Centered Unconnected Onboarding with Detected Dashboard 1-Click Sync Banner
    await captureScene(cdp, {
      url: `${baseUrl}/src/options/index.html`,
      width: 1060,
      height: 660,
      initScript: onboardingInit,
      afterLoadJs: `(async () => { await new Promise(r => setTimeout(r, 500)); })()`,
      outPath: path.join(RAW_DIR, 'raw-onboarding.png'),
    });

    composeImages();
  } finally {
    cdp.close();
    proc.kill('SIGTERM');
    await new Promise(r => {
      proc.once('exit', r);
      setTimeout(r, 1200);
    });
    server.close();
    try { fs.rmSync(RAW_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
    try { fs.rmSync(CHROME_PROFILE, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
