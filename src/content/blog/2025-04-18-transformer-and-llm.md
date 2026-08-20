---
title: "杂谈：Transformer 与 LLM"
date: 2025-04-18
tag: "tech"
excerpt: "一些关于 Transformer 和语言模型的技术整理"
lang: zh
showToc: true
status: publish
---

_本文未经许可，不得转载_

## 概述

---

## 1. Transformer 架构

Transformer [@NIPS2017_3f5ee243] 的核心目标就是解决 RNN 和 LSTM 在序列特征学习过程中无法捕捉长距离依赖，以及无法并行计算的问题。Transformer 通过使用 Attention 解决了并行学习序列信息的问题，通过位置编码的方式解决了 Attention 相较于 RNN、LSTM 本身无法学习到序列中 token 位置信息的问题。通过多层堆叠和残差连接实现深度学习能力，以及通过拆分注意力机制为多头的方式让模型能够在多个不同的表示子空间中并行地关注不同位置的信息。

### 1.1 原始论文
[@NIPS2017_3f5ee243] 提出的 Encoder-Decoder 架构主要用于翻译任务。

具体的，Encoder 由 6 个相同的层堆叠而成，输入序列经过词嵌入和位置编码后逐层通过。其中每一层结构相同，包含一个 Self-Attention 与 FFN，每个子层外都包裹了残差连接和层归一化 [@He2015]。

Decoder 采用类似的结构，但是在 Attention 机制上存在一些区别。在 Decoder 中存在两种 Attention 机制，分别是交叉注意力机制（cross attention，aka encoder-decoder attention），用于接收来自 Encoder 的上下文输入，以及 Masked Multi-Head Attention，用于生成已输出序列的上下文表示，最终通过自回归的方式生成目标序列。Decoder 也是 6 层架构，每一层包含一个带因果掩码的（Masked）Multi-Head Attention、一个 Cross-Attention，以及一个 FFN。最终通过一个线性变换和 Softmax 将输出转化为概率分布。

简单来讲，[@NIPS2017_3f5ee243] 中的架构就是用于自然语言翻译任务的一种结构，可以类比我们人类翻译语言的过程中，Encoder 通过学习原始语言的句子含义、结构、语法、语气等等语义信息，生成原始语言的语义上下文表示，然后通过 Decoder 对原始语言的上下文表示进行处理，生成目标语言。语言的序列信息由位置编码提供，语义信息则由 Encoder 和 Decoder 的注意力机制和 FFN 产生。

:::gallery
![Encoder-Decoder 架构](transformer_encoder-decoder.svg)
:::

Transformer 自 [@NIPS2017_3f5ee243] 后，研究员们很快发现 Encoder 和 Decoder 并非必须绑定，而是可以解耦，根据不同的任务特性对结构进行修改，因此发展出来了三条主流的架构路线，分别是：Encoder-Only、Encoder-Decoder、Decoder-Only。

### 1.2 Encoder-Only

Encoder-Only 结构的代表作就是 Google 的 BERT [@devlin2019bertpretrainingdeepbidirectional] 了，以及 RoBERTa [@liu2019robertarobustlyoptimizedbert]，其只保留了原始 Transformer 的 Encoder，完全砍掉了 Decoder 以及 Decoder 的交叉注意力。Encoder 是用来理解信息的，因此 BERT 模型本身不用于生成类任务，而是专门用于对信息的“理解”，如用于分类任务。BERT 通过 Masked Language Model，通过随机遮住一些 token，让模型预测被遮住的词来预训练，来获得对语言的双向理解能力。

### 1.3 Encoder-Decoder

Encoder-Decoder 保留了 [@NIPS2017_3f5ee243] 的完整架构，代表作是 Google 的 T5 [@2020t5]、Facebook 的 BART [@lewis2019bartdenoisingsequencetosequencepretraining]。由于它保留了 Encoder 对输入序列的理解能力，也保留了 Decoder 用于生成序列，因此主要用于序列转换任务（Sequence-to-Sequence），如翻译任务或者是内容摘要。

### 1.4 Decoder-Only

Decoder-Only 是当前 GPT 系列模型的主要架构，值保留了 Decoder，用于序列生成，采用自回归的方式预测下一个 token，结构简单优雅，容易训练。

> **TODO**: 后面我想单独针对 LlaMA 模型进行研究来分析 Decoder-Only 架构的实现。

---

## 2. Attention

注意力机制 [@bahdanau2016neuralmachinetranslationjointly; @NIPS2017_3f5ee243] 允许序列中的每个词在计算表示时关注序列中的其他词，并根据相关性对这些词的信息加权汇总，从而直接建模任意距离的词与词之间的依赖关系。  

