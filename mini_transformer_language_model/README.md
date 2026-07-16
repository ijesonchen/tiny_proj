# Mini Transformer Language Model（小型 Transformer 语言模型）

## Who This Is For（适合谁）

这个独立任务面向初中生或刚接触 AI 的学习者。你不需要先学完整高等数学，也不需要知道真实 GPT-2 的全部工程细节。你需要知道三件事：

- Python 程序可以读取文件、处理文本、保存结果。
- 神经网络是一种“带很多可调数字的函数”。
- 训练就是不断修改这些数字，让模型预测得更准。

本任务的目标不是训练一个真正能聊天的大模型，而是跑通一个小闭环：

```text
文本 -> token -> Transformer -> 预测下一个 token -> 计算错误 -> 调整参数 -> 再预测
```

## Project Files（文件说明）

| 文件或目录 | 作用 |
| --- | --- |
| `train_mini_transformer_lm.py` | 训练脚本，已经加入面向初学者的详细中文注释 |
| `requirements.txt` | 最小依赖，只需要 PyTorch |
| `data/` | 仓库附带的 WikiText-2 训练集和验证集 |
| `DATA.md` | 数据来源、文件校验值和使用说明 |
| `output/` | 运行脚本后生成的实验结果；不会提交到 Git |

## Install and Run（安装与运行）

环境要求：

- Python 3.10 或更高版本。先运行 `python3 --version` 检查。
- PyTorch 2.1 到 2.x。本项目验证环境为 Python 3.10、PyTorch 2.7。
- 没有 NVIDIA GPU 也能运行；CPU 会更慢。

建议创建独立虚拟环境，避免和其他 Python 项目互相影响：

```bash
python3 -m venv .venv
source .venv/bin/activate
```

在本目录下安装依赖：

```bash
python3 -m pip install -r requirements.txt
```

如果安装 PyTorch 时遇到 CPU / CUDA 版本选择，不需要一开始纠结。没有 NVIDIA GPU 也可以用 CPU 跑 `tiny` 模式；有 CUDA GPU 时，脚本会默认优先使用 GPU。

直接运行脚本时，默认会使用 `tiny` 小数据集，适合第一次确认程序能跑：

```bash
python3 train_mini_transformer_lm.py
```

默认结果会写到 `output/tiny_default/`。如果该目录已经有结果，脚本会拒绝覆盖；可以换一个新的 `--output-dir`，或明确添加 `--overwrite`。

快速测试，不需要网络：

```bash
python3 train_mini_transformer_lm.py --dataset tiny --max-steps 30 --output-dir output/tiny_smoke
```

使用 WikiText-2 训练一个小模型：

```bash
python3 train_mini_transformer_lm.py \
  --dataset wikitext2 \
  --max-train-chars 100000 \
  --max-val-chars 20000 \
  --max-steps 200 \
  --eval-interval 50 \
  --eval-batches 10 \
  --batch-size 32 \
  --block-size 64 \
  --n-layer 2 \
  --n-head 4 \
  --n-embd 64 \
  --generate-tokens 180 \
  --output-dir output/wikitext2_experiment
```

在本项目测试机器上，tiny 小实验通常只需数秒，WikiText-2 的 200 步 GPU 实验约需十几秒。CPU 可能需要数十秒到数分钟，具体取决于电脑性能。只要终端仍在输出 step 信息，就不是卡住。

## What The Experiment Produces（实验会产生什么）

一次训练结束后，`output/` 下对应的实验目录里会有这些文件：

| 文件 | 内容 |
| --- | --- |
| `metrics.json` | 本次实验的参数、数据规模、最终 loss 和 perplexity |
| `loss_history.csv` | 每次评估的 loss 和 perplexity 表格 |
| `loss_curve.svg` | 学习曲线，可以用浏览器打开 |
| `generated_before.txt` | 训练前生成的文本 |
| `generated_after.txt` | 训练后生成的文本 |
| `model.pt` | 训练后的模型参数 |

建议按这个顺序读结果：

1. 先看 `loss_history.csv`：`val_loss` 和 `val_ppl` 是否整体下降。
2. 再看 `loss_curve.svg`：曲线是否大致往下走。
3. 然后比较 `generated_before.txt` 和 `generated_after.txt`：训练后是否更像文本。
4. 最后看 `metrics.json`：确认数据规模、模型参数量、最终 perplexity。

