<div align="right">Language: 🇺🇸
<a title="Chinese" href="doc/cn/README.md">🇨🇳</a></div>

<h1 align="center">Sink Browser Extension (v2.0)</h1>

<p align="center">A fast, minimal-permission Chrome, Edge, Arc, and Firefox extension for your self-hosted <a href="https://github.com/ccbikai/Sink">Sink</a> link shortener.</p>

## What's New in v2.0

- **Full Bilingual UI (`English` / `简体中文`)** — Auto-detects browser language, supports instant switching in the header, and localizes manifest metadata and context menus (resolves [#3](https://github.com/zhuzhuyule/sink-extension/issues/3)).
- **Chrome & Firefox MV3 Support** — Dual-target build pipeline producing `sink-tool/` (Chrome/Edge/Arc) and `sink-tool-firefox/` (Firefox 115+), with Chrome Side Panel & Firefox Sidebar support (resolves [#2](https://github.com/zhuzhuyule/sink-extension/issues/2)).
- **Hardened Permissions & Clean Manifest** — Removes unused `content_scripts`, `newtab`, `devtools`, invalid `web_accessible_resources`, and unsigned `.crx` artifacts. Requests `optional_host_permissions` strictly for the Sink origins you configure — no `<all_urls>` script injection and no server-side CORS needed (addresses [#4](https://github.com/zhuzhuyule/sink-extension/issues/4)).
- **Full Upstream Sink Capability Parity** — Multi-instance switcher, Cloudflare Access (`CF-Access-Client-Id` / `CF-Access-Client-Secret`), multi-domain selector, Auto / Random / AI slug generation (empty slug handled natively without requiring Workers AI, resolves [#1](https://github.com/zhuzhuyule/sink-extension/issues/1)), tags with autocomplete, notes, expiration presets & custom datetime, password protection, UTM campaign builder with saved presets, OpenGraph preview & AI suggestion, cloaking, reverse proxy, query forwarding, unsafe warning page, iOS/Android app redirects, and geo-routing rules.
- **Built-in Analytics Studio** — Inline visit/visitor/referrer counters and 24h / 7d / 30d sparklines in Popup & Side Panel, plus a full Dashboard Analytics view with KPIs, trend chart, 7×24 activity heatmap, dimension rankings, and recent access logs.
- **Browser-Exclusive Superpowers**:
  - **URL Tracking Parameter Cleaner** — 1-click removal (or optional auto-clean) for `utm_*`, `fbclid`, `gclid`, `msclkid`, `spm`, `igshid`, and more.
  - **Batch Open-Tabs Shortener** — Select tabs in the current window, attach shared tags, batch-shorten, and export as Markdown / URLs / CSV.
  - **QR Code Studio** — Color themes, custom foreground/background colors, optional center logo, copy PNG, download PNG & SVG.
  - **Rich Copy Formats & Active Tab Badge** — Plain URL, Markdown `[Title](shortUrl)`, HTML `<a>`, and an automatic `✓` toolbar badge when the current tab already has a short link.

## Seamless Upgrade from v0.0.5

Existing v0.0.5 settings (`setting_key`) and cached links (`localStorage.cachedLinks`) are migrated automatically into the v2 multi-instance storage format on first load.

## Installation

> **Important (Avoiding accidental deletion in Chrome):** Always extract the zip archive into a **permanent folder** before loading it as an unpacked extension (`chrome://extensions` → Developer Mode → Load unpacked). Never drag an unsigned `.crx` file directly into Chrome or load from a temporary Downloads folder that may be cleaned up, as Chrome will disable or remove the extension on restart.

### Chrome / Edge / Arc
1. Download `sink-tool-chrome.zip` (or `sink-tool.zip`) from [Releases](https://github.com/zhuzhuyule/sink-extension/releases/).
2. Extract it to a permanent directory (e.g. `~/Extensions/sink-tool`).
3. Open `chrome://extensions/`, enable **Developer mode**, click **Load unpacked**, and select the extracted folder.

### Firefox (115+)
1. Download `sink-tool-firefox.zip` from [Releases](https://github.com/zhuzhuyule/sink-extension/releases/).
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select `manifest.json` inside the extracted folder (or pack/sign via AMO for permanent installation).

## Multi-Instance & Cloudflare Access Setup

1. Open the extension popup (or Dashboard → **Instances**).
2. Enter your **Instance URL** (e.g. `https://s.example.com`) and **Site Token** (`SINK_SITE_TOKEN`).
3. If your instance sits behind Cloudflare Zero Trust Access, expand **Cloudflare Access (optional)** and provide a Service Token (`CF-Access-Client-Id` & `CF-Access-Client-Secret`).
4. Click **Verify & Connect** and approve the browser's host permission prompt for that origin only.

Older Sink instances without `/api/verify`, `/api/config`, `/api/stats/heatmap`, or `/api/logs/events` are supported automatically in compatibility mode.

## Keyboard Shortcuts & Context Menus

- **`Alt + Shift + S`** — Quick shorten and copy the active tab URL (customizable at `chrome://extensions/shortcuts`).
- **`Ctrl / Cmd + D`** (in Popup / Side Panel) — Open QR Code Studio.
- **`Ctrl / Cmd + Enter`** (in Composer) — Submit short link form.
- **Right-click menus** — Shorten & copy page, shorten & copy link, customize short link (links/media), and open Side Panel.

## Development

```bash
pnpm install
pnpm typecheck      # TypeScript validation
pnpm test           # Jest unit & component tests
pnpm build:chrome   # Outputs Chrome MV3 bundle to ./sink-tool
pnpm build:firefox  # Outputs Firefox MV3 bundle to ./sink-tool-firefox
pnpm build:all      # Builds both targets
```

## License

Distributed under the [MIT License](LICENSE).