它的计算就像是在一个字典中进行检索：读者拿着待查的词（Query）去翻阅字典索引（Key），找到对应词的释义（Value）。[@NIPS2017_3f5ee243] 中的 Attention 有三种，三者的计算本质流程是一样的，但是输入各不相同，对应着不同的查询语义。具体而言，输入会经过三种线性变换，分别得到查询矩阵 Q、键矩阵 K、值矩阵 V。[@NIPS2017_3f5ee243] 提出缩放点积注意力（Scaled Dot-Product Attention）会按照如下公式进行计算：

$$
\text{Attention}(Q, K, V) = \text{softmax}(\frac{QK^\top}{\sqrt{d_k}})V
$$

其中，$QK^\top$ 会计算所有查询和键之间的相似度得分，然后除以 $\sqrt{d_k}$ 进行缩放，缩放的目的主要是防止模型维度过高导致的相似度得分方差过大，这会进一步影响 softmax，引起梯度消失。缩放后，使用 softmax 对得分进行归一化处理，最后同 $V$ 作矩阵运算，即进行加权求和得到结果输出。

在 [@NIPS2017_3f5ee243] 的 Encoder-Decoder 中有三种注意力机制，三种机制的计算实际上完全相同，区别在于输入上，Q、K、V 的计算有所不同，且掩码机制也不一样。这三种机制对应着三种不同的语义。

1. **编码器自注意力机制**将用户输入的序列嵌入用于计算 Q、K、V。其主要用于模型对输入序列词间上下文的理解。
2. **编码器-解码器注意力机制**会将编码器计算得到的输出作为 K、V 的输入，将解码器掩码自注意力子层的输出作为 Q 的输入，计算 Q、K、V。其语义是使用解码器的输出对用户输入的语义信息进行查询，以预测下一个词。
3. **解码器掩码自注意力机制**的 Q、K、V 输入都由上一轮解码器自回归输出得来，分别对它们做投影，并且通过掩码机制防止模型关注每个输出后面的内容，以提高模型的泛化能力，保证模型自回归的因果性。因此这个注意力也叫因果注意力机制（Causal Attention）。

虽然注意力有三种，但是它们的计算实际上是相同的，只是输入不同。因此，我们可以对 Attention 进行一个基类定义如下：

```python
from torch import nn
from abc import ABC, abstractmethod

class Attention(nn.Module, ABC):

    def __init__(self,
                 d_model: int,
                 d_k: int,
                 d_v: int,
                 n_heads: int = 1,
                 p: float = .0
                 ):
        """Abstract method of Attention"""

        super().__init__()
        self.d_model = d_model
        self.d_k = d_k
        self.d_v = d_v
        self.n_heads = n_heads

        self.w_q = nn.Linear(d_model, d_k * n_heads)
        self.w_k = nn.Linear(d_model, d_k * n_heads)
        self.w_v = nn.Linear(d_model, d_v * n_heads)
        self.w_out = nn.Linear(d_v * n_heads, d_model)

        self.dropout = nn.Dropout(p)

        # Initialization
        nn.init.kaiming_normal_(self.w_q.weight)
        nn.init.kaiming_normal_(self.w_k.weight)
        nn.init.kaiming_normal_(self.w_v.weight)
        nn.init.kaiming_normal_(self.w_out.weight)

    @abstractmethod 
    def forward(self, *args, **kwargs) -> torch.Tensor:
        ...


    @abstractmethod
    def gen_mask(self, *args, **kwargs) -> torch.Tensor:
        ...
```

其中，我们对模型的输入特征维度定义为 `d_model`，`d_k` 是 Query/Key 的投影矩阵维度，`d_v` 是 Value 的投影矩阵维度。`n_heads` 是多头注意力的头数，如果不考虑多头，我们定义为 1。对投影矩阵的初始化使用 He Initialization [@he2015delvingdeeprectifierssurpassing]。

对于不同的 Attention 机制，我们可以沿用这一套初始化方式，只需对前向传播和掩码方式进行修改即可。

### 2.1 注意力机制


假设我们有一个长度为 $N$ 的序列 $X \in \mathbb{R} ^ {N \times d_\text{model}}$ ，输入嵌入维度是 $d_\text{model}$，要计算注意力分数并对 Value 进行加权求和，计算流程是怎样的？

#### 2.1.1 线性投影计算 Q、K、V
以 Self-Attention 为例子进行分析。对于 Self-Attention，输入是一个 token 序列，我们需要学习的就是输入序列中各个词语之间的相互关注的信息，最后得到的也是输入序列上各个词的一个值的权重。因此，要计算 Q、K、V，需要对输入 $X$ 进行三次投影分别得到。

