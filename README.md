# Alice 的次元洞

一个无框架、无 JavaScript 的静态个人博客。所有颜色都在构建时按
Material 2025 NEUTRAL 方案从壁纸种子色算好，写成静态 CSS 变量。

## 开发

环境由 `flake.nix` 提供：

```sh
nix develop        # 或 direnv allow
npm run build      # 使用现有壁纸，抓取番剧封面并生成 public/
npm run wallpaper  # 单独抓取新壁纸、提取取色并重新生成站点
npm run test       # 用 iced_material 的 tests/data 校验 Material 逻辑
npm run preview    # 本地预览 public/，默认 http://127.0.0.1:4173/
```

`npm run dev` 会先构建再启动预览服务器。

## 构建流程

1. 运行 `npm run wallpaper` 时，从 `https://api.nekosia.cat/api/v1/images/catgirl` 获取一张随机壁纸。
2. 用 ImageMagick 调整尺寸后交给 `avifenc` 压缩为 `public/assets/wallpaper.avif`，覆盖上一张。
3. 用 Material 的 QuantizerCelebi + Score 从壁纸像素中提取主题色和渐变取色（`gradientColors`）。
4. 按 Material 2025 的 `NEUTRAL` 方案生成亮色 / 暗色 CSS 变量写入 `public/theme.css`；
   暗色模式由 `prefers-color-scheme` 切换。
5. `npm run build` 不再替换壁纸，只按 `content/anime.json` 中的 B 站 `season_id` 获取番剧信息与封面，压缩到 `public/assets/anime/*.avif`，渲染番剧卡片（封面壁纸 + 蝴蝶结装饰）。
6. 把 Pixiv 作品链接、画师用户名与主页、版权信息写入 `public/assets/wallpaper.json`，番剧封面来源写入 `public/assets/anime.json`，并渲染到「版权信息」标签页。
7. 文章来自 `content/posts.json`，友链来自 `content/links.json`，构建时渲染成 HTML。

## 目录

- `site/`：手写的 HTML 模板、CSS 和 SVG 装饰（没有前端 JavaScript）。
- `src/theme.ts`：把种子色映射成 Material 角色对应的 CSS 变量并输出 `theme.css`。
- `src/source-color.ts`：从 RGBA 像素提取主题色的 Material 配方。
- `src/custom.ts`：iced_material 的 success / warning 自定义颜色角色。
- `src/material/`：从 `material-color-utilities` 提取的算法模块，保留 Apache-2.0 文件头。
- `content/anime.json`：番剧列表和对应的 B 站 `season_id`。
- `content/posts.json`、`content/links.json`：文章与友情链接数据。
- `tests/data/`：来自 iced_material 的参考测试数据。
- `scripts/fetch-wallpaper.mjs`：单独抓取壁纸、压缩、提取颜色与渐变取色。
- `scripts/build.mjs`：使用现有壁纸，抓取番剧封面并生成页面。
- `scripts/test-material.mjs`：对照参考数据运行 Material 逻辑检查。
- `scripts/serve.mjs`：本地静态预览服务器。
- `public/`：构建产物（可直接作为静态站点部署）。

## 设计说明

- 页面使用 CSS `:checked` 配合 `:has()` 实现标签页切换，不依赖 JS。
- 桌面为左侧边栏 + 右侧内容卡片；窄屏改为顶部壁纸留白 + 横向标签栏。
- 侧边栏、标签栏、内容卡片与按钮都使用半透明背景 + `backdrop-filter` 玻璃效果。
- 侧边栏个人卡片带壁纸取色的渐变；头像、标题旁有蝴蝶结 / 波浪线装饰。
- 番剧卡片使用 B 站封面作为壁纸，叠加渐变；每张卡片带 B 站链接。
- 所有玻璃、阴影、边框颜色都由 `--md-sys-color-*` 用 `color-mix()` 派生，
  换壁纸后重新构建即可整体换肤。
- 只使用标准 CSS（无 `-webkit-*` 前缀），使用 `color-mix()`、`clamp()`、逻辑属性、CSS mask 和 `prefers-color-scheme`。

## 许可证

本站代码以 `LGPL-3.0-only` 发布，详见 `LICENSE` 与 `COPYING`。
`src/material/` 中的配色代码来自 Google 的 `material-color-utilities`（Apache-2.0），文件内保留原始许可证声明。
壁纸与番剧封面版权归各自权利人所有，具体信息见页面「版权信息」及 `public/assets/` 中的 JSON 元数据。
