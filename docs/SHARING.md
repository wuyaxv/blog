# 文章互链与附件共享（Share）

两类相关的功能：

1. **`share` 状态文章**：不在首页列表、RSS、sitemap 中出现，但通过直接链接可正常访问（显示效果与 publish 文章完全一致）——适合定理卡片、不想公开发布但希望被引用的笔记
2. **正文互链与附件**：在 Markdown 中用普通链接语法引用其他博客文章或本地文件（代码、压缩包等），构建时自动解析为正确的 URL

---

## 目录

1. [share 状态文章](#1-share-状态文章)
2. [引用其他博客文章](#2-引用其他博客文章)
3. [引用本地附件文件](#3-引用本地附件文件)
4. [安全模型](#4-安全模型)
5. [standalone 独立分享页](#5-standalone-独立分享页)
6. [通过 URL 指定分享语言](#6-通过-url-指定分享语言)
7. [config.yaml 分享配置](#7-configyaml-分享配置)
8. [常见问题](#8-常见问题)

---

## 1. share 状态文章

frontmatter 设置：

```yaml
---
title: "一些数学定理"
date: 2026-04-13
tag: "math"
excerpt: "……"
status: share
---
```

效果：

- 页面正常渲染于 `https://<站点>/share/2026-04-13-math-description`，排版、TOC、打印等与 publish 文章一致
- **不出现**在：首页列表、RSS、sitemap
- `/posts/<slug>` 路径**不可访问**（404），只有 `/share/<slug>` 有效
- 双语配对、语言切换按钮等照常工作

三种状态对比：

| 状态 | 首页/RSS/sitemap | 访问路径 | 目录下附件 |
|------|------------------|----------|------------|
| `publish`（默认） | 正常收录 | `/posts/<slug>` | 被引用后可下载 |
| `share` | 不收录 | `/share/<slug>` | 被引用后可下载 |
| `draft` | 不收录 | **无**（任何 URL 均 404） | 一律不可下载 |

## 2. 引用其他博客文章

在正文中直接用文章 slug 作为链接目标（slug = 文件名去掉 `.md`/`.mdx`）：

```markdown
详见 [某些数学定理公式的描述](2026-04-13-math-description)。

也支持引用式写法：[发布的文章][2026-09-16-article-published]
```

构建时自动解析：

- 目标是 `publish` 文章 → 链接指向 `/posts/<slug>`（当前标签页打开）
- 目标是 `share` 文章 → 链接指向 `/share/<slug>`（**新开标签页**，附 `target="_blank" rel="noopener noreferrer"`）
- 目标是 `draft` 或不存在 → 链接**保持原样**并在构建时输出警告（不会误链到不存在的页面）

注意：

- 引用式写法 `[文字][slug]` 无需定义链接表，label 即 slug
- 相对路径（`./xxx`）、外部 URL、页内锚点（`#sec`）不受影响
- MDX 中用 JSX 写的 `<a>` 标签不经过此解析

## 3. 引用本地附件文件

链接目标为带扩展名的文件名时按附件处理：

```markdown
[python实现](verify.py)
[数据包](bundle.zip)
```

**查找顺序**（先找到先用）：

1. 当前文章的资源目录：`src/content/blog/<本文slug>/verify.py`
2. 博客根目录：`src/content/blog/verify.py`

**生成的 URL**：

| 文件位置 | URL |
|----------|-----|
| 文章资源目录 | `/<文章slug>/share/<文件名>` |
| 博客根目录 | `/share/<文件名>` |

**打开方式**：

- 所有附件链接（以及 share 文章链接）都会带上 `target="_blank" rel="noopener noreferrer"`，点击后**新开标签页**，不会离开当前阅读页面
- **文本/代码类**（`.py` `.js` `.ts` `.c` `.rs` `.go` `.sh` `.json` `.yaml` `.md` `.txt` `.csv` 等，含 `.html`）：以 `text/plain` 在浏览器中直接打开显示源码
- **其他**（`.zip` 等二进制）：以 `application/octet-stream` + `Content-Disposition: attachment` 触发下载

文件未找到时链接保持原样并输出构建警告。支持中文等非 ASCII 文件名（URL 自动编码）。

## 4. 安全模型

附件采用**白名单**机制：构建时扫描所有非 draft 文章正文，只有**被实际引用**的文件才会生成路由——

- 目录里存在但从未被任何文章引用的文件（如 `test.py`）→ 对应 URL 返回 404
- `draft` 文章目录下的文件 → 一律 404
- 拒绝一切路径穿越（`..`）、目录分隔符、隐藏文件（`.env` 等）、绝对路径与带协议的 URL
- `.html` 等可能被浏览器执行为页面的文件强制以 `text/plain` 提供，避免同源 XSS

> 开发模式提示：附件白名单在 dev 下**按需实时重建**——新增文章、修改 `status`、添加附件或引用后刷新页面即可生效，无需重启 dev server；生产构建每次都会全量生成。

## 5. standalone 独立分享页

share 文章可再加一个 frontmatter 字段：

```yaml
status: share
standalone: true
```

效果：页面移除**菜单**、**"← Blog"返回链接**和**页脚 copyright**，读者从 `https://<站点>/share/<slug>` 打开后没有任何入口可以跳到博客的其他页面。适合只分享单篇内容、不希望暴露整站的场景。

细节：

- 主题/语言偏好按钮和页内目录保留（它们不是外链）
- 双语互链仅当镜像文章**也是 standalone 的 share 页**时显示；镜像为 publish 或非 standalone 时自动隐藏
- 脚手架可直接生成：`./scripts/write_blog.sh --title "Some Note" --status share --standalone some-note`
- 对 publish / draft 文章设置该字段无效（脚本会提示）

> 这是**导航层面的隔离**，不是访问控制或安全边界：文章本身仍是公开 URL，知道主站地址的人依然能直接访问。若需真正保密，请用 `draft` 或独立部署。无需（也不应）为它配置 CSRF 之类的防护——那解决的是跨站请求伪造，与导航隔离无关。

## 6. 通过 URL 指定分享语言

分享链接时，可以用查询参数 `lang` 指定读者看到的语言：

```
https://<站点>/share/2026-04-13-math-description?lang=zh
https://<站点>/share/2026-04-13-math-description?lang=en
```

行为：

- **文章有双语镜像**：若请求语言与当前页不同，自动跳转到对应语言的镜像 URL。例如 `/share/foo?lang=en` 会打开 `/share/foo-en?lang=en`（中文页面 → 英文页面）
- **界面语言同步切换**：`?lang=` 同时设置全站 UI 语言（含许可声明的中英文案），并写入 cookie，后续页面浏览保持该语言
- **无镜像文章**：只切换界面语言，不发生跳转（文章内容本身只有单一语言）
- 参数值仅接受 `zh` / `en`，其他值（如 `?lang=fr`）会被忽略
- 也可以直接分享镜像 URL 本身（`foo` 与 `foo-en`），无需参数

standalone 页面同样适用：语言跳转只会发生在**双方都是 standalone** 的镜像之间，不会因此暴露主站。

## 7. config.yaml 分享配置

分享域名与允许路径可在 `config.yaml` 中统一配置：

```yaml
share:
  # 分享使用的公开域名。留空则不启用域名隔离（链接保持相对路径）。
  url: "https://share.你的域名"
  # 该域名允许访问的内容路径（其余一律 404）。
  paths:
    - /share/      # share 文章页 + 博客根目录附件
    - /*/share/    # 各文章资源目录下的附件
```

字段含义：

| 字段 | 作用 |
|------|------|
| `url` | **仅用于**生成 Vercel Edge Middleware 的 Host 判断：该域名只放行 `paths` 中的路径与必要静态资源，其余一律 404。留空则中间件全部放行。**分享链接始终是相对路径**——读者当前在哪个域名（localhost、主站或 share 域名），点击分享链接就访问哪个域名，不会强制跳转到 share.url |
| `paths` | 该域名允许访问的**内容路径前缀**。支持 `/前缀/` 与 `/*/前缀/`（单段通配）。其余路径一律 404；渲染所需静态资源（`/_astro/`、`/assets/`、`_image`、favicon、OG 图）始终放行，无需列出 |

改完后重新构建（`npm run build`）即可生效——`vercel.json` 的静态部分保持不变，分享域名的访问限制由构建时生成的 **`middleware.ts`（Vercel Edge Middleware）** 执行。

## 8. 常见问题

**Q：share 文章会被搜索引擎收录吗？**
不会主动发现：不出现在 sitemap 和任何列表页。但被公开文章链接后仍可能被爬虫跟进——如需真正保密请用 `draft`。

**Q：可以在 share 文章里再引用其他文章/附件吗？**
可以，规则完全一致。

**Q：附件文件名可以带目录吗？**
不可以。只允许文件名本身（如 `verify.py`），`sub/dir/file.py` 会被拒绝。把文件平铺在文章资源目录或博客根目录即可。

**Q：链接了一个不存在的文章/文件会怎样？**
链接保持原文不变（点击后 404），构建日志中有 `[share]` 开头的警告指出具体文章和目标。

**Q：如何让分享链接使用独立域名（如 share.我的域名）？**
分享路径都是相对路径，直接在 Vercel 项目添加该域名，并在 Cloudflare 加一条 `share` 的 CNAME 记录指向 `cname.vercel-dns.com` 即可，无需改代码。完整步骤（含可选的主站 301 引导配置）见 [DEPLOY.md §自定义分享域名](./DEPLOY.md#自定义分享域名如-share你的域名)。

**Q：能否让 share 域名只响应分享路径？**
可以，直接在 `config.yaml` 中配置，无需手写 Vercel 规则：

```yaml
share:
  url: "https://share.你的域名"   # 留空则关闭域名隔离
  paths:
    - /share/      # share 文章页 + 博客根目录附件
    - /*/share/    # 各文章资源目录下的附件
```

构建时自动生成 Vercel Edge Middleware（`middleware.ts`）：该域名只放行 `paths` 中的内容路径（以及渲染必需的静态资源），其余一律 404。分享链接保持相对路径（当前在哪个域名就访问哪个域名）。详见 [DEPLOY.md §限制 share 域名只响应分享路径](./DEPLOY.md#限制-share-域名只响应分享路径)。分享链接保持相对路径（当前在哪个域名就访问哪个域名）。详见 [DEPLOY.md §限制 share 域名只响应分享路径](./DEPLOY.md#限制-share-域名只响应分享路径)。

**Q：`/assets/pseudo/pseudocode.min.js` 报 404？**
该渲染器文件现已直接纳入仓库（不再依赖构建期生成），请部署包含它的最新提交并强刷浏览器。详见 [DEPLOY.md §常见问题](./DEPLOY.md#常见问题assetspseudopseudocodeminjs-404)。
