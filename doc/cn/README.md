<div align="right">语言: <a title="English" href="../../README.md">🇺🇸</a>
🇨🇳</div>

<h1 align="center">Sink 浏览器扩展 (v2.1)</h1>

<p align="center">为自部署 <a href="https://github.com/ccbikai/Sink">Sink</a> 短链服务打造的轻量、最小权限 Chrome / Edge / Arc / Firefox 扩展。</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/sink-tool/ddjddgjhkkpcgffnlbigbinddjldpnkn"><strong>前往 Chrome 应用商店一键安装</strong></a>
  ·
  <a href="https://github.com/zhuzhuyule/sink-extension/releases">GitHub Releases</a>
  ·
  <a href="https://support.ause.cc/?product=sink-extension">开源支持中心</a>
</p>

## 界面预览

| 弹窗快捷缩链、实时二维码与三视图短链 | 居中完整工作台（表格 / 卡片双视图） |
| :---: | :---: |
| ![弹窗快捷缩链与短链列表](../popup.png) | ![完整工作台短链管理](../option.png) |

| 多维访问统计与 7×24 活跃热力图 | 艺术二维码工作台与离线解码 |
| :---: | :---: |
| ![访问统计与热力图](../analytics.png) | ![艺术二维码工作台](../QRCode.png) |

<details>
  <summary>居中引导连接页与网页后台一键免密同步</summary>
  <br />
  <img src="../login.png" alt="居中引导连接页与网页后台一键同步" />
</details>

## v2.1 核心升级

- **完整中英双语体验（简体中文 / English）**：支持跟随浏览器语言、右上角一键切换、扩展商店信息 `_locales` 本地化及动态右键菜单多语言（解决 [#3](https://github.com/zhuzhuyule/sink-extension/issues/3)）。
- **Chrome 与 Firefox MV3 双端构建**：同时生成 `sink-tool/`（Chrome/Edge/Arc）与 `sink-tool-firefox/`（Firefox 115+），支持 Chrome Side Panel 与 Firefox Sidebar 侧边栏工作台（解决 [#2](https://github.com/zhuzhuyule/sink-extension/issues/2)）。
- **商店极速过审最小权限架构**：零全网强权限、零浏览历史警告；采用 `activeTab` + 按实例域名动态申请 `optional_host_permissions`，支持已登录网页后台一键同步 `SinkSiteToken`，无需在服务端配置 `SINK_API_CORS`（修复 [#4](https://github.com/zhuzhuyule/sink-extension/issues/4)）。
- **全面对齐上游 Sink 能力**：支持多实例切换、Cloudflare Access（`CF-Access-Client-Id` / `CF-Access-Client-Secret`）、多域名选择、留空自动生成 / 随机 / AI 后缀（解决 [#1](https://github.com/zhuzhuyule/sink-extension/issues/1)）、标签自动补全、备注、过期时间预设与自定义日期、访问密码、UTM 构建器与预设、OpenGraph 卡片实时预览与 AI 建议、Cloaking 伪装、反向代理、参数透传、风险提示页、iOS/Android 分流及国家/地区路由。
- **交互式数据统计中心**：弹窗与侧边栏支持单条短链的访问量/访客/来源与 24h / 7d / 30d 趋势图，点击热门短链可直接下钻查看流量分布与目标链接详情；完整工作台提供 KPI 卡片、渐变折线趋势图、7×24 时段热力图、多维度排行以及最近访问日志。
- **浏览器专属增强**：
  - **追踪参数净化**：一键移除（或开启自动净化）`utm_*`、`fbclid`、`gclid`、`msclkid`、`spm`、`igshid` 等追踪参数。
  - **实时内联二维码与艺术二维码工作台**：弹窗缩链页支持左侧并排实时预览二维码；独立二维码工坊支持码点/码眼样式、渐变配色、中心徽标、离线二维码识别（粘贴/拖放/右键图片）、复制 PNG、导出 PNG/SVG 及批量打印页。
  - **弹窗三视图短链管理与置顶**：支持表格 / 小标签 / 卡片三种视图记忆、右键直接复制与跨端置顶。
  - **右键快捷缩链与多样复制**：支持纯链接、Markdown `[标题](短链)`、HTML `<a>` 复制，以及右键页面/链接/选中文本一键缩链并写入剪贴板。

## 从 v0.0.5 无缝升级

首次打开 v2.1 时，扩展会自动迁移旧版 `chrome.storage.local` 中的 `setting_key` 配置及 `localStorage.cachedLinks` 缓存到新版多实例存储结构中。

## 安装方式

### Chrome / Edge / Arc
1. **推荐**：直接前往 [Chrome 应用商店](https://chromewebstore.google.com/detail/sink-tool/ddjddgjhkkpcgffnlbigbinddjldpnkn) 一键安装。
2. **手动加载未打包扩展**：在 [Releases](https://github.com/zhuzhuyule/sink-extension/releases/) 下载 `sink-tool-chrome.zip`，解压至长期保留的固定目录（切勿放在临时下载目录或直接拖入未签名 `.crx`），打开 `chrome://extensions/` 开启**开发者模式**，点击**加载已解压的扩展程序**选择解压目录。

### Firefox (115+)
1. 在 [Releases](https://github.com/zhuzhuyule/sink-extension/releases/) 下载 `sink-tool-firefox.zip`。
2. 打开 `about:debugging#/runtime/this-firefox`。
3. 点击**临时载入附加组件…**，选择解压目录中的 `manifest.json`（长期使用可通过 AMO 签名打包）。

## 多实例与 Cloudflare Access 配置

1. 打开扩展弹窗（或工作台 → 点击左上角实例卡片）。
2. 输入**实例地址**（可省略 `https://`，如 `s.example.com`）与**站点 Token**（`SINK_SITE_TOKEN`），或直接点击**一键同步 / 去网页后台登录同步**自动导入登录态。
3. 若部署在 Cloudflare Access 后方，展开**高级选项**填入 Service Token（`CF-Access-Client-Id` 与 `CF-Access-Client-Secret`）。
4. 点击**验证并连接**，并在浏览器弹窗中仅授予该站点的访问权限。

对于缺少 `/api/verify`、`/api/config`、`/api/stats/heatmap` 或 `/api/logs/events` 接口的旧版 Sink 服务，扩展会自动进入兼容模式正常运行。

## 快捷键与右键菜单

- **`Alt + Shift + S`**：快速缩短并复制当前标签页（可在 `chrome://extensions/shortcuts` 自定义）。
- **`Ctrl / Cmd + D`**（弹窗 / 侧边栏内）：打开二维码弹窗。
- **`Ctrl / Cmd + Enter`**（表单内）：提交创建 / 保存。
- **右键菜单**：缩短并复制当前页面、缩短并复制链接、缩短选中的链接、自定义生成短链、识别图片中的二维码、打开侧边栏。

## 本地开发与构建

```bash
pnpm install
pnpm typecheck      # TypeScript 类型检查
pnpm test           # Jest 单元与组件测试
pnpm build:chrome   # 构建 Chrome MV3 至 ./sink-tool
pnpm build:firefox  # 构建 Firefox MV3 至 ./sink-tool-firefox
pnpm build:all      # 同时构建双端
pnpm pack:release   # 校验清单并打包 Chrome/Firefox/Source 发布包至 ./releases
```

## 开源协议

基于 [MIT License](../../LICENSE) 协议开源。
