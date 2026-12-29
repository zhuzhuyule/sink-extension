# 2.1.2 (2026-12-29)

### 🛡️ Upstream Sink v0.4+ Compatibility & UX Enhancements

- **Masked Password Safety (`__SINK_MASKED__`)**: Detects masked password values returned by modern Sink servers when editing links so untouched passwords are never overwritten with mask placeholders, with an explicit Remove/Keep toggle that sends empty string `""` only when clearing protection.
- **Contiguous Trend Zero-Filling**: Automatically fills missing calendar day / hour buckets with `0` in `/api/stats/views` so traffic charts accurately reflect quiet periods.
- **Composer & Background Polish**: Added one-click "Use page title" button for link notes, client-side validation for Sink reserved slugs & instance `maxUrlLength`, default domain and `disableOg`/`redirectWithQuery` inheritance on background quick-shorten, and automatic origin permission revocation when deleting unused instances.
- **Shortcuts & Firefox AMO Readiness**: Added `Alt+Shift+L` keyboard shortcut to open the Side Panel and declared Firefox `data_collection_permissions: { required: ['none'] }`.

# 2.1.1 (2026-12-29)

### 🐛 Bug Fixes

- **Sponsor Modal Visibility**: Fixed `SponsorModal` backdrop attribute (`data-visible`) and card class so the in-app support dialog renders reliably in real browsers with drag-safe backdrop dismissal.
- **Tailwind Component Layer Cascade**: Wrapped `.sink-input`, `.sink-btn-*`, and `.sink-card` inside `@layer components` so utility overrides (`pl-8`, `w-auto`, `p-1`) work consistently—eliminating search icon overlap, forced filter `<select>` wrapping, and right-edge table action clipping.

### 🎨 UI Polish & Assets

- **Controls & Micro-Interactions**: Widened Short Slug domain selector (`max-w-[146px]`), refined sidebar support copy, upgraded Preferences checkboxes to accessible `role="switch"` pills, unified modal/toast/accordion transitions, added `:focus-visible` rings, and fixed left-edge chart tooltip collision.
- **Refreshed Documentation & Store Graphics**: Regenerated all repository (`doc/*.png`) and Chrome Web Store `@2x` Retina 24-bit RGB assets.

# 2.1.0 (2026-12-27)

### ✨ Features

- **Minimal-Permission Store-Ready MV3**: Migrated to `activeTab` + per-origin `optional_host_permissions` (zero broad `<all_urls>` or `tabs` install warnings), with 1-click Web Dashboard login sync (`SinkSiteToken`) and smart credential paste.
- **Artistic QR Studio & Inline Composer QR**: Side-by-side live QR preview in the Popup composer, streamlined QR quick modal, offline QR decoder (clipboard paste / drag & drop / right-click image), custom dot/eye styles, gradients, and PNG/SVG export.
- **3-Mode Popup Links & Interactive Analytics Drill-Down**: Table / Tag Chips / Card views with persisted sort & view mode, pinned links, right-click direct copy, SVG gradient trend charts, and clickable Top Links drill-down inspector.
- **Zero-Flicker UX & Embedded Support Modal**: Frame-0 synchronous state hydration, zero-scrollbar-jitter layout, smooth animated collapses/modals, and native MV3 in-app Sponsor dialog with `support.ause.cc/?product=sink-extension` attribution.

# 0.0.5 (2025-03-06)

### ✨ Features