注意：生成文本变得“更像英文片段”，不等于已经能写通顺文章。这个小模型主要用来观察训练过程。

训练前后生成使用同一随机种子，因此抽样条件相同。但一个生成样例仍然只是辅助证据，判断训练是否有效应优先看验证 loss 和 perplexity。

训练完成后，可以从保存的 checkpoint 独立加载模型并推理：

```bash
python3 train_mini_transformer_lm.py \
  --checkpoint output/wikitext2_experiment/model.pt \
  --prompt "The" \
  --generate-tokens 100 \
  --output-dir output/inference_demo
```

这条命令不会重新训练，也不会更新参数。它会重建模型结构、加载词表和权重，然后把结果保存到 `generated_inference.txt`。

当前 `model.pt` 用于独立推理，不用于中断后继续训练，因为它没有保存 Adam 优化器的内部状态。

## Script Logic Map（脚本逻辑地图）

`train_mini_transformer_lm.py` 有很多逐行注释，但不要第一次就从第 1 行一直读到最后。先看这张流程图：

```text
parse_args()
  读取命令行参数
      ↓
validate_args()
  检查参数是否合理
      ↓
load_texts()
  准备 tiny 或 WikiText-2 文本
      ↓
CharTokenizer
  文本 <-> token 数字
      ↓
get_batch()
  从长文本里切出 x 和 y
      ↓
MiniGPT.forward()
  Transformer 预测下一个 token
      ↓
Cross Entropy
  计算预测错误
      ↓
loss.backward() + optimizer.step()
  反向传播并更新参数
      ↓
estimate_loss() / generate_text() / save files
  评估、生成、保存结果
```

如果传入 `--checkpoint`，流程会从训练分支切换到推理分支：

```text
model.pt -> 恢复词表和模型结构 -> 加载权重 -> 根据 prompt 生成文本
```

可以把整个脚本分成四层：

| 层级 | 代码位置 | 先理解什么 |
| --- | --- | --- |
| 数据层 | `load_texts`、`CharTokenizer`、`get_batch` | 文本怎样变成 token，x/y 怎样错开一位 |
| 模型层 | `CausalSelfAttention`、`TransformerBlock`、`MiniGPT` | Transformer 怎样根据前文预测下一个 token |
| 训练层 | `estimate_loss`、`main` 里的训练循环 | loss 怎样计算，参数怎样更新 |
| 输出层 | `write_loss_history`、`write_loss_curve_svg`、`metrics.json` | 怎样保存实验证据 |

如果你是初学者，推荐先读 `main()`，因为它像目录一样串起了所有函数；再回头读每个函数内部的逐行注释。

## Big Picture（整体图景）

语言模型做的事情可以先理解成一个游戏：

```text
给模型一段开头：The cat sat
模型要猜下一个 token：on
真实答案是：on
如果猜对，错误小；如果猜错，错误大。
```

训练时，模型会反复玩这个游戏。每玩一次，它都会根据错误程度稍微调整自己内部的参数。参数可以理解成模型脑子里的许多“旋钮”。训练不是把答案直接塞进模型，而是调整这些旋钮，让模型以后更容易猜对。

本项目用字符级 token。也就是说，模型看到的是一个个字符，而不是一个个完整单词。真实大模型通常使用更复杂的 tokenizer，把文本切成更合适的小片段，例如 `hello`、`ing`、`中国` 这类 token。字符级 tokenizer 更简单，适合初学者先理解流程。

## Key Concepts（核心概念）

### Token（文本的数字表示）

计算机不能直接理解文字，它只能处理数字。tokenizer 会把文字变成数字：

```text
"abc" -> [5, 12, 9]
```

在这个项目里，token 是字符。比如字母 `T`、空格、换行符都可能是一个 token。模型最后预测的不是“一个句子”，而是“下一个 token 最可能是什么”。

词表只根据训练文本建立。验证文本或 prompt 中没见过的字符会成为 `<unk>`；脚本会拒绝包含词表外字符的 prompt，并提示具体字符。使用英文 WikiText-2 模型时，建议先用英文 prompt。

### Vocabulary（词汇表）

词汇表就是 token 编号表。字符级模型的词汇表可能像这样：

```text
0 -> <unk>
1 -> 空格
2 -> a
3 -> b
4 -> c
```

`<unk>` 表示 unknown，也就是模型没见过的字符。

### Embedding（把编号变成向量）

