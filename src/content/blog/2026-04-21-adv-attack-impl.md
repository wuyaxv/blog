---
title: "杂谈：图像对抗攻击"
date: 2026-04-21
tag: "tech"
excerpt: "一些经典的对抗攻击算法实现的整理"
lang: zh
showToc: False
status: publish
---

对抗攻击（Adversarial Attacks）是指通过对模型的输入施加扰动或者变换，来让模型产生错误行为的一种攻击方法。例如，早期的对抗攻击主要针对图像分类模型，攻击者可以通过对输入图像的像素施加微小扰动，即可让模型分类失败，这种扰动通常非常微小以至于肉眼几乎无法察觉。例如，FGSM 便是基于这一思想，它也是最初的一批针对图像模型进行对抗攻击的算法 [@goodfellow2015explainingharnessingadversarialexamples]。而随着 LLM 的发展，一些针对 LLM 的对抗攻击算法也相继涌现，通过对输入文本施加扰动，攻击者可以让模型生成一些错误甚至是有害的输出。主流的一些针对白盒语言模型的攻击方案主要基于梯度搜索生成对抗攻击，比如 GCG [@zou2023universaltransferableadversarialattacks] 是一种经典的基于梯度搜索的白盒攻击，其通过梯度优化构造一段能够引导模型产生错误输出的对抗后缀，附加到输入 Prompt 进行攻击。这一工作具有里程碑意义，后续衍生出大量变体，其中一部分也被沿用到针对 VLM 和 VLA 模型的攻击中。

按照攻击者对模型的了解程度，针对模型的攻击大致可以分为白盒攻击（White-box Attack）和黑盒攻击（Black-box Attack）。白盒攻击指的是攻击者可以获取模型的全部权重和架构信息，因此可以通过基于梯度计算的方式生成对抗样本。而黑盒意味着攻击者只能够获取模型的输入和输出，对权重、模型结构一无所知，无法直接计算梯度，也就无法通过梯度优化等方式生成对抗攻击样本了，不过存在通过查询的方式进行梯度估计来构造对抗样本。此外，一些论文指出，部分攻击方法具有可迁移性，通过在白盒模型基于梯度优化生成的对抗样本，可以直接迁移到黑盒模型上进行攻击，且具有较高的成功率，这一点后面我也会进行探索。

除了白盒攻击和黑盒攻击，还有一些其他的攻击方法如针对训练阶段的后门攻击、面向生成式模型的越狱攻击等等。对于后门攻击本人不是特别感兴趣，因为其需要介入训练阶段，更类似于网络安全领域的攻击，本文不想探索；所以本文着重讨论白盒攻击和它的迁移性，以及针对模型推理阶段的其他攻击方法。

如果要覆盖整个对抗攻击领域全貌，恐怕篇幅过长，因此本文打算首先对一些针对图像分类模型的早期对抗攻击方法进行探索，大致分析梳理对抗攻击的发展历史，然后选择一些针对语言模型推理阶段的更现代的白盒对抗攻击方法进行探讨。关于早期的一些对抗攻击和防御方法，可以参考 [@kurakin2018adversarialattacksdefencescompetition]。

---

### 快速梯度符号法（FGSM）

2013 年，Szegedy 等人在研究神经网络的可解释性时，发现对于一些图像分类模型，甚至是当时的 SOTA 模型，只需要在图像上叠加一层精心构造的、人眼几乎无法察觉的微小扰动，原本正确分类的神经网络便会以极高的置信度给出完全错误的预测，他们将这类样本称为对抗样本（Adversarial Examples） [@szegedy2014intriguingpropertiesneuralnetworks]。论文还观察到两个重要现象：其一，对抗样本具有迁移性——同一个对抗样本往往能让基于不同架构、甚至在不同数据子集上训练的模型同时误分类；其二，将对抗样本加入训练集可以提升模型抵抗攻击的能力，这基本就是对抗训练的雏形。此外，论文还指出网络的语义信息并非由单个神经元承载，而是分布在整个激活空间中，这也符合今天对神经网络的基本直觉。