$$
Q = X W_Q, \quad K = X W_K, \quad V = X W_V
$$

其中 $W_Q$、$W_K$、$W_V$ 分别是 Q、K、V 的投影矩阵，$W_Q$ 和 $W_K$ 的投影维度相同：$W_Q, W_K \in \mathbb{R}^{d_\text{model} \times d_k}$ ，$W_V \in \mathbb{R}^{d_\text{model} \times d_v}$。每个 token 之所以要进行三次线性投影，而不是使用它本身，是因为需要对输入的角色进行解耦。$Q$ 表示 token 需要什么信息，$K$ 表示 token 能够提供什么信息，$V$ 表示 token 实际携带什么信息。三个独立的投影矩阵让模型有足够的自由度去学习不同的映射。

#### 2.1.2 计算注意力分数

获取 Q、K、V 后，计算 Q、K 内积获取查询和键之间的关联性，这个关联性称之为原始注意力分数 $S$ 。

$$
S = QK^\top
$$

其中 $S \in \mathbb{R}^{N \times N}$，对于任意 $S_{ij}$ 表示第 $i$ 个 token 对于第 $j$ 个 token 的关注程度。

#### 2.1.3 缩放

如果模型的维数过大，则会导致在计算原始分数的过程中方差过大，这会带来的一个问题是 softmax 计算得到的值之间的差值过大，部分值近乎为零，这在训练过程中会导致梯度消失。因此，有必要对计算得到的原始注意力分数除以 $\sqrt{d_k}$ 进行缩放，将方差拉回到 1 的附近，让 softmax 能够正常工作。 

##### 方差稳定性推导

为什么除以 $\sqrt{d_k}$？

假设 $Q, K \in \mathbb{R}^{N \times d_k}$ 的各分量 $q_{im}$、$k_{jm}$ 均为相互独立的随机变量，且均值为 0、方差为 1：

$$
\mathbb{E}[q_{im}] = \mathbb{E}[k_{jm}] = 0, \quad \text{Var}(q_{im}) = \text{Var}(k_{jm}) = 1
$$

独立性是整个推导的关键前提。这一假设在模型初始化阶段近似成立：投影矩阵经 He Initialization 初始化后，输出的各分量近似独立、方差接近 1。同时，在 Transformer 各层传递的过程中 logits 会发生偏移，因此使用 LayerNorm 或者 RMSNorm 将均值拉回到0，方差拉回到 1 附近。

对于 $Q$ 中第 $i$ 个 token 与 $K$ 中第 $j$ 个 token，其原始注意力分数为对应向量的点积：

$$
S_{ij} = \sum_{m=1}^{d_k} q_{im} k_{jm}
$$

由 $q_{im}$ 与 $k_{jm}$ 相互独立，得到点积期望：

$$
\begin{aligned}
\mathbb{E}[S_{ij}] &= \sum_{m=1}^{d_k} \mathbb{E}[q_{im} k_{jm}] \\\\
&= \sum_{m=1}^{d_k} \mathbb{E}[q_{im}] \, \mathbb{E}[k_{jm}] \\\\
&= 0
\end{aligned}
$$

由各分量的独立性，$\{q_{im} k_{jm}\}_{m=1}^{d_k}$ 这 $d_k$ 个乘积项也相互独立，因此独立随机变量之和的方差等于方差之和：

$$
\begin{aligned}
\text{Var}(S_{ij}) &= \sum_{m=1}^{d_k} \text{Var}(q_{im} k_{jm}) \\\\
&= \sum_{m=1}^{d_k} \left( \mathbb{E}[q_{im}^2 k_{jm}^2] - \mathbb{E}[q_{im} k_{jm}]^2 \right) \\\\
&= \sum_{m=1}^{d_k} \mathbb{E}[q_{im}^2] \, \mathbb{E}[k_{jm}^2] \\\\
&= \sum_{m=1}^{d_k} \text{Var}(q_{im}) \, \text{Var}(k_{jm}) \\\\
&= d_k
\end{aligned}
$$

由此可见，原始注意力分数的方差随维度 $d_k$ **线性增长**。$d_k$ 越大，$S_{ij}$ 的取值越分散，softmax 越容易进入饱和区（输出趋近 one-hot），其梯度随之趋近于零，导致梯度消失。

由方差的性质 $\text{Var}(cX) = c^2\text{Var}(X)$，缩放后的点积方差：

$$
\text{Var}\left(\frac{S_{ij}}{\sqrt{d_k}}\right) = \frac{\text{Var}(S_{ij})}{d_k} = 1
$$

