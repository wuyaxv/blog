# MDX 图片嵌入与缩放指南

本指南涵盖在博客 MDX 文章中嵌入和缩放图片的全部方式。MDX 支持 Markdown 和 HTML 语法混写，图片处理非常灵活。

---

## 目录

1. [基础语法与图片存放](#1-基础语法与图片存放)
   - [裸文件名自动解析与明暗双图](#裸文件名自动解析与明暗双图)
2. [固定像素缩放](#2-固定像素缩放)
3. [百分比缩放](#3-百分比缩放)
4. [最大宽度限制](#4-最大宽度限制)
5. [图片居中与对齐](#5-图片居中与对齐)
6. [图片容器 + 说明文字](#6-图片容器--说明文字)
   - [多图并排画廊：:::gallery 指令](#多图并排画廊gallery-指令)
7. [响应式图片（Retina）](#7-响应式图片retina)
8. [实用 CSS 类速查](#8-实用-css-类速查)
9. [实际案例：技术博客插图](#9-实际案例技术博客插图)

---

## 1. 基础语法与图片存放

### 图片存放约定

图片与文章 MDX 文件放在同一目录下。推荐两种方式：

**方式 A：直接放在 MDX 旁边**（适用于少量图片）

```
src/content/blog/
├── 2026-05-15-quick-tip.mdx
├── screenshot.png
└── diagram.svg
```

**方式 B：放在以文章 slug 命名的子目录中**（适用于多图文章）

```
src/content/blog/
├── 2026-05-15-deep-dive.mdx
└── 2026-05-15-deep-dive/
    ├── architecture.svg
    ├── benchmark.png
    └── terminal-output.png
```

引用时使用相对路径：

```mdx
<!-- 方式 A：图片与 MDX 同级 -->
![截图](./screenshot.png)

<!-- 方式 B：图片在子目录中 -->
![架构图](./2026-05-15-deep-dive/architecture.svg)
```

> **原理**：Astro 的 MDX 集成通过 Vite 处理相对路径的图片。构建时图片会被自动处理（添加哈希文件名用于缓存），最终输出正确的 URL。无需将图片放入 `public/` 目录。

### 裸文件名自动解析与明暗双图

站点内置了 `remarkPostImages` 插件（实现见 `src/lib/post-image.ts`），提供两个便利特性，`.md` 和 `.mdx` 文章均可用：

**1. 裸文件名自动定位到文章资产目录**

引用文章资产目录中的图片时无需写出目录名，只写文件名即可：

```mdx
<!-- 以下两种写法等效（假设文章为 2026-05-15-deep-dive.mdx） -->
![架构图](architecture.svg)
![架构图](./2026-05-15-deep-dive/architecture.svg)
```

查找顺序：先找 `2026-05-15-deep-dive/architecture.svg`（文章同名资产目录），找不到再回退到与 MDX 同级的 `architecture.svg`。

**2. `-dark` 后缀自动切换暗色图片**

如果图片旁边存在同名的 `-dark` 变体（如 `architecture-dark.svg`），暗色模式下会自动显示暗色版本，无需在文章中做任何声明：

```
2026-05-15-deep-dive/
├── architecture.svg        # 明亮模式（必须）
└── architecture-dark.svg   # 暗色模式（可选）
```

文章中只需声明明亮版本：

```mdx
![架构图](architecture.svg)
```

- 有 `-dark` 文件 → 输出两张 `<img>`，由 CSS 根据 `<html data-theme>` 自动切换（支持手动主题切换，不仅是系统偏好）
- 没有 `-dark` 文件 → 明暗两种模式都用同一张图

> **注意**：这两个特性只对 Markdown 图片语法（`![alt](url)`）生效；MDX 中的 JSX `<img>` 标签不经过该处理。外链 URL、以 `/` 开头的路径、data URI 均不受影响。

> **故障排查**：如果切换明暗主题时图片没有变化，通常是 Astro dev server 的内容缓存未更新（Markdown 渲染结果按内容文件缓存，配置变更不会触发重算）。**完全重启 dev server**（Ctrl+C 后重新 `npm run dev`）即可；仍无效时删除 `.astro/` 目录再重启。`astro build` 每次都会重新处理内容，不受此缓存影响。

### 基础语法

**Markdown 语法**（最简形式）：

```mdx
![替代文字](./photo.png)
```

等效于 HTML：

```mdx
<img src="./photo.png" alt="替代文字" />
```

默认行为：
- 图片**块级居中**显示（CSS: `display: block; margin: 1.25rem auto;`）
- 最大宽度 `100%`（`max-width: 100%`），不会超出容器
- 高度自适应（`height: auto`）

---

## 2. 固定像素缩放

用 HTML `<img>` 标签的 `width` 属性指定像素宽度：

```mdx
<img src="./screenshot.png" alt="终端截图" width="600" />
```

仅指定宽度时，高度自动等比例缩放。也可同时指定：

```mdx
<img src="./logo.png" alt="Logo" width="200" height="80" />
```

**常用宽度参考**：

| 宽度 | 适用场景 |
|---|---|
| `width="200"` | 小图标、Logo |
| `width="400"` | 竖版截图、手机屏幕 |
| `width="600"` | 桌面截图、代码截图 |
| `width="760"` | 全宽大图（等于博客正文最大宽度） |

---

## 3. 百分比缩放

使用 `style` 属性按容器宽度的百分比缩放：

```mdx
<img src="./diagram.png" alt="架构图" style="width:80%;" />
```

```mdx
<img src="./photo.jpg" alt="照片" style="width:50%;" />
```

**百分比 vs 像素对比**：

```mdx
<!-- 固定 600px —— 移动端可能超出屏幕 -->
<img src="./wide.png" width="600" />

<!-- 始终占容器 80% —— 移动端自适应 -->
<img src="./wide.png" style="width:80%;" />
```

> **建议**：截图用固定像素，图表/照片用百分比。

---

## 4. 最大宽度限制

同时限制最大宽度和百分比，兼顾桌面和移动端：

```mdx
<img
  src="./screenshot.png"
  alt="截图"
  style="width:90%; max-width:600px;"
/>
```

移动端占 90% 屏幕宽度，桌面端最大不超过 600px。

---

## 5. 图片居中与对齐

默认图片已居中。手动控制对齐：

```mdx
<!-- 居中（默认，无需额外设置） -->
<img src="./photo.png" alt="照片" />

<!-- 左对齐 -->
<img src="./photo.png" alt="照片" style="display:block; margin:1rem 0;" />

<!-- 右对齐 -->
<img src="./photo.png" alt="照片" style="display:block; margin:1rem 0 1rem auto;" />
```

多图并排（使用 flex 容器）：

```mdx
<div style="display:flex; gap:1rem; justify-content:center;">
  <img src="./a.png" alt="图A" style="width:48%;" />
  <img src="./b.png" alt="图B" style="width:48%;" />
</div>
```

---

## 6. 图片容器 + 说明文字

使用 `<figure>` 和 `<figcaption>` 添加图片标题：

```mdx
<figure>
  <img src="./benchmark.png" alt="性能对比" style="width:100%;" />
  <figcaption style="text-align:center; font-size:0.75rem; color:var(--text-tertiary); margin-top:0.5rem;">
    图 1：Redis vs Memcached 吞吐量对比（QPS）
  </figcaption>
</figure>
```

带边框的图片容器：

```mdx
<figure style="border:1px solid var(--border); padding:0.5rem; text-align:center;">
  <img src="./screenshot.png" alt="截图" style="width:100%;" />
  <figcaption style="font-size:0.75rem; color:var(--text-tertiary); margin-top:0.5rem;">
    终端输出截图
  </figcaption>
</figure>
```

---

### 多图并排画廊：:::gallery 指令

站点内置了 `:::gallery` 容器指令（实现见 `src/lib/figure.ts`），用于一行/一段内并排多张图片，并自动生成 `<figure>` / `<figcaption>` 语义化 HTML。`.md` 和 `.mdx` 文章均可使用。

**单行多图并排**（同一行的图片自动等宽并排）：

```mdx
:::gallery
![终端截图](./terminal.png) ![监控面板](./dashboard.png)
:::
```

**逐图 figcaption**：图片的 alt 文字非空时，自动渲染为该图的 `<figcaption>`：

```mdx
:::gallery
![图 1：写入吞吐](./write.png) ![图 2：读取吞吐](./read.png)
:::
```

**整体 figcaption**：在指令名后用 `[...]` 标注，渲染为整个画廊底部的说明：

```mdx
:::gallery[图 3：Redis 与 Memcached 基准测试结果对比]
![写入吞吐](./write.png) ![读取吞吐](./read.png)
:::
```

**多行画廊**：容器内每个段落成为独立的一行（flex 布局，窄屏自动换行）：

```mdx
:::gallery[部署流程截图]
![步骤 1](./step1.png) ![步骤 2](./step2.png)

![步骤 3](./step3.png)
:::
```

渲染后的 HTML 结构：

```html
<figure class="gallery">
  <div class="gallery-row">
    <figure class="gallery-item"><img ...><figcaption>...</figcaption></figure>
    <figure class="gallery-item"><img ...><figcaption>...</figcaption></figure>
  </div>
  <figcaption class="gallery-caption">整体说明</figcaption>
</figure>
```

> **提示**：alt 留空（`![](x.png)`）则该图不生成 figcaption，仅参与并排。

---

## 7. 响应式图片（Retina）

使用 `<img>` 的 `srcset` 属性为不同分辨率提供不同图片：

```mdx
<img
  src="./chart.png"
  srcset="./chart.png 1x, ./chart@2x.png 2x"
  alt="图表"
  style="width:100%; max-width:600px;"
/>
```

使用 `<picture>` 元素按屏幕宽度切换图片：

```mdx
<picture>
  <source srcset="./hero-wide.jpg" media="(min-width: 768px)" />
  <img src="./hero-mobile.jpg" alt="头图" style="width:100%;" />
</picture>
```

---

## 8. 实用 CSS 类速查

以下类名可直接在 MDX 中使用（项目全局 CSS 已内置 `.img-placeholder`）：

```mdx
<!-- 占位符（图片未准备好时使用） -->
<div class="img-placeholder">架构图（待补充）</div>
```

如需更多内置样式，可在 `src/styles/global.css` 中添加：

```css
/* 圆角图片 */
.img-rounded { border-radius: 8px; }

/* 阴影图片 */
.img-shadow { box-shadow: 0 2px 12px rgba(0,0,0,0.1); }

/* 小图（缩略图级别） */
.img-sm { width: 200px; }

/* 中图 */
.img-md { width: 400px; }

/* 大图（正文全宽） */
.img-lg { width: 100%; max-width: 760px; }
```

添加后在 MDX 中使用：

```mdx
<img class="img-shadow img-md" src="./screenshot.png" alt="截图" />
```

---

## 9. 实际案例：技术博客插图

以下案例假设图片放在以文章 slug 命名的子目录中（如 `2026-05-15-post-slug/`）。

### 案例 1：终端命令截图

```mdx
<figure>
  <img
    src="./2026-05-15-post-slug/htop-output.png"
    alt="htop 命令输出"
    style="width:100%; max-width:700px; border:1px solid var(--border); border-radius:4px;"
  />
  <figcaption style="text-align:center; font-size:0.75rem; color:var(--text-tertiary); margin-top:0.5rem;">
    htop 显示系统负载：CPU 占用 45%，内存占用 3.2GB / 8GB
  </figcaption>
</figure>
```

### 案例 2：架构示意图（SVG）

```mdx
<img
  src="./2026-05-15-post-slug/architecture.svg"
  alt="系统架构图"
  style="width:90%; max-width:700px;"
/>
```

### 案例 3：数据图表截图 + 对比

```mdx
<div style="display:flex; gap:1rem; flex-wrap:wrap; justify-content:center;">
  <figure style="flex:1; min-width:250px;">
    <img src="./2026-05-15-post-slug/before-optimization.png" alt="优化前" style="width:100%;" />
    <figcaption style="text-align:center; font-size:0.75rem; color:var(--text-tertiary);">优化前：P99 = 320ms</figcaption>
  </figure>
  <figure style="flex:1; min-width:250px;">
    <img src="./2026-05-15-post-slug/after-optimization.png" alt="优化后" style="width:100%;" />
    <figcaption style="text-align:center; font-size:0.75rem; color:var(--text-tertiary);">优化后：P99 = 12ms</figcaption>
  </figure>
</div>
```

### 案例 4：代码片段截图（带圆角阴影）

```mdx
<img
  src="./2026-05-15-post-slug/code-snippet.png"
  alt="Rust 代码片段"
  style="width:100%; max-width:650px; border-radius:6px; box-shadow:0 2px 8px rgba(0,0,0,0.12);"
/>
```

---

## 语法速查表

| 场景 | 语法 | 说明 |
|---|---|---|
| 基础图片 | `![alt](./url)` | Markdown，默认居中 |
| 固定宽度 | `<img width="600" />` | 像素值，高度自适应 |
| 百分比宽度 | `<img style="width:80%" />` | 响应式，推荐 |
| 最大宽度 | `<img style="max-width:600px" />` | 桌面端不超出 |
| 圆角阴影 | `<img style="border-radius:6px;box-shadow:..." />` | 美化截图 |
| 图片+标题 | `<figure><img/><figcaption>文字</figcaption></figure>` | 语义化 |
| 多图并排 | `<div style="display:flex"><img/><img/></div>` | 对比展示 |
| Retina | `srcset="./url 1x, ./url@2x 2x"` | 高清屏 |
| 占位符 | `<div class="img-placeholder">说明</div>` | 暂缺图片 |
