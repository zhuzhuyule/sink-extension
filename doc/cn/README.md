<div align="right">语言: <a title="English" href="../../README.md">🇺🇸</a>
🇨🇳</div>

<h1 align="center">Sink 浏览器扩展 (v2.0)</h1>

<p align="center">为自部署 <a href="https://github.com/ccbikai/Sink">Sink</a> 短链服务打造的轻量、最小权限 Chrome / Edge / Arc / Firefox 扩展。</p>

## v2.0 核心升级

- **完整中英双语体验（简体中文 / English）**：支持跟随浏览器语言、右上角一键切换、扩展商店信息 `_locales` 本地化及动态右键菜单多语言（解决 [#3](https://github.com/zhuzhuyule/sink-extension/issues/3)）。
- **Chrome 与 Firefox MV3 双端构建**：同时生成 `sink-tool/`（Chrome/Edge/Arc）与 `sink-tool-firefox/`（Firefox 115+），支持 Chrome Side Panel 与 Firefox Sidebar 侧边栏工作台（解决 [#2](https://github.com/zhuzhuyule/sink-extension/issues/2)）。
- **权限加固与 Manifest 修复**：移除无用的 `content_scripts`（`<all_urls>` 注入）、`newtab`、`devtools`、无效的 `web_accessible_resources` 以及未签名 `.crx` 文件；改为按实例域名动态申请 `optional_host_permissions`，无需在服务端配置 `SINK_API_CORS`（修复 [#4](https://github.com/zhuzhuyule/sink-extension/issues/4)）。
- **全面对齐上游 Sink 能力**：支持多实例切换、Cloudflare Access（`CF-Access-Client-Id` / `CF-Access-Client-Secret`）、多域名选择、留空自动生成 / 随机 / AI 后缀（解决 [#1](https://github.com/zhuzhuyule/sink-extension/issues/1)）、标签自动补全、备注、过期时间预设与自定义日期、访问密码、UTM 构建器与预设、OpenGraph 卡片与 AI 建议、Cloaking 伪装、反向代理、参数透传、风险提示页、iOS/Android 分流及国家/地区路由。
- **内置数据统计中心**：弹窗与侧边栏支持单条短链的访问量/访客/来源与 24h / 7d / 30d 趋势微图；完整后台提供 KPI 卡片、趋势图、7×24 时段热力图、多维度排行以及最近访问日志。
- **浏览器专属增强**：
  - **追踪参数净化**：一键移除（或开启自动净化）`utm_*`、`fbclid`、`gclid`、`msclkid`、`spm`、`igshid` 等追踪参数。
  - **批量缩短标签页**：勾选当前窗口已打开的网页标签，统一打标签、批量缩短并导出 Markdown 列表 / 纯链接 / CSV。
  - **二维码工作室**：多套配色预设、自定义前景色与背景色、中心嵌入 Sink 图标、一键复制 PNG、下载 PNG / SVG。
  - **多样复制与图标角标**：支持纯链接、Markdown `[标题](短链)`、HTML `<a>` 复制；当前网页已存在短链时扩展图标自动显示绿色 `✓` 角标。

## 从 v0.0.5 无缝升级

首次打开 v2.0 时，扩展会自动迁移旧版 `chrome.storage.local` 中的 `setting_key` 配置及 `localStorage.cachedLinks` 缓存到新版多实例存储结构中。

## 安装方式

> **重要提示（避免 Chrome 自动删除扩展）：** 请务必将压缩包解压到**固定目录**后再加载未打包扩展（`chrome://extensions` → 开发者模式 → 加载已解压的扩展程序）。切勿直接将未签名 `.crx` 拖入 Chrome，或从可能被清理的临时下载目录加载，否则重启浏览器时可能会被移除或停用。

### Chrome / Edge / Arc
1. 在 [Releases](https://github.com/zhuzhuyule/sink-extension/releases/) 下载 `sink-tool-chrome.zip`（或 `sink-tool.zip`）。
2. 解压至长期保留的目录（如 `~/Extensions/sink-tool`）。
3. 打开 `chrome://extensions/`，开启**开发者模式**，点击**加载已解压的扩展程序**并选择解压目录。

### Firefox (115+)
1. 在 [Releases](https://github.com/zhuzhuyule/sink-extension/releases/) 下载 `sink-tool-firefox.zip`。
2. 打开 `about:debugging#/runtime/this-firefox`。
3. 点击**临时载入附加组件…**，选择解压目录中的 `manifest.json`（长期使用可通过 AMO 签名打包）。

## 多实例与 Cloudflare Access 配置

1. 打开扩展弹窗（或后台 → **实例管理**）。
2. 输入**实例地址**（如 `https://s.example.com`）与**站点 Token**（`SINK_SITE_TOKEN`）。
3. 若部署在 Cloudflare Access 后方，展开 **Cloudflare Access（可选）** 填入 Service Token（`CF-Access-Client-Id` 与 `CF-Access-Client-Secret`）。
4. 点击**验证并连接**，并在浏览器弹窗中仅授予该站点的访问权限。

对于缺少 `/api/verify`、`/api/config`、`/api/stats/heatmap` 或 `/api/logs/events` 接口的旧版 Sink 服务，扩展会自动进入兼容模式正常运行。

## 快捷键与右键菜单

- **`Alt + Shift + S`**：快速缩短并复制当前标签页（可在 `chrome://extensions/shortcuts` 自定义）。
- **`Ctrl / Cmd + D`**（弹窗 / 侧边栏内）：打开二维码工作室。
- **`Ctrl / Cmd + Enter`**（表单内）：提交创建 / 保存。
- **右键菜单**：缩短并复制当前页面、缩短并复制链接、自定义生成短链、打开侧边栏。

## 本地开发与构建

```bash
pnpm install
pnpm typecheck      # TypeScript 类型检查
pnpm test           # Jest 单元与组件测试
pnpm build:chrome   # 构建 Chrome MV3 至 ./sink-tool
pnpm build:firefox  # 构建 Firefox MV3 至 ./sink-tool-firefox
pnpm build:all      # 同时构建双端
```

## 开源协议

基于 [MIT License](../../LICENSE) 协议开源。
