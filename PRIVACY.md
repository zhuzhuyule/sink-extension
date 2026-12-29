# Privacy Policy / 隐私政策

_Last updated: 2026-12-27_

## English

### 1. Summary

**Sink Tool (`sink-extension`)** is an open-source, MIT-licensed browser extension for your own self-hosted [Sink](https://github.com/ccbikai/Sink) URL shortener. We do **not** run telemetry, behavioral analytics, ad networks, or user tracking of any kind.

### 2. Data Stored Locally

The extension stores the following data **locally inside your browser** (`chrome.storage.local` and extension-origin `localStorage` UI snapshot) so your workspace opens instantly without losing settings:

- Self-hosted Sink instance URLs, display labels, custom domains, Site Tokens, and optional Cloudflare Access service tokens you explicitly enter or import from your own Sink dashboard tab.
- Cached short-link lists, pinned slugs, and UI preferences (language, theme, copy format, UTM presets, and view layout).

None of these credentials or cached links are ever sent to the extension developer or any third-party analytics service.

### 3. Network Communications

The extension only initiates network requests in two user-controlled cases:

1. **Your Self-Hosted Sink Instance**: When you connect, shorten, edit, delete, or view analytics for links, the extension requests per-origin host permission (`optional_host_permissions`) for the specific Sink domain you configure and communicates strictly with that server.
2. **Voluntary Sponsor Dialog (`https://support.ause.cc`)**: Only if you explicitly click the voluntary Support/Sponsor button inside the extension, it fetches public payment channel configuration and QR code images from `https://support.ause.cc`. If you voluntarily type your email address and optional note and click **Register Email**, that submission is sent to `https://support.ause.cc/api/supporters/note` solely for supporter acknowledgment and optional release notifications. No browsing history, URLs, or Sink credentials are ever included.

### 4. Browser Permissions Used

- `storage`: Persists your instance settings, preferences, and local link cache.
- `activeTab`: Reads the current tab URL/title and copies shortened URLs to clipboard only when you invoke the extension action, keyboard shortcut, or context menu.
- `scripting`: Copies shortened URLs inside the active tab on right-click quick shorten, and imports `SinkSiteToken` from your own authorized Sink `/dashboard` tab when you trigger 1-click web sync.
- `optional_host_permissions`: Grants API access strictly to the specific Sink origin(s) you choose to connect.
- `contextMenus`, `sidePanel`, `notifications`: Provides right-click quick shorten / QR decode menus, side panel workspace, and short-link ready notifications.

### 5. Contact & Source Code

All source code is publicly auditable at [github.com/zhuzhuyule/sink-extension](https://github.com/zhuzhuyule/sink-extension). Questions or privacy requests can be filed via [GitHub Issues](https://github.com/zhuzhuyule/sink-extension/issues).

---

## 简体中文

### 1. 概述

**Sink 短链工具（`sink-extension`）** 是基于 MIT 协议开源的浏览器扩展，用于管理你自部署的 Sink 短链服务。本扩展**不包含任何遥测统计、行为埋点、广告 SDK 或第三方数据共享**。

### 2. 本地存储的数据

所有配置与缓存仅保存在你本机浏览器内部（`chrome.storage.local` 及扩展源 `localStorage` 首帧快照）：

- 你主动填写或从自建 Sink 网页后台同步的实例地址、站点 Token 及可选 Cloudflare Access 令牌；
- 短链本地缓存、置顶标记与界面偏好（语言、主题、默认复制格式、UTM 预设与视图模式）。

以上数据绝不会上传至扩展开发者或任何第三方服务器。

### 3. 网络请求说明

扩展仅在以下两种你明确触发的场景下发起网络通信：

1. **你的自建 Sink 实例**：仅在你主动添加实例并通过浏览器按需授予该单域名权限（`optional_host_permissions`）后，与你配置的 Sink 服务端通信以完成短链管理与统计查询。
2. **自愿赞赏弹窗（`https://support.ause.cc`）**：仅当你主动点击界面中的「赞赏」入口时，读取公开收款通道与收款码图片；仅当你主动填写邮箱并点击「提交登记」时，才向 `https://support.ause.cc/api/supporters/note` 提交你输入的邮箱与备注，不会附带任何浏览历史或 Sink 凭证。

### 4. 开源与联系

完整源码公开于 [github.com/zhuzhuyule/sink-extension](https://github.com/zhuzhuyule/sink-extension)，如有隐私相关问题欢迎通过 [GitHub Issues](https://github.com/zhuzhuyule/sink-extension/issues) 联系。