因此，除以 $\sqrt{d_k}$ 恰好将注意力分数的方差归一化到 1，且与维度 $d_k$ 无关，使 softmax 的输入保持在适中尺度，缓解梯度消失问题：

$$
S_\text{Scaled} = \frac{S}{\sqrt{d_k}}
$$

#### 2.1.4 softmax 归一化

$$
A = \text{softmax}(S_\text{Scaled}) \in \mathbb{R}^{N \times N}
$$

##### softmax 数值稳定性

给定输入 $\textbf[z] = (z_1, z_2, \dots, z_N)$，softmax：
$$
\text{softmax}(z_i) = \frac{\exp{z_i}}{\sum^{N}_{j=1}\exp{z_j}}
$$

由于 softmax 的分子分母是 $e$ 的指数运算，存在溢出的风险，因此需要缩放。一个技巧是通过对所有输入减去最大值，这样最大的指数输入为 1，而 softmax 结果不会改变

$$
\text{softmax}(z_i) = \frac{\exp{(z_i - \max{z})}}{\sum^{N}_{j=1}\exp{(z_j - \max{z})}}
$$

#### 2.1.5 加权求和

将 softmax 归一得到的注意力分数同 V 矩阵做矩阵乘法：

$$
O = AV \in \mathbb{R}^{N \times d_v}
$$

其中对于第 $i$ 个 token，会进行计算：$O_{ik} = \sum_{j=1}^{N} A_{ij}V_{jk}$，表示用第 $i$ 个 token 的注意力权重（已经归一化），对所有 token 的第 $k$ 个特征维度做加权求和，得到其在第 $k$ 个维度的特征表示。最终每个 token 在每个维度融合了其他 token 的信息。

#### 2.1.6 输出投影

通过一个输出投影矩阵将注意力机制得到的 token 的新特征表示投影到模型隐藏维度中：

$$
\text{Final} = OW_\text{out} \in \mathbb{R}^{N \times d_\text{model}}
$$

其中，$W_\text{out} \in \mathbb{R}^{d_v \times d_\text{model}}$。

### 2.2 多头注意力

Transformer 在实现上将注意力拆分为多个头（head），每个头独立进行注意力分数的计算、缩放、归一化、加权求和。最后将加权求和得到的结果再次拼接回来得到一个完整的表示，再对该表示进行线性投影，将其映射回模型的隐藏维度。

多头注意力机制本质上是将 Query、Key、Value 的高维线性投影矩阵拆分成若干个（多头数 `n_heads` 个）独立的投影矩阵分别计算，每个头独立进行 Attention，最后将各头得到的结果拼接起来。在语义上，将单个注意力分数拆分成多个，分别独立进行学习，多头则可以同时关注到多种不同的关系，也就是从不同的角度对语义信息进行学习，最后将学习得到的内容拼接汇总形成对内容的完整认识。

从数学的角度看，每个头都有自己独立的投影，之前单个注意力计算的流程不会改变（注意本节中 $d_k$、$d_v$ 均指每个注意力头的投影维度，与 2.1 节中的整体投影维度含义不同）：

$$
O^{(i)} = \text{softmax}(\frac{Q^{(i)}K^{(i)\top}}{\sqrt{d_k}})V^{(i)} \in \mathbb{R}^{N \times d_v}
$$

其中 $d_k$ 是 Query/Key 的每个注意力头的投影维度，$d_v$ 则是 Value 的每个注意力头的投影维度，最终将各头的输出拼接得到维度为 $N \times (d_v \cdot n_\text{heads})$ 的输出表示，再对这个输出表示做线性投影，将维度映射回模型维度：

$$
\text{MultiHead}(Q, K, V) = \text{Concat}(O^{(1)}, \cdots, O^{(n_\text{heads})}) W^O \in \mathbb{R}^{N \times d_\text{model}}
$$

其中 $W^O \in \mathbb{R}^{(d_v \cdot n_\text{heads}) \times d_\text{model}}$ 是输出投影矩阵。

同时在工程实现上，多头注意力机制原声支持并行计算，既可以在 GPU 内进行并行多头计算，也支持多卡并行计算，将不同的头分配到不同的 GPU 上。

多头注意力的表示流程如图所示：

:::gallery[Attention流程。左图为注意力机制的计算；右图为多头注意力机制拆分、计算与合并流程。]
|||
|:---:|:---:|
|![注意力机制](attention.svg)|![多头注意力机制](mha.svg)|
:::

对于拆分多头和合并流程，代码如下：

