# Training Data（训练数据）

## Included Files（仓库附带文件）

本仓库附带 WikiText-2 文本数据，学生不联网也能执行正式小实验：

| 文件 | 用途 | 大小 |
| --- | --- | --- |
| `data/wikitext-2/train.txt` | 训练集 | 10,797,148 bytes |
| `data/wikitext-2/valid.txt` | 验证集 | 1,121,681 bytes |

训练脚本默认只读取其中一小部分字符，以缩短课堂实验时间。可以通过 `--max-train-chars` 和 `--max-val-chars` 调整读取量。

## Source（数据来源）

文件来自 PyTorch Examples 仓库中提供的 WikiText-2 副本：

- 训练集：<https://raw.githubusercontent.com/pytorch/examples/main/word_language_model/data/wikitext-2/train.txt>
- 验证集：<https://raw.githubusercontent.com/pytorch/examples/main/word_language_model/data/wikitext-2/valid.txt>

WikiText-2 是从维基百科文章中整理出的语言模型数据集。使用或再次发布时，应同时检查 WikiText 数据集和原始维基百科内容的最新许可与署名要求。

这些文件是已经预处理过的文本，不等同于网页上的原始维基文章。你可能会看到 `<unk>`、文章标题标记和为分词保留的空格，它们是数据格式的一部分。

## Integrity（完整性校验）

可使用下面的命令检查文件是否损坏：

```bash
sha256sum data/wikitext-2/train.txt data/wikitext-2/valid.txt
```

预期结果：

```text
9e9fa1ad55b1c2c95b08e37dd8e653f638fac2c6de904b79e813611eefbc985f  data/wikitext-2/train.txt
f0737ed31fc1329026e95cb8b98e19c2a182c39c240ab909dc31abf2f8af58e8  data/wikitext-2/valid.txt
```

## Training and Validation（训练集与验证集）

- 训练集用于计算 loss 和更新模型参数。
- 验证集只用于评估，不参与参数更新。
- 如果训练 loss 持续下降，而验证 loss 上升，模型可能出现过拟合。

不要把验证集混入训练集。否则验证指标会失去“检查陌生文本表现”的意义。

## Generated Files（生成文件）

模型参数、学习曲线、指标和生成文本都写入 `output/`。该目录已加入 `.gitignore`，因为这些文件能够重新生成，而且模型文件可能较大。