token 编号本身没有意义。比如编号 7 不一定比编号 3 “更大”或“更重要”。Embedding 层会把每个 token 编号变成一串小数：

```text
token 7 -> [0.12, -0.31, 0.08, ...]
```

这串小数叫向量。模型真正处理的是向量。

### Position Embedding（位置信息）

同样的词出现在不同位置，意思可能不一样。例如：

```text
I like you
You like I
```

如果模型只知道 token，不知道位置，就会混乱。Position Embedding 会告诉模型：这是第 0 个 token、第 1 个 token、第 2 个 token。

### Logits（还没变成概率的分数）

模型最后会给每个可能 token 一个分数：

```text
a: 1.2
b: -0.3
c: 2.1
```

这些分数叫 logits。logits 还不是概率，但分数越高，表示模型越倾向于选它。生成文本时，程序会用 softmax 把 logits 变成概率。

## Transformer Architecture（Transformer 架构解析）

本项目实现的是一个很小的 GPT 风格 Transformer。GPT 属于 decoder-only Transformer，也就是只使用 Transformer 的解码器结构，用来做“根据前文预测下一个 token”。

整体结构：

```text
token ids
  -> token embedding
  -> position embedding
  -> Transformer Block x N
  -> LayerNorm
  -> Linear Head
  -> logits
```

### Self-Attention（自注意力）

Self-Attention 可以理解成：每个 token 都会回头看看前面的 token，判断哪些更重要。

例如模型看到：

```text
The robot reads the signal and
```

当它预测下一个 token 时，可能会关注 `robot`、`reads`、`signal`。注意力不是人写死的规则，而是在训练中学出来的权重。

注意力内部常用三个名字：

- Query（Q）：当前 token 在“问”什么信息。
- Key（K）：每个 token 提供什么匹配线索。
- Value（V）：匹配后真正要取走的信息。

模型先比较 Q 和各个 K，得到“应该关注谁”的分数，再按这些分数加权汇总 V。这里不要求手算矩阵，只要先理解“提问 -> 匹配 -> 汇总信息”的过程。

### Causal Mask（因果遮罩）

语言模型不能偷看未来。如果输入是：

```text
The cat sat on
```

在预测 `cat` 后面的 token 时，模型不能提前看到 `sat on`。Causal mask 的作用就是挡住未来位置，让模型只能看当前 token 及之前的内容。

这也是 GPT 和普通文本分类模型的重要区别：GPT 是从左到右生成。

### Multi-Head Attention（多头注意力）

一个注意力头只能从一种角度看文本。多头注意力就像多个同学同时读同一句话：

- 一个同学关注主语。
- 一个同学关注动词。
- 一个同学关注标点。
- 一个同学关注重复出现的模式。

最后把这些角度合起来，模型就能获得更丰富的信息。

### Feed Forward Network（前馈网络）

Attention 负责让 token 之间交换信息。Feed Forward Network 负责对每个位置的向量做进一步加工。

可以把它理解成：

```text
Attention：先和上下文讨论
Feed Forward：再自己思考一下
```

### Residual Connection（残差连接）

代码里有这样的结构：

```python
x = x + something_new
```

这叫残差连接。意思是：不要把旧信息直接丢掉，而是在旧信息基础上加新信息。它能让深层模型更容易训练。

### LayerNorm（层归一化）

训练神经网络时，向量里的数字可能越来越大或越来越乱。LayerNorm 会把一组数字整理到更稳定的范围。可以把它理解成训练过程中的“整理桌面”。

### Linear Head（输出头）

Transformer block 输出的是向量。Linear Head 会把向量变成每个 token 的预测分数：

```text
hidden vector -> [token0分数, token1分数, token2分数, ...]
```

分数最高的 token 不一定总被选中。生成文本时可以按概率抽样，这样输出更有变化。

## Training（模型训练）

### Training Data（训练数据）

训练数据是一长串文本。程序会随机切出很多小片段：

```text
输入 x：The robo
答案 y：he robot
```

注意：`y` 比 `x` 向右移动一格。这就表示模型要在每个位置预测“下一个 token”。

### Batch（批次）

一次只训练一段文本太慢。batch 是把多段文本放在一起训练：

```text
batch 里有 32 段文本
每段文本有 64 个 token
```

所以 `--batch-size 32 --block-size 64` 的意思是：每一步看 32 段、每段 64 个 token。

### Loss（损失）

loss 是错误程度。loss 越小，说明模型预测越接近答案。