```python
    def _split_heads(self, head: torch.Tensor, n_heads: int | None = None) -> torch.Tensor: # (batch_size, n_heads, seq_len, d_k) 

        dim = head.dim()
        
        if n_heads is None: 
            n_heads = self.n_heads

        if dim == 3:
            batch_size, seq_len, head_dim = head.shape
        elif dim == 2:
            head = head.unsqueeze(0)
            batch_size, seq_len, head_dim = head.shape
        else:
            raise RuntimeError("Expected heads to be 2 or 3 dimensional tensor but {} received.".format(dim))

        assert head_dim % n_heads == 0
        d_k = head_dim // n_heads
        splitted = head.view(batch_size, seq_len, n_heads, d_k).transpose(1, 2)
        return splitted


    def _merge_heads(self, heads: torch.Tensor) -> torch.Tensor: # (batch_size, q_len, d_v * n_heads)
        
        dim = heads.dim()

        if dim == 4:
            batch_size, n_heads, q_len, d_v = heads.shape
        else:
            raise RuntimeError("Expected heads to be 4 dimensional tensor but {} received.".format(dim))

        merged = heads.transpose(1, 2).contiguous().view(batch_size, q_len, n_heads * d_v)
        return merged
```

多头注意力机制的前向传播代码如下，三种注意力的计算流程相同，只是 Q、K、V 的输入来源不同：

```python
    def _forward(self, 
                 query_input: torch.Tensor,
                 key_input: torch.Tensor,
                 value_input: torch.Tensor,
                 mask: torch.Tensor | None = None,
                 ) -> torch.Tensor:
        
        Q = self.w_q(query_input)       # (batch_size, seq_len, d_k * n_heads)
        K = self.w_k(key_input)
        V = self.w_v(value_input)

        Q = self._split_heads(Q)         # (batch_size, n_heads, seq_len, d_k)
        K = self._split_heads(K)
        V = self._split_heads(V)

        # Scaled-dot product
        attn_score = torch.matmul(Q, K.transpose(-2, -1)) / np.sqrt(self.d_k)       # (batch_size, n_heads, seq_len, d_k) x (batch_size, n_heads, d_k, seq_len) -> (batch_size, n_heads, seq_len, seq_len)

        # Apply mask
        if mask is not None:
            attn_score = self._apply_mask(attn_score, mask)

        # Softmax
        attn_score = attn_score.softmax(-1)
        attn_score = self.dropout(attn_score)

        # 加权求和
        attn_score = torch.matmul(attn_score, V)        # (batch_size, n_heads, seq_len, seq_len) x (batch_size, n_heads, seq_len, d_v) -> (batch_size, n_heads, seq_len, d_v)

        # Merge head
        attn_score = self._merge_heads(attn_score)       # (batch_size, seq_len, n_heads * d_v)

        # 输出线性变换
        output = self.w_out(attn_score)                 # (..., seq_len, d_model)

        return output
```

#### 2.2.1 Multi-Head Attention (MHA)

标准的 MHA 中，每个注意力头有独立的 Q、K、V，因此需要独立缓存，互补共享

#### 2.2.2 Multi-Query Attention (MQA)

#### 2.2.3 Grouped-Query Attention (GQA)

#### 2.2.4 Multi-Latent Attention (MLA) - DeepSeek V2

### . Self-Attention

### . Cross Attention

---

## . Masks

### . Encoder Length Mask (Padding Mask)

### . Causal Mask (Look-Ahead Mask)

因果遮蔽（Causal Mask）是 Decoder 中 Masked MHSA 中使用的遮蔽方式，使用上三角矩阵将注意力分数矩阵覆盖，将未来位置（还没有推理的位置）设置为负无穷，使其 softmax 后对应位置权重为 0。

```python
def causal_mask(seq_len: int) -> torch.Tensor:
    """Causal Mask"""

    mask = torch.triu(torch.ones(seq_len, seq_len), diagonal=1).bool()
    return mask
```

在处理注意力分数矩阵时，可以直接跳过上三角矩阵，FlashAttention-2 正是利用这一点，在处理上三角的 tile 时直接跳过，减少了近一般的计算量。。

---

## . Positional Embedding

### . 正弦位置编码

### . RoPE

---

## . FFN

### 激活函数

---

## . Normalization

### LayerNorm

$$
\text{LayerNorm}(x) = \gamma\frac{x - \mu}{\sqrt{\sigma^2 + \epsilon}} + \beta
$$

### RMSNorm

---

## . Residual

---

## . Tokenization

---

## . Training

---

## . Inference

### . Prefill

### . Decode

--- 

## . Acknowledgments

---