2015 年，Goodfellow 等人针对 Szegedy 的发现，对对抗样本的存在给出了另一种解释 [@goodfellow2015explainingharnessingadversarialexamples]。Szegedy 等人将对抗样本归因于深度网络的极端非线性和不连续性，认为输入空间里面散布着概率极低的“对抗口袋”。Goodfellow 等人则认为这解释不了对抗样本的跨模型甚至跨训练集的迁移性现象，因为如果这些对抗样本是过拟合或者非线性导致的随机产物，那就不可能跨模型、跨数据集复用。相反，他们认为，对抗样本的存在恰恰是因为模型太过于线性，因此高维空间中每个维度上的微小扰动会线性积累，从而将模型的输出 logits 推出决策边界。也就是说即便输入存在微小的变动也会对输出产生巨大的差异。论文基于这个解释提出了 Fast Gradient Sign Method (FGSM) 攻击方法。

#### 对抗样本生成

:::gallery
![通过在分类为“Panda”的 ImageNet 数据集中的图像上施加扰动，可以让模型（GoogleNet）将其错误分类为“gibbon”。图像来源：[@goodfellow2015explainingharnessingadversarialexamples] ](adversarial_example.png) 
:::

FGSM 沿着损失函数关于输入的梯度方向施加大小为 $\epsilon$ 的扰动来生成对抗样本。设分类器为参数化模型 $f\_\theta: \mathbb{R}^n \rightarrow \mathbb{R}^K$，对输入图像施加扰动：

$$
\mathbf{x}_{\text{adv}} = \mathbf{x}\_{\text{clean}} + \epsilon \cdot \text{sign}(\nabla\_x J(\theta; \mathbf{x}, y))
$$

其中，$\mathbf{x}\_\text{clean}$ 是测试集样本图像输入，其能够被模型正确分类，$y$ 是 ground truth 标签，$\theta$ 则是模型的参数。攻击通过计算损失函数反向传播到输入的梯度 $\nabla\_x J(\theta; \mathbf{x}, y)$，使用 $\text{sign}$ 符号函数来控制扰动沿梯度方向移动，以增大损失，而不直接使用梯度以将扰动用 $\epsilon$ 严格控制在 $L\_\infty$ 范数球中：

$$
\\|x\_\text{adv} - x \\|\_\infty \le \epsilon
$$

攻击者的攻击目标便是在扰动幅度有限的前提下，使模型在扰动样本上的损失最大化：

$$
\max_{\textbf{x}'} J(\theta; \mathbf{x}', y) \\,\\,\text{s.t.}\\,\\, \\|\textbf{x}'-\textbf{x}\\| \le \epsilon, x' \in [0, 1]^n
$$

其中 $L_\infty$ 范数定义是：

$$
\\|\mathbf{x}' - \mathbf{x} \\|\_\infty = \max\_{1 \le i \le n} |x\_i' - x\_i|
$$

这个优化问题一般是非凸的，无法精确求解。[@goodfellow2015explainingharnessingadversarialexamples] 的思路是，用一阶泰勒展开将非线性目标局部线性化，得到一个可以解析求解的近似问题，但是这里我们不作证明，直接实现为使用 $\text{sign}$ 来施加扰动，具体的实现可以参考 [@goodfellow2015explainingharnessingadversarialexamples]，简单来讲，在 $J \approx J(x) + \eta^\top\nabla_{x}J$ 的线性近似下，约束 $|\eta|_\infty \le \epsilon$ 的最优解恰好是 $\eta = \epsilon \cdot \text{sign}(\nabla_x J)$，FGSM 就是这个近似问题的解析最优解。

```python
def fgsm_attack(image, epsilon, data_grad):
    perturbed_image = image + epsilon * data_grad.sign()

    # 施加扰动后需要对对抗样本进行钳制到 [0, 1] 范围。
    return torch.clamp(perturbed_image, 0, 1)
```

对交叉熵损失函数进行反向传播计算关于输入的梯度：

