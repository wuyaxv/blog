# wuyaxv 个人博客使用指南

本指南面向博客的作者和维护者，涵盖从写文章、配置站点、部署到管理后台的全部日常操作。技术架构请参考 [ARCHITECTURE.md](./ARCHITECTURE.md)。

---

## 目录

1. [站点配置](#1-站点配置)
2. [快速开始](#2-快速开始)
3. [Frontmatter 完整参考](#3-frontmatter-完整参考)
   - [3.1 字段速查表](#31-字段速查表)
   - [3.2 必填字段](#32-必填字段)
   - [3.3 可选字段](#33-可选字段)
   - [3.4 目录（TOC）](#34-目录toc)
   - [3.5 完整示例](#35-完整示例)
   - [3.6 常见错误](#36-常见错误)
4. [发布流程](#4-发布流程)
5. [安全配置](#5-安全配置)
6. [访问统计配置](#6-访问统计配置)
7. [管理后台](#7-管理后台)
8. [中文 / 英文切换](#8-中文--英文切换)
9. [主题切换](#9-主题切换)
10. [联系方式配置](#10-联系方式配置)
11. [RSS 订阅](#11-rss-订阅)
12. [部署](#12-部署)
    - [12.1 Vercel](#121-vercel)
    - [12.2 Docker](#122-docker)
13. [常见问题](#13-常见问题)

---

## 1. 站点配置

所有站点级配置集中在项目根目录的 `config.yaml` 文件中。修改后 Astro 开发服务器会自动重载，无需手动重启。

### 1.1 配置结构

```yaml
# 站点基本信息
site:
  title: wuyaxv                  # 站点标题（浏览器标签页、OG、RSS）
  description: personal blog     # 站点描述（SEO meta）
  favicon: /favicon.svg          # 网站图标
  og_image: /opengraph.jpg       # 社交分享预览图

# 主题
theme:
  default: light                 # 默认主题（light / dark），用户可覆盖

# SEO
seo:
  robots: "index, follow"        # 搜索引擎索引策略
  twitter_card: summary_large_image

# 字体与图标
fonts:
  google: "https://fonts.googleapis.com/..."  # Google Fonts URL
  katex_cdn: "https://cdn.jsdelivr.net/..."   # KaTeX CSS CDN
  font_awesome_cdn: "/assets/fa/css/all.min.css"  # Font Awesome（自托管）

# 国际化
i18n:
  default_lang: en               # 默认语言（首次访问）
  cookie_name: lang              # 语言偏好 cookie 名
  cookie_max_age_seconds: 31536000  # cookie 有效期（1 年）
  translations:                  # 中/英文翻译映射表（见 1.2）

# 导航
nav:
  links:
    - i18n_key: blog             # 翻译 key（对应 translations 中的键）
      href: /
    - i18n_key: about
      href: /about

# 关于页
# 支持 Markdown 风格超链接: [链接文字](https://example.com)
# 链接会在新标签页打开。javascript: 和 data: URL 被自动过滤。
about:
  bio_zh:                        # 中文简介（字符串数组，每元素一段）
    - "软件工程师，现居杭州。关注[基础设施](https://example.com)和分布式系统。"
  bio_en:                        # 英文简介
    - "Software engineer working on [infrastructure](https://example.com) and distributed systems."

# 联系方式（见第 9 节）
contacts:
  - platform: "GitHub"
    url: "https://github.com/yourname"
    label: "@yourname"
    icon: "fa-brands fa-github"
    custom_svg: ""

# 页脚
footer:
  copyright_holder: wuyaxv        # 版权所有者名称（会渲染为指向 blog_url 的超链接）
  blog_url: https://wuyaxv.dev    # 博客网址，footer 版权文字点击跳转目标

# 访问统计
tracking:
  enabled: false                 # 全局统计开关
```

### 1.2 翻译表格式

```yaml
translations:
  zh:
    blog: "博客"
    about: "关于"
    toc: "目录"
    contact: "联系"
    email: "邮箱"
    colophon: "关于本站"
    backToBlog: "← 博客"
    allRightsReserved: "版权所有"
    pageNotFound: "页面未找到"
    backHome: "返回首页"
  en:
    blog: "Blog"
    about: "About"
    # ... 英文翻译
```

添加新翻译时，确保 `zh` 和 `en` 块包含相同的键名。这些键对应页面中 `data-i18n="键名"` 的属性值。

### 1.3 关于页超链接

关于页（About）的个人简介文本支持 Markdown 风格的超链接语法 `[文字](URL)`。

**语法**：

```yaml
about:
  bio_zh:
    - "我在 [公司名](https://example.com) 工作，专注于分布式系统。"
    - "更多项目见 [GitHub](https://github.com/yourname)。"
  bio_en:
    - "I work at [Company](https://example.com), focused on distributed systems."
```

**渲染效果**：文本中的 `[链接文字](https://example.com)` 会被渲染为 `<a href="..." target="_blank" rel="noopener">` 标签，在新标签页中打开。

**安全限制**：
- 仅允许 `https://` 和 `http://` 协议的 URL
- `javascript:`、`data:` 等危险协议被自动过滤，保留原文
- 简介文本中的 HTML 标签会被转义，无法注入恶意代码

---

## 2. 快速开始

### 1.4 分享配置（share）

如需使用独立域名分享文章/附件并限制该域名只响应分享路径，在 `config.yaml` 末尾配置：

```yaml
share:
  url: "https://share.你的域名"   # 留空则使用相对链接、不启用域名隔离
  paths:
    - /share/      # share 目录文章页 + 公共附件
    - /*/share/    # 各文章资源目录下的附件
```

`url` 仅用于构建时生成 Host 限制（该域名仅放行 `paths` 中的路径与必要静态资源，其余 404），由构建时生成的 Vercel Edge Middleware 执行；**分享链接始终为相对路径**，当前在哪个域名就访问哪个域名。完整说明见 [SHARING.md §config.yaml 分享配置](./SHARING.md#7-configyaml-分享配置)。

## 2. 快速开始

### 2.1 创建新文章

推荐使用脚本创建（自动生成 frontmatter、资源目录和 `references.bib`）：

```bash
# 中文文章（默认）：生成 YYYY-MM-DD-my-post.md（无后缀）
./scripts/write_blog.sh --title "我的文章" my-post

# 英文文章：生成 YYYY-MM-DD-my-post-en.md（-en 后缀）
./scripts/write_blog.sh --title "My Post" --lang en my-post
```

常用选项：`--tag`（tech/life/math）、`--excerpt`、`--status`（draft/publish）、`--date`、`--no-show-toc`、`--no-date`、`--no-dir`、`--share`、`--standalone`，完整说明见 `./scripts/write_blog.sh --help`。

- `--no-date`：生成**无日期文章**——文件名不含日期前缀（`my-post.md`），frontmatter 也不含 `date` 字段，适合数学笔记、定理卡片等不随时间变化的内容
- `--no-dir`：**不创建资源目录和 `references.bib`**，只写 `.md` 文件本身（适合纯文字、无附件的文章）
- `--share`：将文章和资源目录写入 `src/content/blog/share/`，非草稿文章仅通过 `/share/<slug>` 访问，不进入首页/RSS/sitemap；分享由目录决定，不使用 `status: share`
- `--standalone`：写入 `standalone: true`，配合 `--share` 生成**无博客导航的独立分享页**（无菜单、无返回链接、无页脚）；桌面和移动端均保留中英与 dark/light 开关

**文件命名规则（双语文章共用 日期+slug）**：中文版无后缀（`2026-05-01-my-post.md`），英文版加 `-en` 后缀（`2026-05-01-my-post-en.md`），frontmatter 的 `lang` 字段用于区分两者。无日期文章则为 `my-post.md` / `my-post-en.md`。

**列出文章 / 创建双语镜像**：

```bash
./scripts/write_blog.sh --list
```

列出博客根目录和 `share/` 中的文章（文件名、语言、状态、镜像情况、标题）。终端下可用 ↑/↓（或 k/j）交互选择，回车后确认即可为选中的文章创建对应语言的镜像版本——中文文章生成 `-en` 英文镜像，英文文章生成去掉 `-en` 的中文镜像。镜像文件会复制原文的 frontmatter（`lang` 自动翻转、`status` 强制为 `draft`、正文留空），并在原文所在目录创建对应资源目录和 `references.bib`；分享文章的镜像也会留在 `share/`。

> **注意**：镜像创建后是 `draft` 状态，不会生成页面或显示语言切换按钮。翻译完成后把 `status` 改为 `publish`：普通文章进入博客列表，分享文章则仅在 `/share/<slug>` 开放。

也可以手动创建：在 `src/content/blog/` 目录下新建 `.mdx` 文件。文件命名格式：

```
YYYY-MM-DD-slug.mdx
```

例如：

```
2026-05-15-my-first-post.mdx
```

其中 `slug` 会作为文章的 URL 路径（上面的文件生成 `/posts/my-first-post` 页面）。

### 2.2 Frontmatter 模板

每篇 MDX 文件必须以 YAML frontmatter 开头：

```mdx
---
title: "文章标题"
date: 2026-05-15
tag: "tech"
excerpt: "这篇文章的简短摘要，会显示在博客列表页。"
status: publish  # 可选，draft 则隐藏
# redirect: "https://example.com"  # 可选，主页标题直接跳转到该 URL
# toc 可选，留空时自动从标题生成
---
```

### 2.3 Markdown 语法

#### 标题

```mdx
## 二级标题

### 三级标题
```

文章的页面标题由 frontmatter 中的 `title` 渲染，正文内容从 `##`（二级标题）开始使用。

#### 代码块

````mdx
```python
import pandas as pd
df = pd.read_csv("data.csv")
print(df.head())
```
````

支持的语言：`bash`、`python`、`javascript`、`typescript`、`c`、`rust`、`go`、`json`、`yaml`、`diff` 等。

#### 数学公式（KaTeX）

行间公式：
```mdx
$$
E = mc^2
$$
```

行内公式：
```mdx
当 $x = 0$ 时，函数取得最小值。
```

多行公式：
```mdx
$$
\begin{aligned}
\nabla \times \mathbf{E} &= -\frac{\partial \mathbf{B}}{\partial t} \\
\nabla \times \mathbf{B} &= \mu_0 \mathbf{J} + \mu_0 \epsilon_0 \frac{\partial \mathbf{E}}{\partial t}
\end{aligned}
$$
```

#### 算法伪代码

````mdx
```algorithm lineNumber scopeLines
\begin{algorithm}
\caption{Euclid's algorithm}
\begin{algorithmic}
\REQUIRE Two integers $a \geq b \geq 0$
\WHILE{$b \neq 0$}
  \STATE $r \leftarrow a \bmod b$
  \STATE $a \leftarrow b$
  \STATE $b \leftarrow r$
\ENDWHILE
\RETURN $a$
\end{algorithmic}
\end{algorithm}
```
````

以论文风格渲染算法：编号标题、三线边框、粗体关键字、行号、作用域竖线、数学公式（KaTeX）。语法为 algorithmicx（`\IF`/`\WHILE`/`\STATE`/`\PROCEDURE` 等），与 algorithm2e 的对照及完整命令列表见 [PSEUDOCODE.md](./PSEUDOCODE.md)。

#### 表格

```mdx
| 工具 | 适用场景 | 性能开销 |
|------|----------|----------|
| ftrace | 内核函数追踪 | 低 |
| kmemleak | 内存泄漏检测 | 中 |
```

#### 引用、列表、粗体

```mdx
> 调试内核问题需要耐心和系统性的方法。

- 第一项
- 第二项
  - 子项

1. 步骤一
2. 步骤二

这是**重点内容**，而 `getCurrentWorkingDirectory()` 是行内代码。
```

### 2.4 在 MDX 中使用 HTML

MDX 支持直接写 HTML 标签。对于目录（TOC），系统会**自动提取**文章中所有标题（`h1`–`h6`）生成右侧导航，并按标题层级**逐级缩进**：`h2` 及以下每加深一级多缩进一格（`h2` 顶格，`h3` 缩进一格，`h4` 缩进两格，以此类推）。

```mdx
<h2 id="intro">引言</h2>

正文内容...

<h2 id="main">正文</h2>

<h3 id="detail">细节</h3>
```

> **自动 TOC**：不填 `toc` frontmatter 时，系统自动提取文章中所有 `<h1>`–`<h6>` 标题生成目录，按层级逐级缩进显示。
> `id` 属性会被保留为锚点名称。不写 `id` 时系统从标题文字自动生成（中文会转为拼音 slug）。
>
> **手动 TOC**（高级）：在 frontmatter 中填写 `toc` 字段可覆盖自动生成的目录，用于自定义显示文本或调整顺序。

### 2.5 图片

图片的完整嵌入规则（缩放、对齐、响应式、图文混排）参见 [MDX 图片指南](./MDX_IMAGES.md)。

**基础用法**：

```mdx
![替代文字](./photo.png)
```

**裸文件名与明暗双图**：文章资产目录（与文章同名的子目录）中的图片只需写文件名，无需写目录路径；若存在 `-dark` 后缀的同名文件（如 `photo-dark.png`），暗色模式下会自动切换到暗色版本，文章中只需声明明亮版本：

```mdx
<!-- 等效于 ./2026-05-15-my-post/photo.png；暗色模式自动用 photo-dark.png（如存在） -->
![照片](photo.png)
```

详见 [MDX 图片指南 — 裸文件名自动解析与明暗双图](./MDX_IMAGES.md#裸文件名自动解析与明暗双图)。

缩放：

```mdx
<img src="./photo.png" alt="照片" style="width:80%;" />
<img src="./screenshot.png" alt="截图" width="600" />
```

图片未准备好时可用占位符：

```mdx
<div class="img-placeholder">内存增长趋势图</div>
```

### 2.6 脚注（Footnotes）

在正文中使用 `[^标识]` 添加脚注引用，并在文章任意位置用 `[^标识]: 内容` 定义脚注：

```mdx
这里有一个需要补充说明的概念[^note]，后文还可以再次引用它[^note]。

[^note]: 这里是脚注的具体内容，支持 **Markdown 格式** 和 [链接](https://example.com)。
```

渲染效果：

- 正文引用显示为右上角的小号数字，点击后平滑跳转到页面底部的对应脚注
- 底部使用 `1.`、`2.`…的有序列表，编号按脚注在正文中**首次出现的顺序**分配，与标识名称和定义位置无关
- 同一脚注可重复引用；每条脚注末尾提供 `↩` 返回正文链接
- 脚注区位于版权声明和参考文献之前；辅助标题仅用于无障碍阅读，不会出现在文章 TOC 中
- `.md` 与 `.mdx` 均可使用，定义中的粗体、链接、行内代码等 Markdown 语法照常生效

### 2.7 学术引用

支持 BibTeX 格式的学术引用。行内引用以**作者-年份**格式显示，文末参考文献按出现顺序自动添加**数字编号** `[1]`, `[2]`...。点击行内引用可跳转到尾部文献，对应条目会黄色高亮闪烁约 2 秒。完整指南参见 [引用与参考文献](./CITATIONS.md)。

**基础用法**：

```mdx
分布式系统的事件排序问题最早由 Lamport 提出 [@lamport1978time]。

@dean2008mapreduce 提出了 MapReduce 编程模型。

从 Lamport 的逻辑时钟 [-@lamport1978time] 到现代架构，这一思想影响深远。

多项研究 [@shannon1948mathematical; @knuth1997art] 为计算机科学奠定了基础。
```

引用语法速查：

| 语法 | 效果 |
|---|---|
| `[@citekey]` | 括号引用 → `(Author, Year)` |
| `@citekey` | 文内引用 → `Author (Year)` |
| `[-@citekey]` | 仅显示年份 → `(Year)` |
| `[@k1; @k2]` | 多篇引用 → `(Author1, Year1; Author2, Year2)`，分号分隔 |
| `\nocite{k1, k2}` | 免引用列入文末参考文献（仅 `.md`；`.mdx` 请用 frontmatter `nocite`） |

**添加参考文献**：编辑 `src/data/references.bib` 文件（BibTeX 格式）。支持标准 BibTeX 全部条目类型及 `@online`（网页/博客）等扩展类型；条目支持可选的 `url`、`doi` 字段，添加后参考文献标题会变为可点击的外部链接。BibTeX 条目可通过 Google Scholar、DBLP 等导出。

示例 BibTeX 条目：

```bibtex
@article{lamport1978time,
  title     = {Time, Clocks, and the Ordering of Events in a Distributed System},
  author    = {Lamport, Leslie},
  journal   = {Communications of the ACM},
  volume    = {21},
  number    = {7},
  pages     = {558--565},
  year      = {1978},
  url       = {https://dl.acm.org/doi/10.1145/359545.359563}
}
```

引用编号（`[1]`, `[2]`...）按在正文中**首次出现顺序**自动分配。同一文献多次引用在文末使用相同编号。

### 2.8 Jupyter Notebook（.ipynb）

将 Notebook 放入文章的同名资源目录，例如 `src/content/blog/my-post/analysis.ipynb`，然后在正文中写普通链接：

```markdown
[the notebook](analysis.ipynb)
```

点击后会在新标签页打开静态阅读页，直接显示 Markdown、代码和已保存的输出，而不是下载或显示原始 JSON。原始附件 URL 仍然保留。支持图片、文本、错误输出和常见 KaTeX 数学表达式；不会执行 Notebook 或其中的 JavaScript，交互式控件请以静态输出代替。

Notebook 沿用附件白名单：只有被非草稿文章引用才会生成页面。完整示例、安全规则和实现说明见 [Jupyter Notebook 阅读页](./NOTEBOOKS.md)。

---

## 3. Frontmatter 完整参考

每篇 MDX 文章**必须**以 YAML frontmatter 开头（用 `---` 包裹）。本节列出所有字段及其用法。

### 3.1 字段速查表

| # | 字段 | 类型 | 必填 | 默认值 | 说明 |
|---|------|------|------|--------|------|
| 1 | `title` | `string` | **是** | — | 文章标题，显示在详情页顶部和博客列表 |
| 2 | `date` | `YYYY-MM-DD` | 否 | 无 | 发布日期，用于排序和 RSS；省略即为无日期文章 |
| 3 | `tag` | `"tech"` \| `"life"` \| `"math"` | **是** | — | 分类标签。`tech`（紫色）、`life`（土黄色）、`math` |
| 4 | `excerpt` | `string` | **是** | — | 文章摘要，显示在列表页和 RSS |
| 5 | `lang` | `"zh"` \| `"en"` | 否 | `"zh"` | 文章语言，用于双语配对 |
| 6 | `showToc` | `boolean` | 否 | `true` | 是否显示右侧目录 |
| 7 | `toc` | `Array<{id, depth, text}>` | 否 | 自动生成 | 自定义目录，覆盖自动提取 |
| 8 | `status` | `"publish"` \| `"draft"` | 否 | `"publish"` | 发布状态。是否分享由文件是否位于 `src/content/blog/share/` 决定；`draft` 在任一位置都完全不可访问 |
| 9 | `nocite` | `Array<string>` | 否 | 无 | 免引用列入文末参考文献的 citekey 列表（网页/博客类资料） |
| 10 | `license` | `string` | 否 | 无 | 内容许可声明，如 `"CC BY-NC-SA 4.0"`、`"MIT"`，以一行小字显示在正文末尾、参考文献上方 |
| 11 | `standalone` | `boolean` | 否 | `false` | 仅 `share/` 目录文章生效：独立分享页，移除菜单、返回博客链接与页脚，读者无法从该页跳转到博客其他页面 |
| 12 | `redirect` | `string` | 否 | 无 | 主页文章标题直接跳转到指定 URL，而不是打开正文；正文路由仍保留 |

### 3.2 必填字段

#### `title` — 文章标题

```yaml
title: "Linux 内核调试手记"
```

- 显示在文章详情页顶部，以 `<h1>` 渲染
- 显示在博客列表页的标题位置
- 用作浏览器标签页标题和 OG 标题

#### `tag` — 分类标签

```yaml
tag: "tech"
```

| 值 | 含义 | 标签颜色 |
|----|------|----------|
| `"tech"` | 技术类文章 | 紫色（`--accent`） |
| `"life"` | 生活类文章 | 土黄色（`--tag-life`） |
| `"math"` | 数学类文章 | — |

标签显示在文章详情页和博客列表页的日期旁边。

#### `excerpt` — 文章摘要

```yaml
excerpt: "通过 ftrace 追踪一次生产环境的内存泄漏，记录排查思路和最终修复方案。"
```

- 显示在博客列表页每篇文章标题下方
- 用作 `<meta name="description">` 和 RSS `<description>`
- 建议 50-150 字，过长会被 RSS 阅读器截断

---

### 3.3 可选字段

#### `date` — 发布日期（可选）

```yaml
date: 2026-05-01
```

- 格式必须是 `YYYY-MM-DD`
- 博客列表按日期倒序排列（最新在前）
- RSS 使用此日期作为 `<pubDate>`

**无日期文章**：省略该字段即可（文件名也不需要日期前缀，如 `my-post.md`）。此时：
- 文章页与列表卡片不显示日期
- 列表排序：有日期文章在前（倒序），无日期文章按标题字母序排在最后
- RSS 条目省略 `<pubDate>`
- 可用 `./scripts/write_blog.sh --no-date` 直接生成；配合 `--no-dir` 则不创建资源目录

#### `lang` — 文章语言

```yaml
lang: "en"
```

指定文章语言。默认值为 `"zh"`（中文）。

**用途**：配合双语文章系统。当一篇文章有中英两个版本时，系统会通过 `lang` 字段匹配，在文章顶部显示"Read in English / 阅读中文版"切换按钮。

**分享时指定语言**：在 URL 后加 `?lang=zh` 或 `?lang=en` 即可指定读者看到的语言——有镜像时自动跳转到对应语言的文章页，同时切换全站界面语言（并写入 cookie 保持）；无镜像时只切换界面语言。详见 [SHARING.md §通过 URL 指定分享语言](./SHARING.md#6-通过-url-指定分享语言)。

**双语文章创建规则**：
1. 创建两篇内容对应的 Markdown 文件
2. 中文版不需要后缀（如 `2026-05-01-my-post.mdx`），英文版文件名加 `-en` 后缀（如 `2026-05-01-my-post-en.mdx`）
3. 中文版 `lang: "zh"`（或省略，使用默认值），英文版 `lang: "en"`
4. slug 命名：中文版 slug = `my-post`，英文版 slug = `my-post-en`

**双语文章示例**：

中文版 `2026-05-01-my-post.mdx`：

```yaml
title: "我的文章"
date: 2026-05-01
tag: "tech"
excerpt: "中文摘要..."
lang: "zh"
```

英文版 `2026-05-01-my-post-en.mdx`：

```yaml
title: "My Post"
date: 2026-05-01
tag: "tech"
excerpt: "English excerpt..."
lang: "en"
```

> **单语文章**：如果不需要双语，省略 `lang` 字段即可（默认 `"zh"`），文件名也不需 `-en` 后缀。

**博客列表的双语显示**：对于同时存在中英镜像的文章，列表页只会显示与当前界面语言匹配的版本（中文界面显示中文版，英文界面显示英文版），两个版本不会同时出现；没有镜像版本的文章则始终显示。该行为由文件名配对（共用 日期+slug，英文版加 `-en`）自动决定，无需额外配置。用 `./scripts/write_blog.sh --list` 可以查看每篇文章的镜像配对情况。

#### `showToc` — 目录开关

```yaml
showToc: false
```

设为 `false` 可强制隐藏右侧目录栏，即使文章有标题也不会显示。适用于短文、纯图片文章等不需要目录的场景。默认值为 `true`。

#### `status` — 发布状态

```yaml
status: publish
```

控制文章是否为草稿；**分享不再通过此字段指定**：

| 值与位置 | 说明 |
|---|---|
| 博客根目录 + `publish`（默认） | 正常显示在博客列表、RSS、详情页（`/posts/<slug>`） |
| `src/content/blog/share/` + `publish`（默认） | **不在**首页列表、RSS、sitemap 中出现，仅可通过 `/share/<slug>` 直接访问 |
| 任一位置 + `draft` | 文件存在但**完全不对外暴露**——任何 URL 都 404，其目录下的附件也不可下载 |

用法：草稿阶段设为 `draft`，完成后改为 `publish` 或直接删除该行；只希望通过链接分享时，把文章及其同名资源目录移入 `src/content/blog/share/`。旧版 `status: share` 已移除，会在构建校验时报错。分享文章的互链、附件与迁移步骤见 [SHARING.md](./SHARING.md)。

#### `standalone` — 独立分享页

文件位置：`src/content/blog/share/my-note.md`

```yaml
status: publish
standalone: true
```

**仅对 `share/` 目录中的非草稿文章生效**。设为 `true` 后，该文章页变成一个"孤岛页面"：

- 移除右上角菜单（含 Blog / About 链接）
- 移除顶部"← Blog"返回链接
- 移除底部页脚（copyright 信息）
- 语言切换链接仅在**镜像文章也是 standalone 的分享页**时保留；若镜像是普通文章或非 standalone 文章，则不显示（避免顺链进入博客）

用途：只想把单篇文章发给读者，而不希望读者从该页摸到博客的其他内容。主题/语言偏好按钮和页内目录保留（它们不构成外链）；移动端也会直接显示中英与 dark/light 开关，不再依赖已移除的菜单抽屉。

> 注意：这是**导航层面的隔离**，不是访问控制——知道主站 URL 的人依然可以直接访问博客。如需真正的保密，请使用 `draft` 或独立部署。与 CSRF 等安全设置无关。

#### `redirect` — 主页文章跳转

```yaml
redirect: "https://example.com/target"
```

设置后，主页文章卡片中的标题链接会直接指向该 URL，点击时在当前标签页打开，而不是进入博客正文。也支持站内路径：

```yaml
redirect: "/about"
```

行为边界：

- 只改变**主页索引的标题链接**，不是服务器端 HTTP 重定向
- 正文及其 `/posts/<slug>` 页面仍正常生成，直接访问该 URL 仍可阅读文章
- RSS、文章双语互链和分享路由不受影响
- 双语文章按语言版本分别读取 `redirect`；如两个版本都需要跳转，应分别在对应文件中设置
- 留空或只包含空白字符时，回退到正常的 `/posts/<slug>` 链接

#### `nocite` — 免引用参考文献

```yaml
nocite:
  - weng2023prompt
  - some-blog-post
```

将列出的 citekey 直接追加到文末参考文献列表（带编号，与正文引用条目混排），**无需在正文中写 `[@tag]`**。适合网页、博客、背景阅读等不方便做行内引用的资料，建议配合 `@online` 条目类型使用。详见 [引用与参考文献 — 免引用列出文献](./CITATIONS.md#免引用列出文献nocite)。

> `.md` 文章也可以在正文中写 `\nocite{key1, key2}` 达到同样效果；`.mdx` 文件中 `{...}` 会被解析为 JS 表达式，因此 MDX 必须使用该 frontmatter 字段。

#### `license` — 内容许可声明

```yaml
license: "CC BY-NC-SA 4.0"
```

声明文章内容的许可协议。填写后，会在**正文末尾、参考文献上方**显示一行小字声明（比正文字号小），包含协议名称和指向协议原文的链接：

- **中英文双语**：声明行同时携带两种文案，跟随界面语言（中/EN 切换按钮）即时切换，无需刷新
- **CC 官方图标**：Creative Commons 系列会在文字前显示对应的官方徽章（如 CC BY-NC-SA 显示 CC、BY、NC、SA 四个圆标），图标链接到协议原文，与 CC 官网的声明方式一致；图标已缓存到本地（`public/assets/cc/`），深色模式自动反色

中文界面示例：`本文采用知识共享署名-非商业性使用-相同方式共享 4.0 国际许可协议进行许可。`
English: `This work is licensed under the Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License.`

**支持的写法**：

- **Creative Commons 全系列**：`CC BY 4.0`、`CC BY-SA 4.0`、`CC BY-ND 4.0`、`CC BY-NC 4.0`、`CC BY-NC-SA 4.0`、`CC BY-NC-ND 4.0`（大小写与分隔符不敏感，`cc by nc sa` 也可；版本号可换 `3.0` 等），以及公有领域声明 `CC0 1.0`
- **主流软件许可证**（SPDX 标识或常见别名）：`MIT`、`ISC`、`Apache-2.0`、`GPL-2.0` / `GPL-3.0`、`LGPL-2.1` / `LGPL-3.0`、`AGPL-3.0`、`BSD-2-Clause` / `BSD-3-Clause`、`MPL-2.0`、`EPL-2.0`、`Unlicense`
- **其他字符串**：无法识别时按原文显示（无链接），构建时会输出警告

不填写该字段则不显示声明行。各协议的简要描述与适用场景详见 [内容许可声明](./LICENSE.md)。

---

### 3.4 目录（TOC）

系统**默认自动生成目录**：提取文章中所有 `<h1>`–`<h6>` 标题，以标题文字作为目录文本、`id` 属性作为锚点，并**按标题层级逐级缩进**——`<h2>` 顶格显示，`<h3>` 缩进一格，`<h4>` 缩进两格，依此类推（每级 0.75rem，最深支持到 `<h6>`）。

#### 自动生成（推荐）

不需要在 frontmatter 中写任何 `toc` 字段，只需在正文中正确使用标题：

```mdx
<h2 id="intro">引言</h2>

正文内容...

<h2 id="main">正文</h2>

<h3 id="detail">细节</h3>

<h4 id="sub-detail">实现要点</h4>
```

生成的目录会自动包含：
- 引言（h2，锚点 `#intro`，顶格）
- 正文（h2，锚点 `#main`，顶格）
- 　细节（h3，锚点 `#detail`，缩进一格）
- 　　实现要点（h4，锚点 `#sub-detail`，缩进两格）

**`id` 属性规则**：
- 写了 `id="xxx"`：保留你的 `id` 作为锚点名称
- 不写 `id`：系统从标题文字自动生成 slug（中文会转为拼音，如 "引言" → `yin-yan`）

> 推荐写 `id` 以便控制 URL 锚点，也更利于 SEO。

#### 手动指定（高级）

如果需要自定义目录显示文本、调整顺序或隐藏某个标题，可以在 frontmatter 中填写 `toc` 字段覆盖自动提取：

```yaml
toc:
  - { id: "bg", depth: 2, text: "背景" }
  - { id: "env", depth: 2, text: "环境准备" }
  - { id: "kernel", depth: 3, text: "内核配置" }
  - { id: "tools", depth: 3, text: "工具准备" }
  - { id: "fix", depth: 2, text: "修复方案" }
```

`toc` 数组每个元素的属性：

| 属性 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 锚点 ID，必须与正文标题的 `id` 属性一致 |
| `depth` | `number` | 标题层级（1–6）。`2` = `<h2>`，`3` = `<h3>`……决定目录中的缩进深度 |
| `text` | `string` | 目录中显示的文本（可与标题文字不同） |

**三种 TOC 模式对比**：

| 配置方式 | 行为 |
|----------|------|
| 不填 `toc`，`showToc: true`（默认） | 自动提取标题生成目录 |
| 填写 `toc` | 使用手动指定的目录（覆盖自动） |
| `showToc: false` | 完全隐藏目录栏 |

---

### 3.5 完整示例

#### 技术类文章（中文）

```mdx
---
title: "Linux 内核调试手记"
date: 2026-05-01
tag: "tech"
excerpt: "通过 ftrace 追踪一次生产环境的内存泄漏，记录排查思路和最终修复方案。"
lang: "zh"
toc:
  - { id: "bg", depth: 2, text: "背景" }
  - { id: "debug", depth: 2, text: "排查过程" }
  - { id: "fix", depth: 2, text: "修复方案" }
  - { id: "summary", depth: 2, text: "总结" }
---

<h2 id="bg">背景</h2>

线上服务运行一段时间后出现 OOM...

<h2 id="debug">排查过程</h2>

首先确认内核启用了 ftrace：

```bash
mount | grep tracefs
```

<h2 id="fix">修复方案</h2>

根因是某个内核模块中未释放的 slab 缓存...

<h2 id="summary">总结</h2>

内核级调试需要系统性的方法...
```

#### 生活类文章（英文，无手动 TOC）

```mdx
---
title: "Weekend Hike"
date: 2026-04-25
tag: "life"
excerpt: "A spring walk through Hangzhou's Nine Creeks."
lang: "en"
---

<h2 id="route">Route</h2>

From Nine Creeks bus stop to Longjing Village...

<h2 id="photos">Photos</h2>

April is the best season in Hangzhou...

<h2 id="notes">Notes</h2>

Bring water and snacks. The trail is well-maintained.
```

#### 最简单的文章

最精简的 frontmatter——省略所有可选字段，目录自动生成：

```mdx
---
title: "一篇笔记"
date: 2026-06-01
tag: "tech"
excerpt: "随手记录一下。"
---

<h2 id="idea">想法</h2>

正文内容……

<h2 id="ref">参考</h2>

相关链接……
```

---

### 3.6 常见错误

| 错误 | 现象 | 解决方法 |
|------|------|----------|
| 忘记写 `---` 包裹 | 构建报错 "frontmatter not found" | 确保第一行是 `---`，最后一行也是 `---` |
| `date` 格式错误 | 构建报错或日期显示异常 | 必须是 `YYYY-MM-DD`，如 `2026-05-01` |
| `tag` 用了其他值 | 构建报错 | `tag` 只接受 `"tech"`、`"life"` 或 `"math"` |
| `toc` 中的 `id` 与正文不匹配 | TOC 链接点了无效 | 确保 `toc[].id` 与 `<h2 id="...">` 完全一致 |
| 中文版和英文版 slug 不匹配 | 双语切换按钮不出现 | 英文版文件名加 `-en` 后缀（如 `xxx-en.mdx`），`lang` 设为 `"en"` |
| 手动 `toc` 未列出某些标题 | 目录不完整 | 手动 `toc` 会覆盖自动提取，需要列出所有想显示的标题 |
| `showToc: false` 没加引号 | 构建报错 | YAML 中布尔值不加引号：`showToc: false` |

---

## 4. 发布流程

### 第 1 步：写文章

在 `src/content/blog/` 下创建 `YYYY-MM-DD-slug.mdx`，按格式编写内容。

### 第 2 步：本地预览

```bash
npm run dev
```

浏览器访问 `http://localhost:4321`，检查排版、公式渲染、目录跳转。

### 第 3 步：Git 提交并推送

```bash
git add src/content/blog/2026-05-15-new-post.mdx
git commit -m "add: new post about xxx"
git push
```

推送后 Vercel 自动检测 main 分支变更，触发构建和部署（通常 1-2 分钟完成）。

---

## 5. 安全配置

### 概述

本项目的安全机制要求配置环境变量来启用管理后台和访问统计功能。没有默认值，所有敏感功能必须显式配置。

### 5.1 必需环境变量

| 变量名 | 必填 | 说明 |
|--------|------|------|
| `ADMIN_PASSWORD` | 是（管理后台） | 管理后台登录密码。未设置时所有 admin API 返回 401 |
| `ENCRYPTION_KEY` | 是（访问统计） | IP 地址加密密钥，用于访客隐私保护 |
| `TURSO_DB_URL` | 是（访问统计） | Turso 数据库连接 URL。**仅限服务端环境变量**，不可加 `PUBLIC_` 前缀 |
| `TURSO_AUTH_TOKEN` | 是（访问统计） | Turso 认证 Token。**仅限服务端环境变量**，不可加 `PUBLIC_` 前缀 |

> **重要**: `TURSO_DB_URL` 和 `TURSO_AUTH_TOKEN` 是服务端专用环境变量，包含数据库凭据。不要给它们添加 `PUBLIC_` 前缀，否则凭据会暴露在前端代码中。
>
> **访问统计开关**: 通过 `config.yaml` 中的 `tracking.enabled` 控制，不使用环境变量。

### 5.2 生成安全密钥

`ADMIN_PASSWORD` 和 `ENCRYPTION_KEY` 都需要强随机值。

**生成管理员密码**（至少 16 个字符）:

```bash
# macOS / Linux
openssl rand -base64 24

# 或使用 1Password / Bitwarden 生成随机字符串
```

**生成加密密钥**（32 字节 hex）:

```bash
openssl rand -hex 32
```

在项目根目录的 `.env` 文件中配置:

```env
ADMIN_PASSWORD=your-generated-password
ENCRYPTION_KEY=your-64-char-hex-key
```

### 5.3 认证流程

管理后台使用 SHA-256 哈希比较进行认证，密码不以明文形式传输:

1. 用户在 `/admin/login` 页面输入密码
2. 客户端（浏览器）使用 Web Crypto API 对密码做 SHA-256 哈希
3. 哈希后的 token 存入 `sessionStorage`，后续请求通过 `Authorization: Bearer <hash>` 头发送
4. 服务端比较收到的哈希值与 `ADMIN_PASSWORD` 的 SHA-256 哈希值

这意味着:
- 密码从不在网络中以明文传输
- 服务端仅存储密码哈希，不存储明文密码（启动时计算一次）
- 关闭标签页后 sessionStorage 清除，需重新登录

如果 `ADMIN_PASSWORD` 未设置，所有 admin API 端点（`/api/stats/*`）返回 401 Unauthorized。

### 5.4 速率限制

| 端点 | 限制 | 窗口 |
|------|------|------|
| Admin 登录（`/api/stats/*`） | 10 次请求 | 每 IP 每分钟 |
| 访问统计（`/api/visit`） | 60 次请求 | 每 IP 每分钟 |

超出限制后返回 429 Too Many Requests。限制计数器存储在内存中，部署冷启动后重置。

### 5.5 安全头

以下 HTTP 安全头已通过 `vercel.json` 和 HTML meta 标签强制设置:

| 头 | 值 | 作用 |
|----|-----|------|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net; ...` | 限制脚本、样式、字体等资源来源 |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | 强制 HTTPS 连接（2 年有效期） |
| `X-Content-Type-Options` | `nosniff` | 禁止浏览器 MIME 类型嗅探 |
| `X-Frame-Options` | `DENY` | 禁止页面被嵌入 iframe |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | 跨域时仅发送 origin 作为 referrer |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | 禁用敏感设备权限 |

### 5.6 IP 隐私保护

访问统计功能记录访客 IP 时，使用 `ENCRYPTION_KEY` 对 IP 做 SHA-256 哈希后再存储到数据库。原始 IP 不会写入数据库。`ENCRYPTION_KEY` 未设置时访问统计无法启动。

---

## 6. 访问统计配置

### 概述

访问统计是可选功能，默认关闭（`config.yaml` 中 `tracking.enabled: false`）。开启后可追踪 PV/UV、访客地理位置，并提供管理后台仪表盘。

开启需要:
- **config.yaml 配置**: `tracking.enabled: true`
- **环境变量配置**: `TURSO_DB_URL`、`TURSO_AUTH_TOKEN`、`ENCRYPTION_KEY`（详见 [第 5 节 安全配置](#5-安全配置)）
- **Turso 数据库**（免费套餐 9GB 额度）

### 开启步骤

#### 步骤一：安装 Turso CLI 并创建数据库

Turso CLI 是 Turso 平台的命令行工具，用于创建和管理数据库。两种安装方式：

**macOS**：
```bash
brew install tursodatabase/tap/turso
```

**Linux / WSL**：
```bash
curl -sSfL https://get.tur.so/install.sh | bash
```

安装后完成认证。首次使用选择注册账号（浏览器弹出 GitHub 登录）：

```bash
turso auth signup      # 新用户注册（通过 GitHub 账号）
turso auth login       # 已有账号直接登录
```

认证后创建数据库（免费套餐 9GB 额度，无需信用卡）：

```bash
turso db create site                    # 创建名为 "site" 的数据库
turso db show --url site                # 获取数据库 URL（libsql:// 开头）
turso db tokens create site --expire-never  # 创建永久有效的认证 Token
```

> **注意**：`turso db tokens create` 命令输出的 Token 仅显示一次，请立即复制保存。如果丢失，需重新执行该命令创建新 Token（旧 Token 不受影响）。

示例输出：
```
# turso db show --url site
libsql://site-yourorg.turso.io

# turso db tokens create site --expire-never
eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJpYXQiOjE3MTYxMjM0NTZ9.abc123...
```

#### 步骤二：配置 `.env`

项目根目录有 `.env.example` 模板，复制后填入上一步获取的凭证：

```bash
cp .env.example .env
```

编辑 `.env` 文件：

```env
TURSO_DB_URL=libsql://site-yourorg.turso.io      # 步骤一获取的 URL
TURSO_AUTH_TOKEN=eyJhbGciOiJFZERTQSIs...           # 步骤一获取的 Token
ADMIN_PASSWORD=your-strong-password                 # 管理后台密码（见第 5.2 节）
ENCRYPTION_KEY=a1b2c3d4e5...                        # IP 加密密钥（见第 5.2 节）
```

> **注意**：`TURSO_DB_URL` 和 `TURSO_AUTH_TOKEN` 不要添加 `PUBLIC_` 前缀——它们是服务端专用变量，仅 SSR/Serverless 环境下可访问。如果加了 `PUBLIC_` 前缀，数据库凭据将暴露在前端代码中。

#### 步骤三：在 `config.yaml` 中开启

```yaml
tracking:
  enabled: true
```

#### 步骤四：初始化数据库表

通过 Turso CLI 的 `db shell` 命令执行建表 SQL：

```bash
turso db shell site < db/migrations/001_create_visits.sql
```

该 SQL 文件创建 `visits` 表及索引。执行后可通过以下命令验证：

```bash
turso db shell site ".tables"   # 应输出: visits
turso db shell site ".schema visits"  # 查看表结构
```

#### 步骤五：重启开发服务器或重新部署

```bash
npm run dev
# 或 SSR 模式构建部署
BUILD_MODE=ssr npm run build && HOST=0.0.0.0 PORT=4321 node dist/server/entry.mjs
```

对于 Vercel 部署，在 Dashboard `Settings → Environment Variables` 中填入上述 `.env` 变量，重新部署即可。

### 验证

- **本地开发**：启动 `npm run dev` 后，浏览器访问站点，打开 Network 面板，应能看到 `POST /api/visit` 请求返回状态码 `200`
- **首页统计**：启用后页面底部出现 "今日 PV / 今日 UV / 总 PV" 统计数据
- **管理后台**：访问 `/admin/login`，输入 `ADMIN_PASSWORD` 登录后查看 ECharts 仪表盘（地理分布、时间趋势、页面排行、实时访问）
- **数据库验证**：`turso db shell site "SELECT COUNT(*) FROM visits"` 查看记录数

### 常见问题

**Q: 首页统计数据一直是 0？**
A: 检查 `config.yaml` 中 `tracking.enabled` 是否为 `true`，`.env` 中 `TURSO_DB_URL` 和 `TURSO_AUTH_TOKEN` 是否正确。

**Q: 管理后台登录后页面空白？**
A: 打开浏览器 Console，检查 API 请求是否返回 401。确认 `ADMIN_PASSWORD` 和 `ENCRYPTION_KEY` 已正确设置。

**Q: Turso CLI 报 `command not found`？**
A: 安装后需重启终端或执行 `source ~/.bashrc`（Linux）或重新打开终端（macOS）。检查 `~/.turso` 目录是否存在。

**Q: 免费额度用完了？**
A: Turso 免费套餐每月 9GB 存储 + 500 万行读取。对个人博客通常足够。创建数据库时无需绑定信用卡。
- 所有统计 API 返回空数据
- 已有数据库记录不会删除，重新开启后继续累积

---

## 7. 管理后台

### 登录

访问 `/admin/login`，输入 `.env` 中 `ADMIN_PASSWORD` 的值。

**认证流程**: 密码在浏览器端使用 SHA-256 哈希后再发送到服务端，不会以明文形式通过网络传输。服务端比较哈希值进行验证。详见 [第 5.3 节 认证流程](#53-认证流程)。

- 认证 token 存储在 `sessionStorage`，关闭标签页后需重新登录
- Admin 登录受速率限制保护（每 IP 每分钟最多 10 次请求）
- 如果 `ADMIN_PASSWORD` 环境变量未设置，所有 admin API 端点返回 401 Unauthorized，管理后台不可用

登录成功后跳转到 `/admin/stats` 仪表盘。

### 仪表盘功能

| 图表 | 说明 |
|------|------|
| StatsOverview | 总 PV/UV、今日 PV/UV 卡片 |
| StatsTimeline | ECharts 折线图：PV/UV 随时间趋势（可调天数） |
| StatsGeoMap | ECharts 横向柱状图：访问来源国家/地区排行 |
| StatsPageRank | ECharts 横向柱状图：最受欢迎页面排行 |
| StatsRealtime | 最近访问记录表格（含刷新按钮） |

---

## 8. 中文 / 英文切换

### 用户侧

页面右上角有语言切换按钮：
- 按钮显示 **"中"** → 当前是英文，点击切换到中文
- 按钮显示 **"EN"** → 当前是中文，点击切换到英文

切换后所有带 `data-i18n` 属性的文本（导航、页脚、404 页面等）都会即时更新。

### 配置侧

在 `config.yaml` 中配置翻译表（见 [1.2 翻译表格式](#12-翻译表格式)）。添加新翻译项时：
1. 在 `zh` 和 `en` 下各添加一个同名字段
2. 在对应 Astro 组件中添加 `data-i18n="字段名"` 属性

语言偏好通过 `lang` cookie 持久化，有效期 1 年。

---

## 9. 主题切换

### 用户侧

页面右上角有主题切换按钮（◑），点击在亮色/暗色主题间切换。

### 优先级

```
localStorage（用户选择）
  > prefers-color-scheme（系统/浏览器）
  > config.yaml theme.default（站点默认）
```

首次访问时自动跟随系统主题设置。用户点击切换后，选择保存到 `localStorage`，后续访问优先使用。

---

## 10. 联系方式配置

联系方式通过 `config.yaml` 中的 `contacts` 列表配置。每个联系人包含以下字段：

| 字段 | 说明 |
|------|------|
| `platform` | 平台名称 |
| `url` | 链接地址 |
| `label` | 超链接显示文字（所有平台统一） |
| `icon` | Font Awesome 7 图标类名（设置后使用图标模式；不设置则使用文字模式） |
| `custom_svg` | 自定义 SVG 文件路径（`/icons/xxx.svg`，与 `icon` 互斥） |

**两种呈现模式**：
- **图标模式**：设置 `icon` 或 `custom_svg`，左侧显示图标
- **文字模式**：不设置 `icon` 和 `custom_svg`，左侧显示平台名称文字（支持 i18n 翻译，如 `email` → "邮箱" / "Email"）

### 示例

```yaml
contacts:
  # ── 图标模式 ──
  - platform: "GitHub"
    url: "https://github.com/yourname"
    label: "@yourname"
    icon: "fa-brands fa-github"

  - platform: "Telegram"
    url: "https://t.me/yourname"
    label: "@yourname"
    icon: "fa-brands fa-telegram"

  - platform: "小红书"
    url: "https://www.xiaohongshu.com/user/profile/xxx"
    label: "小红书"
    icon: ""
    custom_svg: "/icons/xiaohongshu.svg"

  # ── 文字模式（省略 icon） ──
  - platform: "email"
    url: "mailto:yourname@example.com"
    label: "yourname [at] example [dot] com"
    # 不设置 icon → 左侧显示 "Email" 文字标签（支持中英文切换）
```

### 添加新平台图标

**Font Awesome 支持的平台**：在 [Font Awesome 图标搜索](https://fontawesome.com/search?o=r&m=free) 中查找图标，复制类名填到 `icon` 字段。

**Font Awesome 不支持的平台**（如小红书、知乎、B站）：
1. 准备该平台的 SVG 图标文件
2. 放入 `public/icons/` 目录
3. `icon` 留空，`custom_svg` 填入 `/icons/文件名.svg`

### 交互效果

- **图标模式 hover**：图标亮度提升 30%（FA 图标）或透明度增加（自定义 SVG）
- **文字模式**：左侧标签颜色为 `--text-tertiary`，无特殊 hover 效果
- **链接文字**：hover 时从左到右渐变色扫过

---

## 11. RSS 订阅

博客自动生成 RSS 订阅源：

- **地址**：`https://wuyaxv.dev/rss.xml`
- **内容**：最近 20 篇文章，含标题、摘要、发布日期
- **配置来源**：`config.yaml` 中的 `site.title` 和 `site.description`

---

## 12. 部署

### 12.1 Vercel

##### 首次部署

```bash
npm i -g vercel
vercel
```

按照提示连接 GitHub 仓库，Vercel 会自动检测 Astro 项目并配置构建命令。

#### 环境变量

在 Vercel Dashboard → Settings → Environment Variables 中配置：

| 变量名 | 说明 | 必填 |
|--------|------|------|
| `ADMIN_PASSWORD` | 管理后台登录密码 | 是（管理后台） |
| `ENCRYPTION_KEY` | IP 加密密钥（`openssl rand -hex 32` 生成） | 是（访问统计） |
| `TURSO_DB_URL` | Turso 数据库连接 URL（**仅限服务端**，不可加 `PUBLIC_` 前缀） | 是（访问统计） |
| `TURSO_AUTH_TOKEN` | Turso 认证令牌（**仅限服务端**，不可加 `PUBLIC_` 前缀） | 是（访问统计） |

> 访问统计开关通过 `config.yaml` 中的 `tracking.enabled` 控制。

> 详细说明请参考 [第 5 节 安全配置](#5-安全配置)。

#### 构建流程

Vercel 执行 `npm run build`，该命令依次运行：
1. `npm run cache-assets` — 从 npm 复制 Font Awesome 到 `public/assets/fa/`
2. `astro check` — TypeScript 类型检查
3. `astro build` — 生成静态文件 + 打包 Serverless Functions

构建输出自动部署到 Vercel 全球 CDN。

#### 自动部署

推送代码到 GitHub main 分支后，Vercel 自动触发构建和部署。无需手动操作。

### 12.2 Docker

Docker 部署适用于 VPS、NAS、自建服务器等非 Vercel 环境。完整指南参见 [Docker 部署指南](./DOCKER.md)。

#### 快速部署

```bash
docker compose up -d --build
```

浏览器访问 `http://localhost:8080`。

#### 环境变量

Docker 构建时通过 build args 注入环境变量。支持三种方式：

```bash
# 方式一：.env 文件（推荐）
cp .env.example .env
# 编辑 .env 填入实际值
# 在 config.yaml 中设置 tracking.enabled: true
docker compose up -d --build

# 方式二：命令行
docker compose build --build-arg TURSO_DB_URL=libsql://your-db.turso.io
docker compose up -d

# 方式三：Shell 环境变量
export TURSO_DB_URL=libsql://your-db.turso.io
docker compose up -d --build
```

#### 常用命令

```bash
docker compose up -d --build   # 构建并启动
docker compose ps              # 查看状态
docker compose logs -f         # 查看日志
docker compose down            # 停止并清理
docker compose restart         # 重启
```

#### 静态模式限制

当前 `astro.config.ts` 配置为 `output: "static"`，API 路由（访问统计、管理后台实时数据）在 Docker 中不可用。如需完整功能，参考 [DOCKER.md](./DOCKER.md) 中的 SSR 模式切换说明。

> **提示**: 修改 `config.yaml` 或环境变量后需重新构建：`docker compose up -d --build`

#### 更新部署

```bash
git pull
rm -rf dist .astro          # 清理构建缓存
docker compose up -d --build --force-recreate
```

---

## 13. 常见问题

### Q: 文章发布后多久能在网站看到？

A: 推送到 GitHub main 分支后，Vercel 自动构建部署，通常 1-2 分钟即可在线上看到。

### Q: 为什么数学公式不渲染？

A: 确认 `config.yaml` 中的 `fonts.katex_cdn` 指向正确的 CDN 地址，且文章中的公式使用 `$$`（行间）或 `$`（行内）包裹。

### Q: 如何添加新的导航链接？

A: 编辑 `config.yaml`：
1. 在 `i18n.translations.zh` 和 `.en` 中添加翻译 key
2. 在 `nav.links` 中添加条目（`i18n_key` + `href`）
3. 创建对应的页面组件

### Q: 联系方式的图标不显示？

A: 检查：
- 是否为文字模式（没有设置 `icon` 和 `custom_svg`）—— 文字模式会显示平台名称而非图标，这是预期行为
- `icon` 字段的类名是否正确（可在 [Font Awesome 搜索](https://fontawesome.com/search?o=r&m=free) 中验证）
- `custom_svg` 的文件路径是否存在于 `public/icons/` 下
- 本地开发时是否运行过 `npm run dev`（自动执行 `cache-assets`）

### Q: 语言切换后刷新页面又变回去了？

A: 检查 cookie 是否被禁用。语言偏好通过 `lang` cookie 持久化。如果 cookie 正常，检查 `config.yaml` 中的 `i18n.cookie_max_age_seconds` 是否过期。

### Q: 暗色主题不跟随系统？

A: 主题优先级为：`localStorage` > 系统媒体查询 > `config.yaml` 默认值。如果之前手动切换过主题，`localStorage` 会覆盖系统设置。清除浏览器 `localStorage` 即可恢复跟随系统。

### Q: 如何修改默认语言？

A: 在 `config.yaml` 中修改 `i18n.default_lang` 为 `"zh"` 或 `"en"`。

### Q: Font Awesome 图标加载失败？

A: 确认 `npm install` 完整执行，`node_modules/@fortawesome/fontawesome-free` 目录存在。开发/构建命令会自动执行 `cache-assets` 脚本。手动执行：`npm run cache-assets`。
