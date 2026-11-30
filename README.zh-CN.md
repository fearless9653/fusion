# Fusion

**Fusion** 是一款本地优先的照片拼图编辑器：选图、排版、调样式、加水印、导出 — 全程在浏览器完成。

[![Vue 3](https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**语言：** [English](README.md) · 简体中文

## 为什么是 Fusion？

照片不出本机：无需账号、无需上传接口、不做云端同步。图片仅存在于当次会话的内存 / Object URL。适合社媒拼图、打印画幅，或快速多图排版。

## 功能

### 主拼贴（`/`）

- 内置布局目录与收藏；浮层侧栏（≥1024px 两侧可同时展开并为舞台让位；640–1023px 最多展开一侧并为舞台让位；<640px 最多展开一侧并覆盖工作区）
- 点击空格选图或拖放填图；可清除单格或全部图片
- 工作区缩放与平移（默认适应窗口，并留一点留白）：可以把 20×20 密铺或 20 行 1 列的长条放大到格子可操作的大小再查看。Ctrl/⌘ + / − 或 Ctrl/⌘ + 滚轮（以及触控板捏合）缩放工作区；浏览器页面已是 100% 时，Ctrl/⌘ + 0 将画布复位到适应窗口（若页面本身被放大，Ctrl/⌘ + 0 仍用于恢复浏览器缩放）。未选中图片且画布溢出时，滚轮移动工作区；选中且格内有图时，滚轮仍缩放该图。在照片上拖动是格内平移，在衬边或空白处拖动则移动画布。缩小 / 百分比 / 放大在舞台左下角（适应窗口 100% 时默认隐藏，鼠标移到该角落或放大后显示；触控下始终可见）；点击百分比可适应窗口。
- 单元格平移 / 缩放、旋转与翻转（Web Worker eager bake）、拖拽换图
- 拖动共边槽缝调整轨道比例（不改变图片数量）
- 样式：间距、圆角、四边边框、背景色或背景图
- 画幅：**常见比例**（1:1、3:2、4:3、5:4、16:9、16:10）、**打印尺寸**（mm，含方向交换）、**自定义**宽高
- 水印：开关、文案、字号、透明度、旋转、平铺或单点
- 导出：高清 / 标准 JPG、PNG；剪贴板复制（失败则回退下载）
- 界面：浅色 / 深色 / 跟随系统；中英双语（vue-i18n）

### 自定义布局（`/custom-layout`）

- 网格编辑：增删、移动、缩放块，再应用回主拼贴
- JSON 面板；草稿交接进拼贴会话

### 运行时

- 可安装为 PWA（`vite-plugin-pwa`）— 可缓存应用壳；**不会预缓存用户照片**。新版本在下次打开时生效；空白闲置标签页可以立即切换，有图片在内存中的标签页不会被刷新。
- 图片解码与方向 bake 走 Web Worker；导出使用本地 Canvas 绘制

## 技术栈

| 领域   | 选型                                                                                  |
| ------ | ------------------------------------------------------------------------------------- |
| UI     | Vue 3、Vue Router、Pinia、Tailwind CSS v4、Lucide                                     |
| 语言   | TypeScript、vue-i18n、Zod                                                             |
| 工程   | Vite 8、ESLint、Prettier、Vitest、Husky、lint-staged、pnpm                            |
| Worker | `imageDecode` / `imageBake`（ES module）                                              |
| 托管   | 静态 SPA — Cloudflare Workers Assets（`wrangler.toml` `[assets]`、`public/_headers`） |

## 环境要求

- **Node.js** 22+（仓库标准为 22，见 `.nvmrc`、`.node-version` 与 `engines`）
- **pnpm** 12.15.0（由 `package.json` 的 `packageManager` 钉死；锁文件为 `pnpm-lock.yaml`，请勿混用 npm/yarn 锁）

## 本地开发

```bash
pnpm install
pnpm dev
```

按 Vite 终端提示打开本地地址。

| 命令                          | 说明                                                   |
| ----------------------------- | ------------------------------------------------------ |
| `pnpm dev`                    | 开发服务器                                             |
| `pnpm build`                  | `vue-tsc --noEmit` + 生产构建 → `dist/`                |
| `pnpm preview`                | 预览构建产物                                           |
| `pnpm lint`                   | ESLint                                                 |
| `pnpm format`                 | Prettier 写入                                          |
| `pnpm format:check`           | Prettier 检查（不写入；CI 使用）                       |
| `pnpm typecheck`              | 仅类型检查                                             |
| `pnpm test` / `pnpm test:run` | Vitest 监听 / CI 单次                                  |
| `pnpm icons:pwa`              | 从 `public/favicon.svg` 重新生成 PWA 图标              |
| `pnpm run deploy:cf`          | `pnpm build` + `npx wrangler deploy`（Workers Assets） |

CI（GitHub Actions）：在 `main` / `master` / PR 上依次执行 lint → format:check → typecheck → test → build。

## 构建与部署

```bash
pnpm build
```

产物目录：`dist/`。

### Cloudflare Workers（Static Assets）

纯静态 Assets Worker（无 `main` 脚本）。SPA 回退由 `wrangler.toml` 中 `assets.not_found_handling = "single-page-application"` 负责。`public/_headers`（构建时由 Vite 复制到 `dist/`）让 `index.html` / `sw.js` 每次校验最新，带 hash 的 `/assets/*` 长期缓存。不要添加 Pages 风格的 `public/_redirects` SPA 兜底（`/* /index.html 200`）——会与 Workers Assets 的 `not_found_handling` 冲突，部署时报无限循环错误 100324。SPA 回退仅由 wrangler 配置。

```bash
# 本地一键部署
pnpm run deploy:cf

# 或拆分（推荐用于 Cloudflare Workers Builds）：
pnpm run build
npx wrangler deploy
```

**Cloudflare Workers Builds**（控制台）：**Build command** 设为 `pnpm run build`，**Deploy command** 设为 `npx wrangler deploy`。不要使用 `pnpm deploy`——那会触发 pnpm 仅限 workspace 的内置命令，报 `ERR_PNPM_CANNOT_DEPLOY`。本地若要一键部署，请用 `pnpm run deploy:cf`（必须带 `run`）。

Workers Builds 应使用 **Node 22**。仓库已在 `.nvmrc`、`.node-version` 和 `package.json` 的 `engines` 中钉死该版本，并由 `packageManager` 钉死 **pnpm 12.15.0**。若控制台的 Build Variables 里另有 `NODE_VERSION` 或 `PNPM_VERSION`，请改成与仓库一致。

现有 Cloudflare Pages 项目可保留至自定义域名切换完成。Workers 自定义域名要求该区域使用 Cloudflare 名称服务器。

其它能托管 `dist/` 并为未知路径回退到 `index.html` 的静态主机同样适用。

## 目录结构

```
src/
  app/          # 路由、插件、全局样式
  pages/        # 路由页（薄层组合；通过各特征公共出口引用）
  features/     # canvas、layout-editor、custom-layouts、export、images、watermark
  entities/     # 布局 Schema、会话类型、间距几何
  shared/       # 通用 UI、壳层布局、工具库、Worker
  locales/      # zh-CN、en（键需保持对等）
public/         # favicon、PWA 图标、robots.txt、_headers（Workers 上勿放 _redirects SPA 兜底）
```

每个 feature（以及 `shared/lib`、`shared/shell`、`shared/ui`）以 `index.ts` 作为对外出口。页面与其他特征只从这些出口导入，不引用内部路径。ESLint（`eslint/layer-boundaries.js`）会检查跨切片的公共出口，并保证分层方向：`shared` 只依赖 `shared`；`entities` 依赖实体出口或 `shared`；feature 依赖 feature、entities 或 `shared`。

布局 JSON 只描述网格；样式、单元格图片与变换保存在会话状态中，不写入布局文件。

## 持久化

| 内容                                             | 存储位置                                   | 生命周期   |
| ------------------------------------------------ | ------------------------------------------ | ---------- |
| 拼贴样式（间距、圆角、边框、颜色、水印设置）     | `localStorage` 的 `fusion:style`           | 刷新后保留 |
| 样式背景图                                       | IndexedDB（由样式载荷引用）                | 刷新后保留 |
| 当前选中的布局模板                               | `localStorage` 的 `fusion:selected-layout` | 刷新后保留 |
| 单元格照片 / 平移缩放 / 方向变换                 | 仅会话内存                                 | 刷新后丢失 |
| 界面偏好（主题、语言、侧栏折叠、样式面板分区等） | `fusion:*` `localStorage` 键               | 刷新后保留 |

`fusion:*` 键、载荷 `schemaVersion` 以及样式背景 IndexedDB（`fusion-style`）的完整目录见 [`src/shared/storageCatalog.ts`](src/shared/storageCatalog.ts)。

**重置样式** 会立即清除已持久化的样式 JSON 与 IndexedDB 背景，刷新后回到默认。单元格照片与当前布局模板选择不受影响。

**多标签页：** 样式持久化为跨标签 last-write-wins，无实时同步。调样式时建议只开一个活动标签页。

## 许可证

MIT — 详见 [LICENSE](LICENSE)。
