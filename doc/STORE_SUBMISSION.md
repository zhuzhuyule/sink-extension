# Chrome Web Store & Firefox AMO 提审填表清单 (v2.1.1)

本文档提供 **Chrome Web Store** 与 **Firefox Add-ons (AMO)** 提审时可直接复制使用的单一用途说明、权限合理性说明、隐私合规勾选项与源码复现构建指令。

---

## 1. 待上传产物（执行 `pnpm pack:release` 生成）

| 目标商店 | 上传文件 | 说明 |
| :--- | :--- | :--- |
| **Chrome Web Store** | `releases/sink-extension-chrome-v2.1.1.zip` | Chrome / Edge / Arc MV3 正式包 |
| **Firefox Add-ons (AMO)** | `releases/sink-extension-firefox-v2.1.1.zip` | Firefox 115+ MV3 正式包（含 `gecko.id`） |
| **Firefox AMO 源码包** | `releases/sink-extension-source-v2.1.1.zip` | AMO 对 Vite 打包扩展要求提交的洁净源码包 |

---

## 2. Single Purpose Description（单一用途说明）

> **Chrome Web Store 直接复制：**
>
> Sink Tool is a dedicated browser client for self-hosted Sink URL shortener instances. It lets users shorten URLs, manage and filter their short links, inspect link traffic analytics, and generate or decode QR codes directly from the browser popup, side panel, or workspace page.

---

## 3. Permission Justifications（逐项权限说明）

| 权限 | Chrome Web Store 提审填表英文说明（直接复制） |
| :--- | :--- |
| **`activeTab`** | Used only when the user clicks the extension icon, triggers the `Alt+Shift+S` shortcut, or selects a right-click context menu action to read the active tab's URL/title for shortening and to write the resulting short link to the clipboard. |
| **`scripting`** | Used strictly in two user-initiated flows: (1) writing the newly generated short link to the clipboard inside the active tab after a right-click quick-shorten action (`activeTab`); and (2) reading the user's own `SinkSiteToken` from `localStorage` on their explicitly authorized self-hosted Sink `/dashboard` tab when the user clicks "Sync from Web Dashboard". |
| **`optional_host_permissions` (`http://*/*`, `https://*/*`)** | Because Sink is a self-hosted service deployed on each user's own custom domain, the extension cannot hardcode a fixed API domain. Instead of requesting broad `host_permissions` at install time, it requests permission only for the specific origin the user enters when connecting their Sink instance. |
| **`storage`** | Persists the user's configured Sink instance URL(s), Site Token(s), UI preferences (theme, language, copy format, UTM presets, pinned slugs), and local short-link cache inside `chrome.storage.local`. |
| **`contextMenus`** | Adds right-click menu entries to quickly shorten the current page, a link, selected text URLs, or decode a QR code image. |
| **`sidePanel`** | Allows users to open or pin the Sink workspace inside Chrome's native Side Panel while browsing. |
| **`notifications`** | Displays confirmation notifications when a short link is created via the right-click menu or keyboard shortcut (`Alt+Shift+S`). |

---

## 4. Privacy Practices（隐私声明与问卷勾选）

- **Privacy Policy URL**：`https://github.com/zhuzhuyule/sink-extension/blob/master/PRIVACY.md`
- **Homepage / Support URL**：`https://support.ause.cc/?product=sink-extension`
- **Are you using remote code?**：**No**（所有 JS/CSS 均在本地打包进扩展包，无远程脚本、无 `eval`、无动态加载外部代码）。
- **Data Collection Checkboxes**：
  - 不收集浏览历史、位置信息、个人身份信息或网站内容用于分析/广告。
  - 若勾选披露说明，可在备注注明：
    > All Sink credentials and link data stay strictly between the user's browser and their own self-hosted Sink instance. The extension has zero analytics or telemetry. Only when a user explicitly opens the voluntary "Support / Tip" modal does it fetch public QR assets from `https://support.ause.cc`, and email submission is strictly opt-in.

---

## 5. Firefox AMO 源码复现构建说明（Notes for Reviewers）

> **直接复制到 AMO "Notes for Reviewers"：**
>
> Build environment: Node.js 22+, pnpm 9.1.1 (macOS / Linux).
> To reproduce the exact Firefox MV3 bundle from `sink-extension-source-v2.1.1.zip`:
> ```bash
> pnpm install --frozen-lockfile
> pnpm build:firefox
> ```
> The compiled output is generated in `./sink-tool-firefox/`.