本项目用 Cross Entropy（交叉熵）作为损失函数。它适合处理“从很多类别里选一个”的问题。这里的类别就是所有可能 token。

单个位置可以近似理解成：

```text
loss = -log(模型分给正确 token 的概率)
```

如果正确答案概率是 `0.9`，loss 较小；如果正确答案概率只有 `0.01`，loss 很大。训练会推动模型把更多概率分给正确 token。

### Backpropagation（反向传播）

一次参数更新有四个关键动作：

```python
_, loss = model(xb, yb)
optimizer.zero_grad(set_to_none=True)
loss.backward()
optimizer.step()
```

`model(xb, yb)` 完成前向传播并计算 loss。

`optimizer.zero_grad(...)` 清空上一轮梯度。PyTorch 默认会累加梯度，如果忘记清空，结果就不是本实验想表达的普通训练步骤。

`loss.backward()` 会计算每个参数对 loss 的影响，也就是梯度；优化器再根据梯度决定怎样调整参数。

`optimizer.step()` 会真正修改参数。

### Adam Optimizer（Adam 优化器）

Adam 是一种常用优化器。它不只是简单地“往下坡方向走”，还会参考最近几步的变化，让更新更稳定。初学时可以先把 Adam 理解成“自动调节步伐的参数更新器”。

### Validation（验证集）

训练集是模型学习用的文本。验证集是模型没用来直接训练的文本。我们在验证集上计算 loss，是为了看模型是否真的学到规律，而不是只记住训练文本。

如果训练 loss 下降，但验证 loss 变差，可能说明模型过拟合了。过拟合就是模型把练习题背熟了，但新题做不好。

### Perplexity（困惑度）

Perplexity 可以理解为模型有多“不确定”。越低越好。

粗略理解：

```text
perplexity = 100：模型很困惑
perplexity = 20：模型没那么困惑
perplexity = 5：模型比较确定
```

本实验里，perplexity 下降就说明模型学到了一些字符和文本模式。

还要注意：本项目是字符级 perplexity，不能直接拿来和真实大模型的公开 perplexity 横向比较。真实大模型通常使用子词 tokenizer，token 的定义不同，数字也不能简单比较。

## Inference（推理与生成）

训练是“学习参数”，推理是“使用参数”。

生成文本时，流程是：

```text
给 prompt
  -> 模型预测下一个 token 的概率
  -> 抽一个 token
  -> 把新 token 接到后面
  -> 再预测下一个 token
```

这就是为什么语言模型可以一个字、一个词地往后写。

### Temperature（温度）

temperature 控制生成时的随机程度：

| temperature | 效果 |
| --- | --- |
| 低 | 更保守，更容易重复高概率 token |
| 高 | 更随机，更可能出现奇怪结果 |

本项目默认 `0.9`，是一个比较适中的值。

## Pretrain, SFT, RLHF（大模型训练三阶段）

真实聊天大模型通常不是只训练一步。可以粗略分成三个阶段。

### Pretrain（预训练）

预训练就像让模型大量阅读。它读网页、书籍、代码、百科等大量文本，学习语言模式和世界知识。

常见任务就是本项目做的事情：

```text
根据前文预测下一个 token
```

区别是：真实大模型的数据大得多、模型大得多、训练时间长得多。

本项目对应的就是一个迷你版 pretrain。

### SFT（监督微调）

SFT 全称 Supervised Fine-Tuning，可以理解成“看标准答案学习如何回答”。

预训练模型只学会了续写文本，不一定会听指令。SFT 会给模型很多示例：

```text
用户：解释什么是光合作用
标准回答：光合作用是植物利用光能...
```

模型通过这些“题目和标准答案”学会更像助手一样回答。

### RLHF（基于人类反馈的强化学习）

RLHF 全称 Reinforcement Learning from Human Feedback。可以理解成“让人类给回答打分，模型学习更符合人类偏好”。

例如同一个问题有两个回答：

```text
回答 A：准确、简洁、安全
回答 B：啰嗦、可能误导
```

传统 RLHF 可以简化成这条链：

```text
收集人类对多个回答的偏好
  -> 训练奖励模型学习这些偏好
  -> 用强化学习更新语言模型
  -> 用参考模型约束它不要偏离太远
```

人类标注者更喜欢 A，奖励模型就学习给 A 类回答更高分，语言模型再学习获得更高奖励。还有 DPO 等偏好优化方法，它们不完全等同于传统 RLHF。