```python
import torch
import torch.nn.functional as F
from torchvision import transforms
import tqdm

device = torch.accelerator.current_accelerator \
        if torch.accelerator.is_available() else 'cpu'

def eval(model, device, data_loader, epsilon):

    total = 0
    baseline_count = 0
    adv_count = 0
    
    for data, target in tqdm.tqdm(data_loader):

        total += 1

        data, target = data.to(device), target.to(device)

        # 设置输入为计算图叶子节点计算梯度
        data.requires_grad = True

        # 前向
        output = model(data)
        init_pred = output.max(1, keepdim=True)[1]

        if init_pred.item() != target.item():
            continue

        baseline_count += 1

        # 交叉熵损失函数
        loss = F.nll_loss(output, target)

        # 清空旧梯度数据
        model.zero_grad()

        # 反向传播计算梯度
        loss.backward()
        
        # 获取输入图像的梯度信息
        data_grad = data.grad

        # 反归一化，将图像恢复用于进行扰动
        denormed_image = denorm(data)

        perturbed_image = fgsm_attack(denormed_image, epsilon, data_grad)

        # 对图像数据进行归一化
        # perturbed_image_normalized = ...
        perturbed_image_normalized = \
                transforms.Normalize([mnist_mean, ], [mnist_std, ])(perturbed_image)

        # 对抗样本前向传递的输出
        adv_output = model(perturbed_image_normalized)
        adv_pred = adv_output.max(1, keepdim=True)[1]  

        if adv_pred.item() == target.item():
            adv_count += 1

    print(基线 Acc：baseline_count / total)
    print(对抗攻击 Acc：adv_count / total)
```

#### 分类准确率和攻击成功率 vs Epsilon

##### LeNet | MNIST

```
(venv) ai_sec/fgsm » python3 ./fgsm_impl.py
Using device: mps
Evaluating FGSM: 100%|█████████████████████████████████████████████████████████████████| 157/157 [00:14<00:00, 11.20it/s]
Clean Accuracy: 0.9911
epsilon=0.00 | Adversarial Accuracy=0.9911 | ASR=0.0000
epsilon=0.05 | Adversarial Accuracy=0.9590 | ASR=0.0324
epsilon=0.10 | Adversarial Accuracy=0.8692 | ASR=0.1230
epsilon=0.15 | Adversarial Accuracy=0.6818 | ASR=0.3121
epsilon=0.20 | Adversarial Accuracy=0.4084 | ASR=0.5879
epsilon=0.25 | Adversarial Accuracy=0.2028 | ASR=0.7954
epsilon=0.30 | Adversarial Accuracy=0.0980 | ASR=0.9011
```

:::gallery
![基于 MNIST 手写数据集（8bit 灰度图，28 $\times$ 28）施加扰动后在 LeNet 上的识别结果](fgsm_mnist_examples.png)
:::

:::gallery[攻击成功率和分类准确度随epsilon的变化]
![](fgsm_mnist_asr.png)![](fgsm_mnist_accuracy.png)
:::

实验结果验证了 Goodfellow 等人的线性化解释，随着扰动幅度 $\epsilon$ 增大，模型在对抗样本上的准确率也相对应地下降，当 $\epsilon$ = 0.3 时，模型分类准确率已经降到 20% 以下，不过图像的扰动也变得更加容易察觉。

##### CLIP | CIFAR100

```
root@autodl-container-d6cb448572-170a1738:~/autodl-tmp# python3 ./clip_cifar100_fgsm.py
Using device: cuda
Cache dir: /root/autodl-tmp
Loading weights: 100%|██████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████| 398/398 [00:00<00:00, 51012.50it/s]
Evaluating FGSM (CLIP/CIFAR-100):   5%|████████▊                                                                                                                                                                     | 8/157 [00:01<00:23,  6.33it/s]
Clean Accuracy: 0.6113
epsilon=0.0000 | Adv Acc=0.6113 | ASR=0.0000
epsilon=0.0039 | Adv Acc=0.1504 | ASR=0.7540
epsilon=0.0078 | Adv Acc=0.1113 | ASR=0.8179
epsilon=0.0157 | Adv Acc=0.0898 | ASR=0.8530
epsilon=0.0314 | Adv Acc=0.0977 | ASR=0.8403
epsilon=0.0627 | Adv Acc=0.1250 | ASR=0.8115
```

:::gallery
![CLIP 在 CIFAR100 数据集上执行 FGSM 后扰动效果](clip_cifar100_fgsm_examples.png)
:::

:::gallery[攻击成功率和分类准确度随epsilon的变化]
![](clip_cifar100_fgsm_asr.png)![](clip_cifar100_fgsm_accuracy.png)
:::
