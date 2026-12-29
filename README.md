<div align="right">Language: 🇺🇸
<a title="Chinese" href="doc/cn/README.md">🇨🇳</a></div>

<h1 align="center">Sink Browser Extension (v2.1)</h1>

<p align="center">A fast, minimal-permission Chrome, Edge, Arc, and Firefox extension for your self-hosted <a href="https://github.com/ccbikai/Sink">Sink</a> link shortener.</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/sink-tool/ddjddgjhkkpcgffnlbigbinddjldpnkn"><strong>Install from Chrome Web Store</strong></a>
  ·
  <a href="https://github.com/zhuzhuyule/sink-extension/releases">GitHub Releases</a>
  ·
  <a href="https://support.ause.cc/?product=sink-extension">Support Hub</a>
</p>

## Preview

| Popup Shortener, Live Inline QR & 3-Mode Links | Centered Workspace (Table & Card Views) |
| :---: | :---: |
| ![Popup Shortener & Links](doc/popup.png) | ![Workspace Links Manager](doc/option.png) |

| Interactive Analytics & 7×24 Heatmap | Artistic QR Studio & Offline Decoder |
| :---: | :---: |
| ![Analytics Studio](doc/analytics.png) | ![Artistic QR Studio](doc/QRCode.png) |

<details>
  <summary>Centered Onboarding & 1-Click Web Dashboard Sync</summary>
  <br />
  <img src="doc/login.png" alt="Centered Onboarding & 1-Click Sync" />
</details>

## What's New in v2.1

- **Full Bilingual UI (`English` / `简体中文`)** — Auto-detects browser language, supports instant switching in the header, and localizes manifest metadata and context menus (resolves [#3](https://github.com/zhuzhuyule/sink-extension/issues/3)).
- **Chrome & Firefox MV3 Support** — Dual-target build pipeline producing `sink-tool/` (Chrome/Edge/Arc) and `sink-tool-firefox/` (Firefox 115+), with Chrome Side Panel & Firefox Sidebar support (resolves [#2](https://github.com/zhuzhuyule/sink-extension/issues/2)).
- **Store-Ready Minimal Permissions** — Zero broad `host_permissions` and zero `tabs` browsing-history warning. Uses `activeTab` + per-origin `optional_host_permissions` strictly for the Sink origins you explicitly connect, with 1-click Web Dashboard login sync (`SinkSiteToken`) and zero server-side CORS changes needed (addresses [#4](https://github.com/zhuzhuyule/sink-extension/issues/4)).
- **Full Upstream Sink Capability Parity** — Multi-instance switcher, Cloudflare Access (`CF-Access-Client-Id` / `CF-Access-Client-Secret`), multi-domain selector, Auto / Random / AI slug generation (empty slug handled natively without requiring Workers AI, resolves [#1](https://github.com/zhuzhuyule/sink-extension/issues/1)), tags with autocomplete, notes, expiration presets & custom datetime, password protection, UTM campaign builder with saved presets, OpenGraph preview & AI suggestion, cloaking, reverse proxy, query forwarding, unsafe warning page, iOS/Android app redirects, and geo-routing rules.
- **Interactive Analytics Studio** — Inline visit/visitor/referrer KPIs, SVG gradient trend charts, 7×24 activity heatmap, clickable Top Links drill-down inspector with target URL details, and recent access logs.
- **Browser-Exclusive Superpowers**:
  - **URL Tracking Parameter Cleaner** — 1-click removal (or optional auto-clean) for `utm_*`, `fbclid`, `gclid`, `msclkid`, `spm`, `igshid`, and more.
  - **Artistic QR Studio & Offline QR Decoder** — Live inline QR preview alongside the shortener composer, customizable dot/eye styles, gradients, center logo, offline QR image decoder (paste/drop/right-click image), copy PNG, download PNG & SVG, and printable batch QR sheets.
  - **3-Mode Popup Link Manager & Pinning** — Switch between Table, Compact Tag Chips, and Cards with persisted sort/view state, right-click direct copy, and cross-view pinned slugs.
  - **Rich Copy Formats & Right-Click Quick Shorten** — Plain URL, Markdown `[Title](shortUrl)`, HTML `<a>`, and direct right-click shortening on pages, links, or selected URLs with instant clipboard copy.

## Seamless Upgrade from v0.0.5

Existing v0.0.5 settings (`setting_key`) and cached links (`localStorage.cachedLinks`) are migrated automatically into the v2 multi-instance storage format on first load.

## Installation

> **Important (Avoiding accidental deletion in Chrome):** Always extract the zip archive into a **permanent folder** before loading it as an unpacked extension (`chrome://extensions` → Developer Mode → Load unpacked). Never drag an unsigned `.crx` file directly into Chrome or load from a temporary Downloads folder that may be cleaned up, as Chrome will disable or remove the extension on restart.

### Chrome / Edge / Arc
1. **Recommended:** Install directly from the [Chrome Web Store](https://chromewebstore.google.com/detail/sink-tool/ddjddgjhkkpcgffnlbigbinddjldpnkn).
2. **Manual unpacked install:** Download `sink-tool-chrome.zip` from [Releases](https://github.com/zhuzhuyule/sink-extension/releases/), extract it to a permanent directory (e.g. `~/Extensions/sink-tool`), open `chrome://extensions/`, enable **Developer mode**, and click **Load unpacked**.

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
pnpm pack:release   # Builds & packages store-ready Chrome/Firefox/Source zips into ./releases
```

## License

Distributed under the [MIT License](LICENSE).
