# 算法伪代码（Pseudocode）

博客正文支持以学术排版风格展示算法伪代码：带编号的标题（Algorithm 1 …）、三线表式边框、粗体关键字、行号、作用域竖线、行内数学公式（KaTeX 渲染），效果与 LaTeX 排版的论文一致。

实现基于 [pseudocode.js](https://github.com/SaswatPadhi/pseudocode.js)，语法为 **algorithmicx**（`\begin{algorithmic}` 环境，CLRS《算法导论》风格）。**不支持 algorithm2e 的命令**（`\KwIn`、`\While{...}{...}` 等），两者的对照写法见[第 4 节](#4-algorithm2e-对照表)。

---

## 目录

1. [快速开始](#1-快速开始)
2. [渲染选项（fence meta）](#2-渲染选项fence-meta)
3. [支持的命令](#3-支持的命令)
4. [algorithm2e 对照表](#4-algorithm2e-对照表)
5. [数学公式](#5-数学公式)
6. [工作原理与回退](#6-工作原理与回退)
7. [打印](#7-打印)

---

## 1. 快速开始

在 Markdown 中使用 `algorithm` 代码块（别名 `pseudocode`、`pseudo`）：

````markdown
```algorithm lineNumber scopeLines
\begin{algorithm}
\caption{Euclid's algorithm for $\gcd(a, b)$}
\begin{algorithmic}
\REQUIRE Two integers $a \geq b \geq 0$
\ENSURE $\gcd(a, b)$
\WHILE{$b \neq 0$}
  \STATE $r \leftarrow a \bmod b$
  \STATE $a \leftarrow b$ \COMMENT{shift the pair}
  \STATE $b \leftarrow r$
\ENDWHILE
\RETURN $a$
\end{algorithmic}
\end{algorithm}
```
````

渲染效果：标题行 "Algorithm 1 Euclid's algorithm for gcd(a,b)"（小型大写字母 + 粗上下边框），`Require:`/`Ensure:` 加粗，`while ... do ... end while` 块带行号和左侧竖线，注释显示为灰色 `// shift the pair`，数学符号由 KaTeX 排版。

要点：

- 必须有 `\begin{algorithmic}...\end{algorithmic}` 包裹；需要标题时最外层再套 `\begin{algorithm}\caption{...}...\end{algorithm}`
- **注意**：`\begin{algorithm}` 后**不要写** `[H]` 等位置参数（解析器不支持）
- 普通代码块（```python 等）不受影响，可混用

## 2. 渲染选项（fence meta）

在 ```` ```algorithm ```` 后空格分隔添加：

| 选项 | 效果 | algorithm2e 对应 |
|------|------|------------------|
| `lineNumber` | 左侧显示行号 | `\LinesNumbered` |
| `scopeLines` | 语句块左侧显示竖线 | `\SetAlgoLined` |
| `noEnd` | 隐藏块结尾的 `end ...` 关键字 | `\SetAlgoNoEnd` |

例：```` ```algorithm lineNumber ```` 只开行号。不写任何选项则三者默认关闭。

## 3. 支持的命令

### 3.1 环境与声明

| 命令 | 说明 |
|------|------|
| `\begin{algorithmic}...\end{algorithmic}` | 必需的主体环境 |
| `\begin{algorithm}\caption{...}...\end{algorithm}` | 浮动包装，显示编号标题 |
| `\REQUIRE ...` | 前置条件（显示 **Require:**） |
| `\ENSURE ...` | 后置条件（显示 **Ensure:**） |
| `\INPUT ...` / `\OUTPUT ...` | 输入 / 输出 |

### 3.2 语句与控制结构

| 命令 | 说明 |
|------|------|
| `\STATE ...` | 普通语句 |
| `\RETURN ...` / `\PRINT ...` | 返回 / 打印 |
| `\IF{c} ... \ELIF{c} ... \ELSE ... \ENDIF` | 条件分支 |
| `\FOR{c}...\ENDFOR` / `\FORALL{c}...\ENDFOR` | 循环 |
| `\WHILE{c}...\ENDWHILE` / `\LOOP...\ENDLOOP` / `\REPEAT...\UNTIL{c}` | 循环 |
| `\PROCEDURE{Name}{args}...\ENDPROCEDURE` | 过程定义 |
| `\FUNCTION{Name}{args}...\ENDFUNCTION` | 函数定义 |
| `\CALL{Name}{args}` | 调用（Name 显示为小型大写） |
| `\COMMENT{...}` | 行尾注释（默认渲染为 `// ...`，灰色） |
| `% ...` | 源码注释行，不输出 |

### 3.3 内置符号

`\AND` `\OR` `\XOR` `\NOT` `\TO` `\DOWNTO` `\TRUE` `\FALSE` `\BREAK` `\CONTINUE`

## 4. algorithm2e 对照表

习惯 algorithm2e 写法的作者按下表转换：

| algorithm2e | 本站（algorithmicx） |
|-------------|----------------------|
| `\KwIn{...}` / `\KwData{...}` | `\INPUT ...` / `\REQUIRE ...` |
| `\KwOut{...}` / `\KwResult{...}` | `\OUTPUT ...` / `\ENSURE ...` |
| `\If{c}{...}` | `\IF{c} ... \ENDIF` |
| `\uIf{c}{...}`（无 end） | `\IF{c} ... \ENDIF` + meta `noEnd` |
| `\ElseIf{c}{...}` / `\Else{...}` | `\ELIF{c}` / `\ELSE` |
| `\For{c}{...}` / `\ForAll{c}{...}` | `\FOR{c}...\ENDFOR` / `\FORALL{c}...\ENDFOR` |
| `\While{c}{...}` | `\WHILE{c}...\ENDWHILE` |
| `\Repeat{...}{c}` | `\REPEAT...\UNTIL{c}` |
| `\Return x` | `\RETURN x` |
| `\tcp*{...}` | `\COMMENT{...}` |
| `\SetAlgoLined` | fence meta `scopeLines` |
| `\LinesNumbered` | fence meta `lineNumber` |
| `\SetAlgoNoEnd` | fence meta `noEnd` |
| `\caption{...}` | `\caption{...}`（相同） |
| `\begin{algorithm}[H]` | `\begin{algorithm}`（去掉 `[H]`） |

## 5. 数学公式

任意参数/语句内用 `$...$` 书写数学，由 KaTeX 排版，与正文公式渲染效果一致：

```tex
\STATE $x \leftarrow \arg\min_i f(x_i)$
\ENSURE $\sum_{i=1}^{n} x_i = 1$
```

## 6. 工作原理与回退

- 构建时：`remarkPseudocode`（`src/lib/pseudocode.ts`）把 ```` ```algorithm ```` 围栏转成 `<pre class="pseudo">`，内容为转义后的 LaTeX 源码（meta 选项转为 `data-*` 属性）
- 浏览时：文章页脚本检测到 `.pseudo` 块才动态加载 `/assets/pseudo/pseudocode.min.js`（由 `scripts/cache-assets.js` 从 npm 包缓存，经典 script 标签加载）并等待 KaTeX 就绪后渲染；无算法块的文章不产生任何额外请求
- **回退**：禁用 JS、CDN 不可用或源码解析失败时，代码块以普通代码块形式显示 LaTeX 源码，不会空白或报错
- 主题：渲染结果是纯 HTML + CSS，深浅色主题通过 CSS 变量自动适配，无需像 mermaid 那样重绘

## 7. 打印

伪代码随打印样式输出为论文风格：黑色三线边框、衬线字体、无背景色；过宽的算法在 PDF 中完整输出不裁剪（`overflow: visible`）。
