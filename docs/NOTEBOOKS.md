# Jupyter Notebook 阅读页（.ipynb）

博客可以直接把被正文引用的 Jupyter Notebook 渲染成静态阅读页，无需 Python、Jupyter 服务或外部 nbviewer 实例。

实现使用 [notebookjs](https://github.com/jsvine/notebookjs)：构建时解析 `.ipynb`，将 Markdown、代码和已有输出转换为经过清理的 HTML。阅读页复用站点的主题、语言开关和 KaTeX。

## 基本用法

假设文章为 `src/content/blog/my-analysis.md`，将 Notebook 放入同名资源目录：

```text
src/content/blog/
├── my-analysis.md
└── my-analysis/
    └── analysis.ipynb
```

在正文中使用普通附件链接：

```markdown
[the notebook](analysis.ipynb)
```

构建后：

- 正文链接在新标签页打开 `/share/notebook/my-analysis/share/analysis.ipynb`
- 页面直接显示 Notebook 内容，而不是原始 JSON
- 原始文件仍由 `/my-analysis/share/analysis.ipynb` 提供，响应保留下载语义
- 阅读页不显示博客菜单或页脚，以免从 standalone 分享内容进入主站；主题和语言按钮仍保留

分享目录中的文章同样适用：

```text
src/content/blog/share/
├── my-note.md
└── my-note/
    └── analysis.ipynb
```

正文写法不变，系统会自动处理源目录与公开 URL 的对应关系。

## 支持的内容

- Markdown 单元格：标题、列表、粗体、链接等
- Raw 单元格与代码单元格
- 执行计数，显示为 `In [n]` / `Out [n]`
- `stdout` / `stderr`、文本结果和错误 traceback
- 已有的 PNG / JPEG / SVG 图片输出
- 文本 Markdown、HTML 和 LaTeX 输出
- Markdown 中常见的 `$...$` 与 `$$...$$` 数学表达式，由页面现有 KaTeX 渲染

Notebook **不会在构建时执行**。只展示文件中已经保存的代码和输出；需要更新结果时，请先在 Jupyter 中运行并保存 `.ipynb`。

## 安全与限制

- notebookjs 使用 DOMPurify 清理 Notebook 的 Markdown、HTML 和 SVG 输出。
- **DOMPurify 清理不是完整沙箱**：内联样式、表单或 SVG 样式仍可能保留，可信 Notebook 也可能包含影响页面布局的 CSS。请只发布来源可信的 Notebook；不要把它当作运行不可信文件的隔离环境。
- `application/javascript` 输出会被移除；若存在文本替代结果则显示文本，否则显示禁用提示。
- 不执行 Notebook 中的 JavaScript，不启用交互式 Jupyter 控件。
- Plotly、ipywidgets 等依赖运行时 JavaScript 的交互输出不会保持交互；建议同时在 Notebook 中保存静态图片或文本结果。
- 非法 JSON、缺少单元格或无法渲染的 Notebook 会使构建失败，并显示文件名。

## 与白名单和草稿的关系

Notebook 沿用附件的现有安全规则：

1. 只有被非草稿文章正文实际引用的 `.ipynb` 才生成阅读页和原始附件路由。
2. 仅把文件放进资源目录但没有引用，不会公开该文件。
3. 草稿文章的 Notebook 不会生成任何路由。
4. 不同文件若争用同一个附件 URL，仍按现有冲突规则阻止构建。
5. 阅读页位于 `/share/` 下，因此默认 share 域名规则自动放行；自定义 `share.paths` 时需保留 `/share/`。

## 实现方案选择

- **nbconvert**：功能完整，但要求构建环境安装 Python/Jupyter，不符合当前纯 Node.js 的构建与 Docker 镜像。
- **nbviewer**：适合渲染已经公开托管的外部 Notebook，不适合直接读取本站内容目录中的文件。
- **notebookjs**：可在 Node.js 构建期直接解析和渲染，并自带 HTML 清理，因此作为当前实现。

阅读页在 `src/pages/share/notebook/[...path].astro` 中强制 `prerender = true`，即使使用 SSR 构建也在构建期生成，运行时不依赖 notebookjs 或 JSDOM。两个原始附件端点同样显式预渲染，确保 SSR 请求能够取得白名单提供的文件路径并正常下载。
