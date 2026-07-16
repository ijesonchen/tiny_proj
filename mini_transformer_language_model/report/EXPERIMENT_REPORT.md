# 小型 Transformer 语言模型实验报告

## 1. 实验目的

本实验的目的是训练一个很小的语言模型，让它学习英文文本中的字符规律。

模型的任务是：看到前面的字符，预测下一个字符。

例如看到：

```text
The ca
```

模型要猜下一个字符可能是什么。

## 2. 数据集

本实验使用 WikiText-2 数据集。为了让实验运行得更快，只读取其中一部分文本。

| 项目 | 内容 |
| --- | --- |
| 训练文件 | `data/wikitext-2/train.txt` |
| 验证文件 | `data/wikitext-2/valid.txt` |
| 训练字符数 | 100,000 |
| 验证字符数 | 20,000 |
| token 方式 | 字符级 token |
| 词表大小 | 105 |

原始数据链接：

- 训练集：<https://raw.githubusercontent.com/pytorch/examples/main/word_language_model/data/wikitext-2/train.txt>
- 验证集：<https://raw.githubusercontent.com/pytorch/examples/main/word_language_model/data/wikitext-2/valid.txt>

这里使用“字符级 token”，意思是模型看到的是一个个字符，不是一个个完整单词。这样比较简单，适合初学者实验。

提交文件中不包含数据文件。运行代码时，如果本地没有数据，程序会根据上面的链接下载。

## 3. 模型架构说明

本实验使用的是简化版 GPT 风格 Transformer。

模型结构可以简单理解成：

```text
文字
  -> 字符编号
  -> 字符向量
  -> 加上位置信息
  -> Transformer 层
  -> 预测下一个字符
```

本次模型参数：

| 项目 | 数值 |
| --- | ---: |
| Transformer 层数 | 2 |
| 注意力头数量 | 4 |
| 向量维度 | 64 |
| 每次最多看前面多少字符 | 64 |
| 模型参数量 | 117,737 |

Transformer 层里主要有两部分：

1. 注意力机制：让模型判断前面哪些字符更重要。
2. 前馈网络：继续处理注意力得到的信息。

因为这是语言模型，所以训练时不能偷看后面的答案。程序里使用了 mask，让模型只能看当前字符和前面的字符。

## 4. 训练和预测命令

本次提交的代码文件是 `train_mini_transformer_lm.py`，和本报告放在同一个目录中。它包含数据处理、模型定义、训练和评估代码。

下面命令在 `report/` 目录中执行。

训练命令如下。训练过程中，程序会每 50 步在验证集上评估一次。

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
  --output-dir output/report_experiment \
  --overwrite
```

如果训练完成后想用保存的模型继续生成文字，可以使用下面的预测命令：

```bash
python3 train_mini_transformer_lm.py \
  --checkpoint output/report_experiment/model.pt \
  --prompt "The" \
  --generate-tokens 180 \
  --output-dir output/report_predict \
  --overwrite
```

## 5. 损失曲线和评估结果

训练损失曲线如下：

![训练损失曲线](loss_curve.svg)

训练结果记录：

| Step | 训练 Loss | 验证 Loss | 训练 PPL | 验证 PPL |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 4.8423 | 4.8503 | 126.76 | 127.78 |
| 50 | 3.3816 | 3.4379 | 29.42 | 31.12 |
| 100 | 3.0283 | 3.1057 | 20.66 | 22.33 |
| 150 | 2.8436 | 2.9178 | 17.18 | 18.50 |
| 200 | 2.7276 | 2.7952 | 15.30 | 16.37 |

Loss 可以理解成“错误大小”，越小越好。

PPL 可以理解成“模型有多困惑”，越小越好。

## 6. 训练前后生成文本

训练前生成的文本：

```text
Thel<'vリのpa$c
@hvCアFG$o1/²]cのu;GV>'hd?NPVキ²E
WmH0Ohb'u3ōlV>—₤NsM–.C)'hf"Lh£₤&†Dア[,Zr$£Q~戦jJ8K<6XW£0–†.Hō₤Jル&ルX†e.YirwTキrZf@==~cUア[awO場;]T$R<=7—T-のc2X(l-i9)0ZG/₤n8TキrHōK–£=–+vPOmH
c’6Æ
```

训练后生成的文本：

```text
Thels thepathin thins or ²ec f , =icop .Vil cWme , ber , V> ₤ seree 'hegihe & cofisr s ( mlel <essumeriv . p a ed irtherefacorc alawecenn w<ur T-のcir lnse 0 ngen puril on sn , me
 ;t
```

训练后文字还不通顺，但比训练前更像英文文本。

## 7. 实验结果分析

从结果看，模型训练后有进步。

验证 Loss 从 4.8503 降到 2.7952。

验证 PPL 从 127.78 降到 16.37。

这说明模型一开始几乎是乱猜，训练 200 步之后，已经学到了一些字符组合规律。

但是生成的内容仍然不自然，原因是：

1. 模型很小。
2. 训练步数不多。
3. 只用了部分训练数据。
4. 字符级模型比单词级或子词级模型更难生成通顺句子。

## 8. 实验总结

本次实验完成了一个小型 Transformer 语言模型训练。

通过实验可以看到：

- 模型训练前输出很混乱。
- 训练后 Loss 和 PPL 都明显下降。
- 模型能学到一些文本规律。
- 这个模型还不能像真正的大模型一样聊天。

我理解到，大语言模型训练的基本流程是：

```text
准备数据 -> 建立模型 -> 计算错误 -> 调整参数 -> 再评估效果
```

真实大模型也是类似流程，只是数据更多、模型更大、训练时间更长。
