# 学术引用与参考文献 (BibTeX Citations)

本项目支持在 Markdown 文章中使用 BibTeX 格式的学术引用，行内引用以**作者-年份**格式显示，文末参考文献按出现顺序自动添加**数字编号** `[1]`, `[2]`...。点击正文中的引用可跳转到尾部参考文献，对应条目会高亮闪烁。

---

## 目录

1. [快速开始](#1-快速开始)
2. [引用语法](#2-引用语法)
3. [交互功能](#3-交互功能)
4. [管理参考文献](#4-管理参考文献)
5. [BibTeX 条目格式](#5-bibtex-条目格式)
6. [常见问题](#6-常见问题)

---

## 1. 快速开始

在 Markdown 文章中使用引用只需两步：

**步骤一**：准备参考文献文件

项目的引用系统支持**三层级联**的参考文献存放方式，按优先级从高到低依次为：

1. **每篇文章专属** `src/content/blog/{post-slug}/references.bib` — 仅该文章使用的引用
2. **博客级别** `src/content/blog/references.bib` — 多篇文章共享的引用
3. **全局托底** `src/data/references.bib` — 所有文章通用的引用

三个层级会按优先级自动合并：当同一 citekey 在多个层级中都存在时，优先级高的层级覆盖低的。推荐将通用引用放入全局文件，特定引用放入文章专属文件。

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

**步骤二**：在文章中引用

```mdx
分布式系统中的事件排序问题最早由 Lamport 提出 [@lamport1978time]。
```

构建后渲染为：

> 分布式系统中的事件排序问题最早由 Lamport 提出 (Lamport, 1978)

点击 `(Lamport, 1978)` 可以跳转到文末参考文献列表，对应条目会背景高亮闪烁。

---

## 2. 引用语法

引用编号按**首次出现顺序**自动分配。同一文献多次引用使用相同编号。

| 语法 | 含义 | 渲染结果 |
|---|---|---|
| `[@citekey]` | 括号引用 | `(Author, Year)` |
| `@citekey` | 文内引用（带作者名） | `Author (Year)` |
| `[-@citekey]` | 仅显示年份 | `(Year)` |
| `[@key1; @key2]` | 多篇引用 | `(Author1, Year1; Author2, Year2)` |
| `\@` | 转义：字面量 `@`，不触发引用 | `@` |

### 转义字面量 `@`

在正文中需要输入普通的 `@` 符号（如邮箱、用户名、handle 等）且不希望被解析为引用时，使用反斜杠转义：

```mdx
联系我 \@someone，或发邮件到 example\@mail.com。
```

渲染为：

> 联系我 @someone，或发邮件到 example@mail.com。

只有 `@` 后面的单词恰好是某个 citekey 时才可能发生误解析，但养成转义习惯可以避免一切意外。代码块/行内代码中的 `@` 本来就不会被解析，无需转义。

### 括号引用

```mdx
根据近年来的研究 [@vaswani2017attention]，Transformer 架构在 NLP 领域取得了突破性进展。
```

渲染为：

> 根据近年来的研究 (Vaswani et al., 2017)，Transformer 架构在 NLP 领域取得了突破性进展。

---

### 文内引用（带作者名）

```mdx
@dean2008mapreduce 提出了 MapReduce 编程模型。
```

渲染为：

> Dean & Ghemawat (2008) 提出了 MapReduce 编程模型。

---

### 仅显示年份

```mdx
Lamport 的经典论文 [-@lamport1978time] 奠定了分布式系统理论基础。
```

渲染为：

> Lamport 的经典论文 (1978) 奠定了分布式系统理论基础。

---

### 多篇引用

```mdx
多项研究 [@shannon1948mathematical; @knuth1997art] 为计算机科学奠定了重要基础。
```

渲染为：

> 多项研究 (Shannon, 1948; Knuth, 1997) 为计算机科学奠定了重要基础。

每个作者-年份都是独立的超链接，点击可跳转到对应的参考文献条目。

---

## 3. 交互功能

### 点击跳转

文中的每个引用编号 `[1]` 都是一个超链接，点击后页面会平滑滚动到文末对应的参考文献条目。

### 高亮闪烁

跳转后，目标参考文献条目会有一个**黄色背景渐隐动画**（约 2 秒），用于视觉标识被引用的文献。该动画在浅色和暗色主题下均有适配。

### 实验细节

如果你通过浏览器地址栏直接访问 `#ref-lamport1978time` 这样的锚点，页面加载后也会自动触发高亮动画。

---

## 4. 管理参考文献

参考文献采用**三级级联**存放方式，按优先级从高到低依次为：

### 三级级联结构

| 优先级 | 层级 | 存放位置 |
|--------|------|----------|
| 最高 | 每篇文章专属 | `src/content/blog/{post-slug}/references.bib` |
| 中 | 博客级别 | `src/content/blog/references.bib` |
| 低（托底） | 全局 | `src/data/references.bib` |

三个层级在构建时自动合并：当同一 citekey 在多个层级中都存在时，**高优先级覆盖低优先级**。推荐将通用引用（如经典教科书、广泛引用的论文）放入全局文件，特定主题引用放入博客级别，文章独有引用放入文章专属文件。

### 添加新条目

根据引用所属范围选择对应文件：

1. **文章专属引用** (仅此文章使用) — `src/content/blog/{文章slug}/references.bib`
2. **博客共享引用** (多篇文章使用) — `src/content/blog/references.bib`
3. **全局通用引用** (整个站点使用) — `src/data/references.bib`

在各文件中添加 BibTeX 条目（可从 Google Scholar、DBLP、ACM DL 等处导出），记住 `@article{citekey,` 中的 `citekey`，这是你在文章中引用时使用的标识符。

### 支持条目类型

- `@article` — 期刊文章
- `@book` — 书籍
- `@inproceedings` — 会议论文
- `@misc` — 其他

### citekey 命名建议

- 使用 `作者姓氏+年份+关键词` 格式：`lamport1978time`
- 全部小写，使用连字符或数字连接
- 确保每个 citekey 唯一

### Git 子模块注意事项

> `src/content/blog/` 是一个 git 子模块。修改其中的 `.bib` 文件（包括文章专属和博客级别）时，需要先在子模块仓库中提交变更，再在父仓库中更新子模块指针。具体流程：

```bash
# 1. 在子模块中提交变更
cd src/content/blog
git add references.bib posts/my-post/references.bib
git commit -m "update references"
git push

# 2. 回到父仓库更新子模块指针
cd ../..
git add src/content/blog
git commit -m "chore(deps): update blog submodule reference"
git push
```

全局文件 `src/data/references.bib` 不受子模块影响，可直接在父仓库中修改提交。

---

## 5. BibTeX 条目格式

### 期刊文章 (`@article`)

```bibtex
@article{shannon1948mathematical,
  title     = {A Mathematical Theory of Communication},
  author    = {Shannon, Claude E.},
  journal   = {Bell System Technical Journal},
  volume    = {27},
  number    = {3},
  pages     = {379--423},
  year      = {1948},
  url       = {https://ieeexplore.ieee.org/document/6773024}
}
```

### 书籍 (`@book`)

```bibtex
@book{tanenbaum2007distributed,
  title     = {Distributed Systems: Principles and Paradigms},
  author    = {Tanenbaum, Andrew S. and Van Steen, Maarten},
  year      = {2007},
  publisher = {Pearson Prentice Hall},
  edition   = {2nd}
}
```

### 会议论文 (`@inproceedings`)

```bibtex
@inproceedings{vaswani2017attention,
  title     = {Attention Is All You Need},
  author    = {Vaswani, Ashish and Shazeer, Noam and Parmar, Niki and Uszkoreit, Jakob and Jones, Llion and Gomez, Aidan N. and Kaiser, Lukasz and Polosukhin, Illia},
  booktitle = {Advances in Neural Information Processing Systems},
  volume    = {30},
  year      = {2017}
}
```

### 字段说明

| 字段 | 说明 | 必需 |
|---|---|---|
| `author` | 作者，格式 `LastName, FirstName`，多作者用 `and` 分隔 | 是 |
| `title` | 标题 | 是 |
| `year` | 年份 | 是 |
| `journal` | 期刊名（`@article`） | 期刊 |
| `booktitle` | 会议/书名（`@inproceedings`） | 会议 |
| `publisher` | 出版社（`@book`） | 书籍 |
| `volume` | 卷号 | 否 |
| `number` | 期号 | 否 |
| `pages` | 页码 | 否 |
| `edition` | 版次 | 否 |
| `url` | 论文原文链接 | 否 |

当 `url` 字段存在时，参考文献列表中的标题会自动渲染为可点击的超链接（新标签页打开）。

---

## 6. 常见问题

### Q: 如何从 Google Scholar 导出 BibTeX？

1. 在 Google Scholar 搜索目标论文
2. 点击搜索结果下方的 **"Cite"**（引用）链接
3. 在弹出的窗口中点击 **BibTeX**
4. 复制内容到 `src/data/references.bib`

### Q: 引用不显示或显示原始 `[@citekey]`？

检查 citekey 是否与 `.bib` 文件中的条目完全一致（不区分大小写）。确认 citekey 存在于以下三个位置之一（按优先级从高到低）：

1. `src/content/blog/{文章slug}/references.bib` — 文章专属
2. `src/content/blog/references.bib` — 博客级别
3. `src/data/references.bib` — 全局托底

如果同一 citekey 在多个文件中存在但内容不同，检查高优先级文件中的条目是否完整正确。

### Q: 引用编号是如何分配的？

按在文章正文中**首次出现**的顺序分配，从 `[1]` 开始。同一文献多次引用使用同一个编号。

### Q: 正文中的 `@` 符号被误解析为引用怎么办？

在 `@` 前加反斜杠转义：`\@someone` 会渲染为字面量 `@someone`，不会触发引用解析。实现上，转义检测发生在 Markdown 解析阶段（remark），被转义的 `@` 会被替换为哨兵字符，引用处理（rehype）完成后再还原，因此对 `\@` 后的内容是否恰好是 citekey 都免疫。

### Q: 如何添加论文的外部链接？

在 BibTeX 条目中添加 `url` 字段即可，参考文献标题会自动变为可点击的超链接。

### Q: 中文文章能否使用？

完全支持。BibTeX 条目的 `author`、`title` 等字段可以使用中文。

### Q: 可以自定义引用格式吗？

可以修改 `src/lib/citation.ts` 中的 `formatCitationLink` 和 `formatBibEntry` 函数。

### Q: 点击引用没有高亮效果？

确保 JavaScript 未被浏览器禁用。高亮效果依赖页面内联脚本实现。