- feat: enhance version management with interactive release workflow ([fe7540f](https://github.com/zhuzhuyule/sink-extension/commit/fe7540f)) - Pengfei
- feat: add context menu for generating short URLs from links ([0a13dba](https://github.com/zhuzhuyule/sink-extension/commit/0a13dba)) - Pengfei

# 0.0.4 (2025-03-06)

- feat: add keyboard shortcut to open QR code modal ([e59c3dd](https://github.com/zhuzhuyule/sink-extension/commit/e59c3dd)) - Pengfei
- feat: add AI-generated slug confirmation dialog ([7f8ee5a](https://github.com/zhuzhuyule/sink-extension/commit/7f8ee5a)) - Pengfei
- feat: enhance link management with loading states and local caching ([b95e921](https://github.com/zhuzhuyule/sink-extension/commit/b95e921)) - Pengfei
- feat: update popup image for better clarity ([16dff21](https://github.com/zhuzhuyule/sink-extension/commit/16dff21)) - zhuzhuxia
- feat: navigate to the shortlink whit double click ([f89e5b8](https://github.com/zhuzhuyule/sink-extension/commit/f89e5b8)) - zhuzhuxia
- feat: add sort function for the popup page ([efff745](https://github.com/zhuzhuyule/sink-extension/commit/efff745)) - zhuzhuxia
- feat: display slug in the popup page ([d6ba4c2](https://github.com/zhuzhuyule/sink-extension/commit/d6ba4c2)) - zhuzhuxia
- feat: update the doc ([5cde50e](https://github.com/zhuzhuyule/sink-extension/commit/5cde50e)) - zhuzhuxia
- feat: update image source ([bfce6e6](https://github.com/zhuzhuyule/sink-extension/commit/bfce6e6)) - zhuzhuxia
- feat: update the operation document ([261a641](https://github.com/zhuzhuyule/sink-extension/commit/261a641)) - zhuzhuxia
- feat: add header and footer for the option page ([d06c3ae](https://github.com/zhuzhuyule/sink-extension/commit/d06c3ae)) - zhuzhuxia
- feat: update the extension file ([d07eb4a](https://github.com/zhuzhuyule/sink-extension/commit/d07eb4a)) - zhuzhuxia
- feat: optimizing the modal display ([91907e0](https://github.com/zhuzhuyule/sink-extension/commit/91907e0)) - zhuzhuxia
- feat: reopen the login form ([7b55477](https://github.com/zhuzhuyule/sink-extension/commit/7b55477)) - zhuzhuxia
- feat: add link list ([91609c9](https://github.com/zhuzhuyule/sink-extension/commit/91609c9)) - zhuzhuxia
- feat: auto hidden the login form ([b8604ba](https://github.com/zhuzhuyule/sink-extension/commit/b8604ba)) - zhuzhuxia
- feat: add computer icon ([29ae7bc](https://github.com/zhuzhuyule/sink-extension/commit/29ae7bc)) - zhuzhuxia
- feat: update the package info ([a84c9c9](https://github.com/zhuzhuyule/sink-extension/commit/a84c9c9)) - zhuzhuxia
- feat: change submit button status ([131e5a0](https://github.com/zhuzhuyule/sink-extension/commit/131e5a0)) - zhuzhuxia
- feat: add slug and url validation with existed links ([82899a9](https://github.com/zhuzhuyule/sink-extension/commit/82899a9)) - zhuzhuxia
- feat: add throttle method ([db28c4b](https://github.com/zhuzhuyule/sink-extension/commit/db28c4b)) - zhuzhuxia
- feat: replace some Svg to svg Component ([c9653a9](https://github.com/zhuzhuyule/sink-extension/commit/c9653a9)) - zhuzhuxia
- feat: import svg with component ([283d29a](https://github.com/zhuzhuyule/sink-extension/commit/283d29a)) - zhuzhuxia
- feat: add debounce for the generate slug ([5db0466](https://github.com/zhuzhuyule/sink-extension/commit/5db0466)) - zhuzhuxia
- feat: add quick slug and form error info ([9296979](https://github.com/zhuzhuyule/sink-extension/commit/9296979)) - zhuzhuxia
- feat: hide some icon ([72f3193](https://github.com/zhuzhuyule/sink-extension/commit/72f3193)) - zhuzhuxia
- feat: add footer component ([be1ff5c](https://github.com/zhuzhuyule/sink-extension/commit/be1ff5c)) - zhuzhuxia
- feat: add gift icon ([512cfa3](https://github.com/zhuzhuyule/sink-extension/commit/512cfa3)) - zhuzhuxia
- feat: update the short key placeholder ([9ab230d](https://github.com/zhuzhuyule/sink-extension/commit/9ab230d)) - zhuzhuxia
- feat: add QR code modal ([23a5080](https://github.com/zhuzhuyule/sink-extension/commit/23a5080)) - zhuzhuxia
- feat: add qrcode package ([3252ecb](https://github.com/zhuzhuyule/sink-extension/commit/3252ecb)) - zhuzhuxia
- feat: add alt info for the svg ([e475bee](https://github.com/zhuzhuyule/sink-extension/commit/e475bee)) - zhuzhuxia
- feat: add footer info ([05b964d](https://github.com/zhuzhuyule/sink-extension/commit/05b964d)) - zhuzhuxia
- feat: update popup ui ([b4e0d65](https://github.com/zhuzhuyule/sink-extension/commit/b4e0d65)) - zhuzhuxia
- feat: add popup page header ([f45d9b8](https://github.com/zhuzhuyule/sink-extension/commit/f45d9b8)) - zhuzhuxia
- feat: update style ([405445c](https://github.com/zhuzhuyule/sink-extension/commit/405445c)) - zhuzhuxia
- feat: change the link UI ([81c9ddc](https://github.com/zhuzhuyule/sink-extension/commit/81c9ddc)) - zhuzhuxia
- feat: update open link icon ([ef6b7c6](https://github.com/zhuzhuyule/sink-extension/commit/ef6b7c6)) - zhuzhuxia
- feat: show the link list ([8e58716](https://github.com/zhuzhuyule/sink-extension/commit/8e58716)) - zhuzhuxia
- feat: auto loaded ([b3368d8](https://github.com/zhuzhuyule/sink-extension/commit/b3368d8)) - zhuzhuxia
- feat: integrate the link list api ([a11e9e0](https://github.com/zhuzhuyule/sink-extension/commit/a11e9e0)) - zhuzhuxia
- feat: add url validate for the Instance URL ([f5cfe8b](https://github.com/zhuzhuyule/sink-extension/commit/f5cfe8b)) - zhuzhuxia
- feat: cache the input password ([6652fa5](https://github.com/zhuzhuyule/sink-extension/commit/6652fa5)) - zhuzhuxia
- feat: add base style for option page ([6370146](https://github.com/zhuzhuyule/sink-extension/commit/6370146)) - zhuzhuxia

### 🐛 Bug Fixes

- fix: improve URL handling and state management in NewShortURL component ([4435efb](https://github.com/zhuzhuyule/sink-extension/commit/4435efb)) - Pengfei
- fix: fix the source path error issue ([d9eec40](https://github.com/zhuzhuyule/sink-extension/commit/d9eec40)) - zhuzhuxia
- fix: add pnpm dependence for action ([e7a74ef](https://github.com/zhuzhuyule/sink-extension/commit/e7a74ef)) - zhuzhuxia
- fix: fix spelling mistake ([3f09428](https://github.com/zhuzhuyule/sink-extension/commit/3f09428)) - zhuzhuxia
- fix: fix the throttle is invalid ([bc76532](https://github.com/zhuzhuyule/sink-extension/commit/bc76532)) - zhuzhuxia
- fix: fix the QR code display size ([5d4852b](https://github.com/zhuzhuyule/sink-extension/commit/5d4852b)) - zhuzhuxia
- fix: fix the option page UI ([395412d](https://github.com/zhuzhuyule/sink-extension/commit/395412d)) - zhuzhuxia

### 💎 Code Style

- style: set a very shallow mask for the modal ([47b1dfb](https://github.com/zhuzhuyule/sink-extension/commit/47b1dfb)) - zhuzhuxia
- style: add hover transition for the link card ([d4b9134](https://github.com/zhuzhuyule/sink-extension/commit/d4b9134)) - zhuzhuxia
- style: update the links max width ([32570ab](https://github.com/zhuzhuyule/sink-extension/commit/32570ab)) - zhuzhuxia
- style: update the list scroll position ([d6937ae](https://github.com/zhuzhuyule/sink-extension/commit/d6937ae)) - zhuzhuxia
- style: modify the qr code padding ([6f6001d](https://github.com/zhuzhuyule/sink-extension/commit/6f6001d)) - zhuzhuxia
- style: update the input url text color ([0f6ff7d](https://github.com/zhuzhuyule/sink-extension/commit/0f6ff7d)) - zhuzhuxia
- style: update the input line color ([1d05392](https://github.com/zhuzhuyule/sink-extension/commit/1d05392)) - zhuzhuxia
- style: update the popup page padding ([930b819](https://github.com/zhuzhuyule/sink-extension/commit/930b819)) - zhuzhuxia
- style: remove add button outline ([e3f1f96](https://github.com/zhuzhuyule/sink-extension/commit/e3f1f96)) - zhuzhuxia
- style: update the short key ui ([b596579](https://github.com/zhuzhuyule/sink-extension/commit/b596579)) - zhuzhuxia

### ♻️ Refactoring

- refactor: replace class with className ([512fb08](https://github.com/zhuzhuyule/sink-extension/commit/512fb08)) - zhuzhuxia
- refactor: rename the get to request ([5b0fcc9](https://github.com/zhuzhuyule/sink-extension/commit/5b0fcc9)) - zhuzhuxia
- refactor: refactor onchange with oninput ([e4e92d1](https://github.com/zhuzhuyule/sink-extension/commit/e4e92d1)) - zhuzhuxia
- refactor: replace a tag with JumpLink ([2906766](https://github.com/zhuzhuyule/sink-extension/commit/2906766)) - zhuzhuxia
- refactor: remove useless code ([956d63e](https://github.com/zhuzhuyule/sink-extension/commit/956d63e)) - zhuzhuxia
- refactor: refactor the code ([e0e1954](https://github.com/zhuzhuyule/sink-extension/commit/e0e1954)) - zhuzhuxia
- refactor: extract variable to constant ([5c32fd9](https://github.com/zhuzhuyule/sink-extension/commit/5c32fd9)) - zhuzhuxia

### 📦 Chores

- chore: improve release workflow with automated changelog and release notes generation ([c4e5f35](https://github.com/zhuzhuyule/sink-extension/commit/c4e5f35)) - Pengfei
- chore: release 0.0.4 ([fe80613](https://github.com/zhuzhuyule/sink-extension/commit/fe80613)) - Pengfei
- chore: add version management scripts and changelog generation ([6456964](https://github.com/zhuzhuyule/sink-extension/commit/6456964)) - Pengfei
- chore: trigger release by the tag with v* ([01e776e](https://github.com/zhuzhuyule/sink-extension/commit/01e776e)) - zhuzhuxia
- chore: try to release ([6a6fb8b](https://github.com/zhuzhuyule/sink-extension/commit/6a6fb8b)) - zhuzhuxia
- chore: fix the release tag error issue ([1215416](https://github.com/zhuzhuyule/sink-extension/commit/1215416)) - zhuzhuxia
- chore: modify the extension version ([901e1e1](https://github.com/zhuzhuyule/sink-extension/commit/901e1e1)) - zhuzhuxia
- chore: optimize the workflow ([1f17c61](https://github.com/zhuzhuyule/sink-extension/commit/1f17c61)) - zhuzhuxia
- chore: rename dist to sink-tool ([9e8e282](https://github.com/zhuzhuyule/sink-extension/commit/9e8e282)) - zhuzhuxia
- chore: add build and release action ([d18fbcd](https://github.com/zhuzhuyule/sink-extension/commit/d18fbcd)) - zhuzhuxia
- chore: add jotai package ([efae881](https://github.com/zhuzhuyule/sink-extension/commit/efae881)) - zhuzhuxia
- chore: prepare to publish the extension ([fd3ab3d](https://github.com/zhuzhuyule/sink-extension/commit/fd3ab3d)) - zhuzhuxia
- chore: remove useless module ([5298af9](https://github.com/zhuzhuyule/sink-extension/commit/5298af9)) - zhuzhuxia
- chore: init commit ([eaf5bab](https://github.com/zhuzhuyule/sink-extension/commit/eaf5bab)) - zhuzhuxia

### Other

- doc: add english readme ([6d3d5c3](https://github.com/zhuzhuyule/sink-extension/commit/6d3d5c3)) - zhuzhuxia
- doc: update the readme ([71aef2f](https://github.com/zhuzhuyule/sink-extension/commit/71aef2f)) - zhuzhuxia
- doc: add screenshot ([bddfd3b](https://github.com/zhuzhuyule/sink-extension/commit/bddfd3b)) - zhuzhuxia
- add popup page UI ([239dbd0](https://github.com/zhuzhuyule/sink-extension/commit/239dbd0)) - zhuzhuxia

# 0.0.4 (2025-03-06)

### ✨ Features

- feat: add context menu for generating short URLs from links ([0a13dba](https://github.com/zhuzhuyule/sink-extension/commit/0a13dba)) - Pengfei
- feat: add keyboard shortcut to open QR code modal ([e59c3dd](https://github.com/zhuzhuyule/sink-extension/commit/e59c3dd)) - Pengfei
- feat: add AI-generated slug confirmation dialog ([7f8ee5a](https://github.com/zhuzhuyule/sink-extension/commit/7f8ee5a)) - Pengfei
- feat: enhance link management with loading states and local caching ([b95e921](https://github.com/zhuzhuyule/sink-extension/commit/b95e921)) - Pengfei
- feat: update popup image for better clarity ([16dff21](https://github.com/zhuzhuyule/sink-extension/commit/16dff21)) - zhuzhuxia
- feat: navigate to the shortlink whit double click ([f89e5b8](https://github.com/zhuzhuyule/sink-extension/commit/f89e5b8)) - zhuzhuxia
- feat: add sort function for the popup page ([efff745](https://github.com/zhuzhuyule/sink-extension/commit/efff745)) - zhuzhuxia
- feat: display slug in the popup page ([d6ba4c2](https://github.com/zhuzhuyule/sink-extension/commit/d6ba4c2)) - zhuzhuxia
- feat: update the doc ([5cde50e](https://github.com/zhuzhuyule/sink-extension/commit/5cde50e)) - zhuzhuxia
- feat: update image source ([bfce6e6](https://github.com/zhuzhuyule/sink-extension/commit/bfce6e6)) - zhuzhuxia
- feat: update the operation document ([261a641](https://github.com/zhuzhuyule/sink-extension/commit/261a641)) - zhuzhuxia
- feat: add header and footer for the option page ([d06c3ae](https://github.com/zhuzhuyule/sink-extension/commit/d06c3ae)) - zhuzhuxia
- feat: update the extension file ([d07eb4a](https://github.com/zhuzhuyule/sink-extension/commit/d07eb4a)) - zhuzhuxia
- feat: optimizing the modal display ([91907e0](https://github.com/zhuzhuyule/sink-extension/commit/91907e0)) - zhuzhuxia
- feat: reopen the login form ([7b55477](https://github.com/zhuzhuyule/sink-extension/commit/7b55477)) - zhuzhuxia
- feat: add link list ([91609c9](https://github.com/zhuzhuyule/sink-extension/commit/91609c9)) - zhuzhuxia
- feat: auto hidden the login form ([b8604ba](https://github.com/zhuzhuyule/sink-extension/commit/b8604ba)) - zhuzhuxia
- feat: add computer icon ([29ae7bc](https://github.com/zhuzhuyule/sink-extension/commit/29ae7bc)) - zhuzhuxia
- feat: update the package info ([a84c9c9](https://github.com/zhuzhuyule/sink-extension/commit/a84c9c9)) - zhuzhuxia
- feat: change submit button status ([131e5a0](https://github.com/zhuzhuyule/sink-extension/commit/131e5a0)) - zhuzhuxia
- feat: add slug and url validation with existed links ([82899a9](https://github.com/zhuzhuyule/sink-extension/commit/82899a9)) - zhuzhuxia
- feat: add throttle method ([db28c4b](https://github.com/zhuzhuyule/sink-extension/commit/db28c4b)) - zhuzhuxia
- feat: replace some Svg to svg Component ([c9653a9](https://github.com/zhuzhuyule/sink-extension/commit/c9653a9)) - zhuzhuxia
- feat: import svg with component ([283d29a](https://github.com/zhuzhuyule/sink-extension/commit/283d29a)) - zhuzhuxia
- feat: add debounce for the generate slug ([5db0466](https://github.com/zhuzhuyule/sink-extension/commit/5db0466)) - zhuzhuxia
- feat: add quick slug and form error info ([9296979](https://github.com/zhuzhuyule/sink-extension/commit/9296979)) - zhuzhuxia
- feat: hide some icon ([72f3193](https://github.com/zhuzhuyule/sink-extension/commit/72f3193)) - zhuzhuxia
- feat: add footer component ([be1ff5c](https://github.com/zhuzhuyule/sink-extension/commit/be1ff5c)) - zhuzhuxia
- feat: add gift icon ([512cfa3](https://github.com/zhuzhuyule/sink-extension/commit/512cfa3)) - zhuzhuxia
- feat: update the short key placeholder ([9ab230d](https://github.com/zhuzhuyule/sink-extension/commit/9ab230d)) - zhuzhuxia
- feat: add QR code modal ([23a5080](https://github.com/zhuzhuyule/sink-extension/commit/23a5080)) - zhuzhuxia
- feat: add qrcode package ([3252ecb](https://github.com/zhuzhuyule/sink-extension/commit/3252ecb)) - zhuzhuxia
- feat: add alt info for the svg ([e475bee](https://github.com/zhuzhuyule/sink-extension/commit/e475bee)) - zhuzhuxia
- feat: add footer info ([05b964d](https://github.com/zhuzhuyule/sink-extension/commit/05b964d)) - zhuzhuxia
- feat: update popup ui ([b4e0d65](https://github.com/zhuzhuyule/sink-extension/commit/b4e0d65)) - zhuzhuxia
- feat: add popup page header ([f45d9b8](https://github.com/zhuzhuyule/sink-extension/commit/f45d9b8)) - zhuzhuxia
- feat: update style ([405445c](https://github.com/zhuzhuyule/sink-extension/commit/405445c)) - zhuzhuxia
- feat: change the link UI ([81c9ddc](https://github.com/zhuzhuyule/sink-extension/commit/81c9ddc)) - zhuzhuxia
- feat: update open link icon ([ef6b7c6](https://github.com/zhuzhuyule/sink-extension/commit/ef6b7c6)) - zhuzhuxia
- feat: show the link list ([8e58716](https://github.com/zhuzhuyule/sink-extension/commit/8e58716)) - zhuzhuxia
- feat: auto loaded ([b3368d8](https://github.com/zhuzhuyule/sink-extension/commit/b3368d8)) - zhuzhuxia
- feat: integrate the link list api ([a11e9e0](https://github.com/zhuzhuyule/sink-extension/commit/a11e9e0)) - zhuzhuxia
- feat: add url validate for the Instance URL ([f5cfe8b](https://github.com/zhuzhuyule/sink-extension/commit/f5cfe8b)) - zhuzhuxia
- feat: cache the input password ([6652fa5](https://github.com/zhuzhuyule/sink-extension/commit/6652fa5)) - zhuzhuxia
- feat: add base style for option page ([6370146](https://github.com/zhuzhuyule/sink-extension/commit/6370146)) - zhuzhuxia

### 🐛 Bug Fixes

- fix: improve URL handling and state management in NewShortURL component ([4435efb](https://github.com/zhuzhuyule/sink-extension/commit/4435efb)) - Pengfei
- fix: fix the source path error issue ([d9eec40](https://github.com/zhuzhuyule/sink-extension/commit/d9eec40)) - zhuzhuxia
- fix: add pnpm dependence for action ([e7a74ef](https://github.com/zhuzhuyule/sink-extension/commit/e7a74ef)) - zhuzhuxia
- fix: fix spelling mistake ([3f09428](https://github.com/zhuzhuyule/sink-extension/commit/3f09428)) - zhuzhuxia
- fix: fix the throttle is invalid ([bc76532](https://github.com/zhuzhuyule/sink-extension/commit/bc76532)) - zhuzhuxia
- fix: fix the QR code display size ([5d4852b](https://github.com/zhuzhuyule/sink-extension/commit/5d4852b)) - zhuzhuxia
- fix: fix the option page UI ([395412d](https://github.com/zhuzhuyule/sink-extension/commit/395412d)) - zhuzhuxia

### 💎 Code Style

- style: set a very shallow mask for the modal ([47b1dfb](https://github.com/zhuzhuyule/sink-extension/commit/47b1dfb)) - zhuzhuxia
- style: add hover transition for the link card ([d4b9134](https://github.com/zhuzhuyule/sink-extension/commit/d4b9134)) - zhuzhuxia
- style: update the links max width ([32570ab](https://github.com/zhuzhuyule/sink-extension/commit/32570ab)) - zhuzhuxia
- style: update the list scroll position ([d6937ae](https://github.com/zhuzhuyule/sink-extension/commit/d6937ae)) - zhuzhuxia
- style: modify the qr code padding ([6f6001d](https://github.com/zhuzhuyule/sink-extension/commit/6f6001d)) - zhuzhuxia
- style: update the input url text color ([0f6ff7d](https://github.com/zhuzhuyule/sink-extension/commit/0f6ff7d)) - zhuzhuxia
- style: update the input line color ([1d05392](https://github.com/zhuzhuyule/sink-extension/commit/1d05392)) - zhuzhuxia
- style: update the popup page padding ([930b819](https://github.com/zhuzhuyule/sink-extension/commit/930b819)) - zhuzhuxia
- style: remove add button outline ([e3f1f96](https://github.com/zhuzhuyule/sink-extension/commit/e3f1f96)) - zhuzhuxia
- style: update the short key ui ([b596579](https://github.com/zhuzhuyule/sink-extension/commit/b596579)) - zhuzhuxia

### ♻️ Refactoring

- refactor: replace class with className ([512fb08](https://github.com/zhuzhuyule/sink-extension/commit/512fb08)) - zhuzhuxia
- refactor: rename the get to request ([5b0fcc9](https://github.com/zhuzhuyule/sink-extension/commit/5b0fcc9)) - zhuzhuxia
- refactor: refactor onchange with oninput ([e4e92d1](https://github.com/zhuzhuyule/sink-extension/commit/e4e92d1)) - zhuzhuxia
- refactor: replace a tag with JumpLink ([2906766](https://github.com/zhuzhuyule/sink-extension/commit/2906766)) - zhuzhuxia
- refactor: remove useless code ([956d63e](https://github.com/zhuzhuyule/sink-extension/commit/956d63e)) - zhuzhuxia
- refactor: refactor the code ([e0e1954](https://github.com/zhuzhuyule/sink-extension/commit/e0e1954)) - zhuzhuxia
- refactor: extract variable to constant ([5c32fd9](https://github.com/zhuzhuyule/sink-extension/commit/5c32fd9)) - zhuzhuxia

### 📦 Chores

- chore: add version management scripts and changelog generation ([6456964](https://github.com/zhuzhuyule/sink-extension/commit/6456964)) - Pengfei
- chore: trigger release by the tag with v* ([01e776e](https://github.com/zhuzhuyule/sink-extension/commit/01e776e)) - zhuzhuxia
- chore: try to release ([6a6fb8b](https://github.com/zhuzhuyule/sink-extension/commit/6a6fb8b)) - zhuzhuxia
- chore: fix the release tag error issue ([1215416](https://github.com/zhuzhuyule/sink-extension/commit/1215416)) - zhuzhuxia
- chore: modify the extension version ([901e1e1](https://github.com/zhuzhuyule/sink-extension/commit/901e1e1)) - zhuzhuxia
- chore: optimize the workflow ([1f17c61](https://github.com/zhuzhuyule/sink-extension/commit/1f17c61)) - zhuzhuxia
- chore: rename dist to sink-tool ([9e8e282](https://github.com/zhuzhuyule/sink-extension/commit/9e8e282)) - zhuzhuxia
- chore: add build and release action ([d18fbcd](https://github.com/zhuzhuyule/sink-extension/commit/d18fbcd)) - zhuzhuxia
- chore: add jotai package ([efae881](https://github.com/zhuzhuyule/sink-extension/commit/efae881)) - zhuzhuxia
- chore: prepare to publish the extension ([fd3ab3d](https://github.com/zhuzhuyule/sink-extension/commit/fd3ab3d)) - zhuzhuxia
- chore: remove useless module ([5298af9](https://github.com/zhuzhuyule/sink-extension/commit/5298af9)) - zhuzhuxia
- chore: init commit ([eaf5bab](https://github.com/zhuzhuyule/sink-extension/commit/eaf5bab)) - zhuzhuxia

### Other

- doc: add english readme ([6d3d5c3](https://github.com/zhuzhuyule/sink-extension/commit/6d3d5c3)) - zhuzhuxia
- doc: update the readme ([71aef2f](https://github.com/zhuzhuyule/sink-extension/commit/71aef2f)) - zhuzhuxia
- doc: add screenshot ([bddfd3b](https://github.com/zhuzhuyule/sink-extension/commit/bddfd3b)) - zhuzhuxia
- add popup page UI ([239dbd0](https://github.com/zhuzhuyule/sink-extension/commit/239dbd0)) - zhuzhuxia