RLHF 不一定让模型知识更多。它的目标是让输出更符合人类偏好、安全规范和助手风格；“更少胡说”是目标，不是保证。

### Three Stages Together（三阶段放在一起）

```text
Pretrain：大量阅读，学语言和知识
SFT：看示范答案，学会听指令
RLHF：根据人类偏好，学会更好地回答
```

本项目只做第一阶段的迷你版：根据文本预测下一个 token。

## How This Mini Project Maps To Real LLMs（本项目和真实大模型的关系）

| 本项目 | 真实大模型 |
| --- | --- |
| 字符级 tokenizer | BPE / SentencePiece 等复杂 tokenizer |
| 10 万字符训练 | 万亿级 token 训练 |
| 约 10 万参数 | 数十亿到万亿参数 |
| 单机 PyTorch | 大规模 GPU 集群 |
| 200 步训练 | 数十万到数百万步训练 |
| 观察 loss 和 perplexity | 多种自动评测 + 人类评测 |

虽然规模差很多，但核心思想是一致的：

```text
把文本变成 token，预测下一个 token，根据错误调整参数。
```

## Suggested Learning Path（建议学习顺序）

1. 先运行 tiny 模式，确认脚本能跑。
2. 先按 `Script Logic Map` 看懂脚本分层，再打开 `train_mini_transformer_lm.py` 读中文注释。
3. 运行 WikiText-2 小实验，看 loss 和 perplexity 是否下降。
4. 打开 `generated_before.txt` 和 `generated_after.txt`，比较训练前后输出。
5. 每次只改一个参数，例如 `--max-steps` 或 `--n-layer`。
6. 把实验结果写进自己的记录表。

## Small Experiments（小实验）

每次只改一个变量：

| 改动 | 你预测会怎样 | 观察结果 |
| --- | --- | --- |
| `--max-steps 50` 改成 `--max-steps 200` | loss 可能下降更多 |  |
| `--n-layer 1` 改成 `--n-layer 2` | 模型更强，但训练更慢 |  |
| `--n-embd 32` 改成 `--n-embd 64` | 参数更多，可能学得更好 |  |
| `--temperature 0.5` 改成 `--temperature 1.2` | 生成更随机 |  |

## Common Misunderstandings（常见误解）

### 误解一：模型真的理解了文字

这个小模型主要学到的是字符模式。它不是真的像人一样理解世界。真实大模型也不是人类大脑，只是规模更大、训练数据更多、表现更强。

### 误解二：loss 下降就一定能生成好文章

loss 下降说明预测更接近数据，但生成质量还受数据规模、模型大小、训练时间、tokenizer 和采样策略影响。本项目训练很小，所以生成文本仍然可能混乱。

### 误解三：参数越大一定越好

参数越大，模型能力可能更强，但也更慢、更耗显存、更容易过拟合小数据。工程上要看目标和资源。

## Troubleshooting（常见故障）

### `ModuleNotFoundError: No module named 'torch'`

说明当前 Python 环境没有安装 PyTorch。先激活虚拟环境，再运行：

```bash
python3 -m pip install -r requirements.txt
```

### `CUDA was requested, but ... False`

当前环境不能使用 CUDA。删除 `--device cuda`，或者改成：

```bash
--device cpu
```

### `Output directory is not empty`

这个目录已经有上一轮结果。推荐换一个实验名：

```bash
--output-dir output/my_second_experiment
```

确认要替换旧结果时，才添加 `--overwrite`。它会删除指定实验子目录以及其中的全部内容，再重新创建该目录；不要把自己的笔记放进待覆盖的实验目录。脚本只允许把生成文件写到仓库的 `output/` 子目录中。

### 电脑运行很慢或内存不足

先减小实验规模：

```bash
--batch-size 8 --block-size 32 --n-layer 1 --n-embd 32 --max-steps 30
```

### Prompt contains characters outside the vocabulary

prompt 中出现了训练词表没有的字符。WikiText-2 实验优先使用简单英文开头，例如：

```bash
--prompt "The"
```

## What Not To Worry About Yet（暂时不用担心）

你现在不需要掌握：

- 大规模分布式训练
- 混合精度训练
- 模型并行和数据并行
- BPE tokenizer 细节
- RLHF 的完整数学推导
- 生产级模型安全评测

先把这个小闭环跑通，再逐步深入。
