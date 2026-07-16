#!/usr/bin/env python3
# 上面这一行叫 shebang，告诉 Linux/macOS：如果直接运行这个文件，就用 python3 解释它。

"""Train a small GPT-style Transformer language model.

这段三引号文字叫模块 docstring，可以理解成“整个文件的说明书”。
本文件是教学版源码：注释会非常密集，目标是让初学者能顺着代码读懂训练闭环。

先不要从第 1 行一路读到最后。初学者建议先看这张地图：

1. `parse_args()`：读取命令行参数，例如训练多少步、用哪个数据集。
2. `load_texts()`：准备训练文本和验证文本。
3. `CharTokenizer`：把文本字符变成数字 token，也能把数字 token 变回字符。
4. `get_batch()`：从长文本中切出训练样本 x 和答案 y。
5. `MiniGPT`：小型 GPT 风格 Transformer，负责预测下一个 token。
6. `main()`：把下载数据、建模型、训练、评估、保存结果串成完整流程。

整个训练流程可以先这样理解：

文本 -> token 数字 -> 小批量 x/y -> MiniGPT 预测 -> Cross Entropy 计算错误
     -> loss.backward() 反向传播 -> Adam 更新参数 -> 评估/生成/保存结果

逐行注释回答“这一行做什么”；上面的地图回答“为什么要有这一行”。
"""

from __future__ import annotations
# 这一行让类型标注延迟求值，减少运行时解析类型标注带来的兼容问题。

import argparse
# argparse 用来读取命令行参数，例如 `--max-steps 200`。
import csv
# csv 用来把 loss 变化写成表格文件，便于用 Excel 或表格软件打开。
import json
# json 用来保存最终指标，例如最终 loss、perplexity、模型参数量。
import math
# math 提供数学函数，这里用 `exp` 把 loss 转成 perplexity。
import random
# random 用来设置随机种子，让实验更容易复现。
import shlex
# shlex.join 可以把命令行参数安全地拼回可复制的命令。
import shutil
# shutil.rmtree 只在学生明确使用 --overwrite 时清理旧实验子目录。
import sys
# sys 可以读取当前运行命令，这里把命令写入 metrics.json 作为记录。
import urllib.request
# urllib.request 是 Python 标准库里的下载工具，用来下载 WikiText-2 文本。
from pathlib import Path
# Path 让路径操作更清楚，例如 `Path("data") / "train.txt"`。

import torch
# torch 是 PyTorch 主库，负责张量计算和 GPU 加速。
import torch.nn as nn
# torch.nn 里有神经网络层，例如 Linear、Embedding、LayerNorm。
import torch.nn.functional as F
# functional 里有不带状态的函数，例如 cross_entropy 和 softmax。


WIKITEXT2_TRAIN_URL = (
    # 这里保存 WikiText-2 训练集的公开下载地址。
    "https://raw.githubusercontent.com/pytorch/examples/main/"
    # 字符串可以分成两行写，Python 会自动拼接。
    "word_language_model/data/wikitext-2/train.txt"
    # 这是训练集文本文件名。
)
# 上面的括号结束后，WIKITEXT2_TRAIN_URL 就是一个完整 URL 字符串。

WIKITEXT2_VAL_URL = (
    # 这里保存 WikiText-2 验证集的公开下载地址。
    "https://raw.githubusercontent.com/pytorch/examples/main/"
    # 继续拼接 URL 前半部分。
    "word_language_model/data/wikitext-2/valid.txt"
    # valid.txt 是验证集，用来检查模型是否只是在背训练数据。
)
# 上面的括号结束后，WIKITEXT2_VAL_URL 就是验证集 URL。

TINY_TRAIN_TEXT = """
The small robot reads a signal and makes a choice.
The light turns on when the room becomes dark.
The system observes input, transforms information, and creates output.
A model can predict the next token when it has seen a pattern before.
Engineers test one change at a time and record the result.
"""
# TINY_TRAIN_TEXT 是内置小训练集，没网络时也能测试训练流程。

TINY_VAL_TEXT = """
The system reads input and predicts the next signal.
Engineers observe the output and improve the model.
"""
# TINY_VAL_TEXT 是内置小验证集，用来配合 tiny 模式做快速测试。


class CharTokenizer:
    # class 定义一个“类”，这里的类负责把字符和数字互相转换。
    """A minimal character-level tokenizer.

    tokenizer 可以理解成“文本翻译器”：
    它把人类看到的字符变成模型能处理的整数 token，
    也能把模型生成的整数 token 变回字符。
    """

    def __init__(self, text: str) -> None:
        # __init__ 是创建对象时自动执行的函数；text 是用来建立词表的文本。
        chars = sorted(set(text))
        # set(text) 取出文本中出现过的所有不同字符；sorted 让顺序固定，便于复现。
        self.itos = ["<unk>"] + chars
        # itos 表示 index-to-string：从数字编号找到对应字符；0 号留给未知字符。
        self.stoi = {char: index for index, char in enumerate(self.itos)}
        # stoi 表示 string-to-index：从字符找到数字编号；enumerate 会同时给出编号和字符。

    @classmethod
    def from_vocab(cls, vocab: list[str]) -> "CharTokenizer":
        # 加载模型时不再有原始训练文本，所以直接用 checkpoint 中保存的词表重建 tokenizer。
        tokenizer = cls.__new__(cls)
        # __new__ 创建对象但不调用 __init__，避免重新从文本统计字符。
        tokenizer.itos = list(vocab)
        # 复制 index-to-string 词表。
        tokenizer.stoi = {
            char: index for index, char in enumerate(tokenizer.itos)
        }
        # 根据 itos 反向建立 string-to-index 词表。
        return tokenizer

    @property
    # @property 让 `tokenizer.vocab_size` 像属性一样使用，而不是写成函数调用。
    def vocab_size(self) -> int:
        # vocab_size 表示词表大小，也就是模型可能预测多少种 token。
        # len(self.itos) 就是编号表里一共有多少个字符。
        return len(self.itos)

    def encode(self, text: str) -> list[int]:
        # encode 把字符串转成整数列表，例如 "ab" -> [3, 7]。
        # 如果字符没在词表里，get(char, 0) 会返回 0，也就是 <unk>。
        return [self.stoi.get(char, 0) for char in text]

    def decode(self, token_ids: list[int]) -> str:
        # decode 把整数列表转回字符串，例如 [3, 7] -> "ab"。
        pieces = []
        # pieces 用来临时保存一个个字符，最后再拼起来。
        for token_id in token_ids:
            # 逐个读取模型生成的 token 编号。
            if token_id == 0:
                # 0 表示未知字符，直接显示成问号，方便观察。
                pieces.append("?")
                # append 把问号加入 pieces 列表。
            else:
                # 如果不是未知字符，就去 itos 表里找真正字符。
                pieces.append(self.itos[token_id])
                # 把编号对应的字符加入 pieces。
        # "".join(...) 把字符列表拼成一个完整字符串。
        return "".join(pieces)


class CausalSelfAttention(nn.Module):
    # 这个类实现 GPT 里最重要的组件之一：只能看过去的多头自注意力。
    """Multi-head self-attention that cannot look into the future."""

    def __init__(self, n_embd: int, n_head: int, block_size: int, dropout: float) -> None:
        # n_embd 是每个 token 向量的长度；n_head 是注意力头数量；block_size 是上下文长度。
        super().__init__()
        # super().__init__() 初始化 PyTorch 模块内部需要的结构。
        self.attn = nn.MultiheadAttention(
            # MultiheadAttention 是 PyTorch 已经写好的多头注意力层。
            embed_dim=n_embd,
            # embed_dim 告诉注意力层：每个 token 向量有多少维。
            num_heads=n_head,
            # num_heads 告诉注意力层：分成几个“注意力头”从不同角度看上下文。
            dropout=dropout,
            # dropout 会随机丢掉一点信息，帮助减少过拟合；小实验里保持较小即可。
            batch_first=True,
            # batch_first=True 表示输入形状是 [batch, time, channel]，更直观。
        )
        # 这里结束 MultiheadAttention 的创建。
        self.dropout = nn.Dropout(dropout)
        # Dropout 是一个正则化层，训练时随机隐藏少量神经元输出。
        mask = torch.triu(torch.ones(block_size, block_size, dtype=torch.bool), 1)
        # mask 是上三角矩阵；True 的位置表示“未来 token 不能偷看”。
        self.register_buffer("causal_mask", mask, persistent=False)
        # buffer 是模型的一部分，但不是要训练的参数；causal_mask 会跟着模型移动到 GPU。

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # forward 定义“数据进入这一层后怎样流动”；x 是 token 向量序列。
        seq_len = x.size(1)
        # x.size(1) 是当前序列长度，也就是这一批数据里每段文本有多少 token。
        mask = self.causal_mask[:seq_len, :seq_len]
        # 如果当前序列比 block_size 短，就只取 mask 左上角需要的部分。
        out, _ = self.attn(x, x, x, attn_mask=mask, need_weights=False)
        # 自注意力的 query、key、value 都来自 x；need_weights=False 表示不返回注意力权重表。
        # 返回经过注意力处理后的向量，并经过 dropout。
        return self.dropout(out)


class FeedForward(nn.Module):
    # FeedForward 是 Transformer block 里的“小型神经网络”，逐个位置处理向量。
    """The small MLP inside each Transformer block."""

    def __init__(self, n_embd: int, dropout: float) -> None:
        # n_embd 是输入和输出向量维度；dropout 控制随机丢弃比例。
        super().__init__()
        # 初始化 PyTorch 模块。
        self.net = nn.Sequential(
            # Sequential 表示把多个层按顺序串起来执行。
            nn.Linear(n_embd, 4 * n_embd),
            # 第一层 Linear 把向量从 n_embd 扩大到 4 倍，增加表达能力。
            nn.GELU(),
            # GELU 是常见激活函数，让模型能表达非线性关系。
            nn.Linear(4 * n_embd, n_embd),
            # 第二层 Linear 把维度缩回 n_embd，方便和残差连接相加。
            nn.Dropout(dropout),
            # Dropout 帮助模型不要只死记训练数据。
        )
        # 这里结束前馈网络的定义。

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # forward 定义前馈网络怎样处理输入 x。
        # 直接把 x 送进 Sequential，按 Linear -> GELU -> Linear -> Dropout 执行。
        return self.net(x)


class TransformerBlock(nn.Module):
    # 一个 Transformer block 包含注意力、前馈网络、LayerNorm 和残差连接。
    """Self-attention, feed-forward network, residual paths, and LayerNorm."""

    def __init__(self, n_embd: int, n_head: int, block_size: int, dropout: float) -> None:
        # 这里接收构建一个 block 所需的超参数。
        super().__init__()
        # 初始化 PyTorch 模块。
        self.ln1 = nn.LayerNorm(n_embd)
        # 第一层 LayerNorm 让向量数值更稳定，训练更容易。
        self.attn = CausalSelfAttention(n_embd, n_head, block_size, dropout)
        # 创建一个因果自注意力层，让 token 可以参考前面的 token。
        self.ln2 = nn.LayerNorm(n_embd)
        # 第二层 LayerNorm 放在前馈网络前，也用于稳定训练。
        self.ffn = FeedForward(n_embd, dropout)
        # 创建前馈网络，负责对每个位置的向量做进一步加工。

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x 的形状通常是 [batch_size, block_size, n_embd]。
        x = x + self.attn(self.ln1(x))
        # 残差连接：原来的 x 加上注意力的新信息，避免深层网络难训练。
        x = x + self.ffn(self.ln2(x))
        # 再做一次残差连接：原来的 x 加上前馈网络加工后的信息。
        # 返回处理后的 token 向量序列。
        return x


class MiniGPT(nn.Module):
    # MiniGPT 是整个小语言模型：Embedding -> 多个 Transformer block -> 输出预测。
    """A tiny decoder-only Transformer for next-token prediction."""

    def __init__(
        # __init__ 接收模型结构参数。
        self,
        # self 代表当前这个模型对象。
        vocab_size: int,
        # vocab_size 是词表大小，也就是可能预测的 token 种类数。
        block_size: int,
        # block_size 是模型一次最多看多少个 token。
        n_embd: int,
        # n_embd 是每个 token 向量的维度。
        n_head: int,
        # n_head 是注意力头数量。
        n_layer: int,
        # n_layer 是 Transformer block 的层数。
        dropout: float,
        # dropout 是随机丢弃比例。
    ) -> None:
        # -> None 表示这个函数不返回值。
        super().__init__()
        # 初始化 PyTorch 模块。
        self.block_size = block_size
        # 保存 block_size，生成文本时也要用它限制上下文长度。
        self.token_embedding = nn.Embedding(vocab_size, n_embd)
        # token_embedding 把整数 token 转成向量，例如 17 -> [0.1, -0.3, ...]。
        self.position_embedding = nn.Embedding(block_size, n_embd)
        # position_embedding 告诉模型每个 token 在序列中的位置。
        self.blocks = nn.Sequential(
            # blocks 是一串 TransformerBlock。
            *[
                # 星号 * 会把列表里的 block 展开，交给 Sequential。
                TransformerBlock(n_embd, n_head, block_size, dropout)
                # 每一个 TransformerBlock 都有注意力和前馈网络。
                for _ in range(n_layer)
                # range(n_layer) 表示创建 n_layer 个相同结构的 block。
            ]
            # 列表推导结束。
        )
        # Sequential 创建完成。
        self.ln_f = nn.LayerNorm(n_embd)
        # 最后的 LayerNorm 让输出向量更稳定。
        self.head = nn.Linear(n_embd, vocab_size)
        # head 把每个位置的向量变成 vocab_size 个分数，表示下一个 token 的可能性。

    def forward(
        # forward 是模型训练和推理都会调用的核心函数。
        self,
        # self 是当前模型对象。
        idx: torch.Tensor,
        # idx 是输入 token，形状通常是 [batch_size, seq_len]。
        targets: torch.Tensor | None = None,
        # targets 是正确答案；训练时有，生成文本时可以没有。
    ) -> tuple[torch.Tensor, torch.Tensor | None]:
        # 返回值是 logits 和 loss；如果没有 targets，loss 就是 None。
        batch_size, seq_len = idx.shape
        # idx.shape 拆出 batch_size 和序列长度 seq_len。
        if seq_len > self.block_size:
            # 如果输入太长，位置 embedding 不够用，所以直接报错。
            raise ValueError(f"Sequence length {seq_len} exceeds {self.block_size}.")
            # raise 会停止程序，并告诉使用者哪里错了。

        positions = torch.arange(seq_len, device=idx.device)
        # positions 是 [0, 1, 2, ...]，表示每个 token 的位置编号。
        x = self.token_embedding(idx) + self.position_embedding(positions)[None, :, :]
        # token 向量加位置向量，模型才知道“是什么 token”和“在第几个位置”。
        x = self.blocks(x)
        # 把向量序列送进多个 Transformer block。
        x = self.ln_f(x)
        # 最后再做一次 LayerNorm。
        logits = self.head(x)
        # logits 是未归一化分数，形状是 [batch_size, seq_len, vocab_size]。

        loss = None
        # 先把 loss 设成 None；如果 targets 存在，下面再计算真实 loss。
        if targets is not None:
            # 只有训练或评估时才需要计算 loss。
            loss = F.cross_entropy(
                # cross_entropy 会比较模型预测分数和正确答案。
                logits.reshape(batch_size * seq_len, logits.size(-1)),
                # reshape 把前两个维度合并，变成 [所有位置数量, vocab_size]。
                targets.reshape(batch_size * seq_len),
                # targets 也展平成 [所有位置数量]，每个位置一个正确 token。
            )
            # cross_entropy 的结果是一个数字，越小表示预测越接近答案。
        # 返回预测分数和损失值。
        return logits, loss

    @torch.no_grad()
    # 生成文本不需要训练梯度；no_grad 可以节省显存和计算。
    def generate(
        # generate 根据 prompt 一个 token 一个 token 往后续写。
        self,
        # self 是模型对象。
        idx: torch.Tensor,
        # idx 是当前已有 token。
        max_new_tokens: int,
        # max_new_tokens 表示最多生成多少个新 token。
        temperature: float,
        # temperature 控制随机性；越高越随机，越低越保守。
        generator: torch.Generator,
        # generator 是生成专用随机数发生器，不会改变训练抽样顺序。
    ) -> torch.Tensor:
        # 返回包含原始 prompt 和新生成 token 的张量。
        for _ in range(max_new_tokens):
            # 每次循环生成一个新 token。
            idx_cond = idx[:, -self.block_size :]
            # 只保留最后 block_size 个 token，因为模型上下文窗口有限。
            logits, _ = self(idx_cond)
            # 调用 forward 得到预测分数；这里不需要 loss。
            logits = logits[:, -1, :] / max(temperature, 1e-6)
            # 只看最后一个位置的预测；除以 temperature 调整随机程度。
            probs = F.softmax(logits, dim=-1)
            # softmax 把分数变成概率，所有 token 概率加起来等于 1。
            next_idx = torch.multinomial(
                probs, num_samples=1, generator=generator
            )
            # multinomial 按概率抽一个 token，而不是总选最大概率 token。
            idx = torch.cat((idx, next_idx), dim=1)
            # 把新 token 接到原序列后面，作为下一轮输入。
        # 循环结束后返回完整 token 序列。
        return idx


def parse_args() -> argparse.Namespace:
    # parse_args 负责定义和读取所有命令行参数。
    parser = argparse.ArgumentParser(
        description="训练或加载一个面向初学者的字符级 Mini GPT。"
    )
    # ArgumentParser 会自动生成 `--help` 帮助信息。
    parser.add_argument(
        "--dataset",
        choices=["wikitext2", "tiny"],
        default="tiny",
        help="训练数据：tiny 为内置小文本，wikitext2 为仓库附带数据。",
    )
    # --dataset 选择用真实 WikiText-2，还是用内置 tiny 小数据；默认 tiny，第一次运行更稳。
    parser.add_argument(
        "--data-dir", type=Path, default=Path("data"), help="训练数据目录。"
    )
    # --data-dir 指定下载数据放在哪里。
    parser.add_argument(
        "--download-url", default=WIKITEXT2_TRAIN_URL, help="训练集备用下载地址。"
    )
    # --download-url 指定训练集下载地址，默认是 PyTorch 示例仓库里的 WikiText-2。
    parser.add_argument(
        "--validation-url", default=WIKITEXT2_VAL_URL, help="验证集备用下载地址。"
    )
    # --validation-url 指定验证集下载地址。
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("output/tiny_default"),
        help="保存指标、曲线、生成文本和模型的目录。",
    )
    # --output-dir 指定实验结果写到哪个目录；统一放在 output/ 下，便于忽略生成文件。
    parser.add_argument(
        "--max-train-chars",
        type=int,
        default=100_000,
        help="最多读取多少个训练字符。",
    )
    # --max-train-chars 限制本次训练最多读取多少个训练字符，避免课堂实验太慢。
    parser.add_argument(
        "--max-val-chars",
        type=int,
        default=20_000,
        help="最多读取多少个验证字符。",
    )
    # --max-val-chars 限制验证文本长度。
    parser.add_argument(
        "--batch-size", type=int, default=32, help="每一步同时训练多少段文本。"
    )
    # --batch-size 表示一次训练同时看多少段文本。
    parser.add_argument(
        "--block-size", type=int, default=64, help="每段文本包含多少个 token。"
    )
    # --block-size 表示每段文本有多少个 token。
    parser.add_argument(
        "--max-steps", type=int, default=200, help="训练参数更新次数。"
    )
    # --max-steps 表示训练多少步；步数越多通常越慢，也可能学得更好。
    parser.add_argument(
        "--eval-interval", type=int, default=50, help="每隔多少步评估一次。"
    )
    # --eval-interval 表示每隔多少步评估一次 train/val loss。
    parser.add_argument(
        "--eval-batches", type=int, default=10, help="每次评估平均多少批样本。"
    )
    # --eval-batches 表示评估时抽多少批数据求平均，越大越稳定但越慢。
    parser.add_argument(
        "--n-layer", type=int, default=2, help="Transformer Block 层数。"
    )
    # --n-layer 是 Transformer block 层数。
    parser.add_argument("--n-head", type=int, default=4, help="注意力头数量。")
    # --n-head 是多头注意力的头数。
    parser.add_argument(
        "--n-embd", type=int, default=64, help="每个 token 的向量维度。"
    )
    # --n-embd 是 token 向量维度。
    parser.add_argument(
        "--dropout", type=float, default=0.1, help="训练时随机丢弃比例。"
    )
    # --dropout 是随机丢弃比例。
    parser.add_argument(
        "--learning-rate", type=float, default=3e-4, help="Adam 学习率。"
    )
    # --learning-rate 是优化器每次更新参数的步子大小。
    parser.add_argument("--seed", type=int, default=42, help="实验随机种子。")
    # --seed 是随机种子，固定后实验更容易复现。
    parser.add_argument("--prompt", default="The", help="生成文本的开头。")
    # --prompt 是生成文本时的开头。
    parser.add_argument(
        "--generate-tokens", type=int, default=160, help="生成多少个新 token。"
    )
    # --generate-tokens 表示训练前后各生成多少个 token。
    parser.add_argument(
        "--temperature", type=float, default=0.9, help="生成随机性，必须大于 0。"
    )
    # --temperature 控制生成文本的随机性。
    parser.add_argument(
        "--device",
        choices=["auto", "cpu", "cuda"],
        default="auto",
        help="计算设备；auto 会优先选择 CUDA。",
    )
    # --device 选择 CPU、CUDA GPU，或自动判断。
    parser.add_argument(
        "--checkpoint",
        type=Path,
        help="加载已有 model.pt，只执行推理，不重新训练。",
    )
    # --checkpoint 用来演示“保存模型 -> 重新加载 -> 推理”的闭环。
    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="删除已有实验子目录及其中全部内容，然后重新创建。",
    )
    # 默认拒绝写入非空输出目录，避免新旧实验结果混在一起。
    # parse_args 会读取用户在命令行输入的参数，并返回 args 对象。
    return parser.parse_args()


def validate_args(args: argparse.Namespace) -> None:
    # validate_args 集中检查参数，让错误信息更像人话。
    positive_int_fields = [
        # 这些参数必须是正整数，否则训练没有意义，或者会出现难懂的 Python 报错。
        "batch_size",
        # batch_size 必须大于 0。
        "block_size",
        # block_size 必须大于 0。
        "eval_interval",
        # eval_interval 必须大于 0；否则 step % eval_interval 会除以 0。
        "eval_batches",
        # eval_batches 必须大于 0；否则评估时无法求平均。
        "n_layer",
        # n_layer 必须大于 0；至少要有一个 Transformer block。
        "n_head",
        # n_head 必须大于 0。
        "n_embd",
        # n_embd 必须大于 0。
        "generate_tokens",
        # generate_tokens 必须大于 0，才会生成新文本。
    ]
    # 上面的列表结束。
    for field in positive_int_fields:
        # 逐个检查这些参数。
        value = getattr(args, field)
        # getattr(args, field) 根据字段名取出参数值。
        if value <= 0:
            # 如果不是正整数，就给出清楚提示。
            raise SystemExit(f"--{field.replace('_', '-')} must be a positive integer.")
            # replace 把 Python 变量名里的下划线换成命令行参数里的短横线。

    if args.max_steps < 0:
        # max_steps 可以是 0，表示只评估不训练；但不能是负数。
        raise SystemExit("--max-steps must be 0 or a positive integer.")
        # 给出直接可理解的错误信息。
    if args.max_train_chars <= 0 or args.max_val_chars <= 0:
        # 训练和验证文本长度都必须大于 0。
        raise SystemExit("--max-train-chars and --max-val-chars must be positive.")
        # 给出直接可理解的错误信息。
    if args.n_embd % args.n_head != 0:
        # 多头注意力要求 embedding 维度能被 head 数整除。
        raise SystemExit("--n-embd must be divisible by --n-head.")
        # 如果不能整除，就给出明确错误信息。
    if args.dropout < 0 or args.dropout >= 1:
        # dropout 通常是 [0, 1) 范围内的小数。
        raise SystemExit("--dropout must be >= 0 and < 1.")
        # 给出直接可理解的错误信息。
    if args.learning_rate <= 0:
        # 学习率必须大于 0，参数才会向某个方向更新。
        raise SystemExit("--learning-rate must be positive.")
        # 给出直接可理解的错误信息。
    if args.temperature <= 0:
        # temperature 必须大于 0，才能用于除法缩放 logits。
        raise SystemExit("--temperature must be positive.")
        # 给出直接可理解的错误信息。
    if len(args.prompt) == 0:
        # 空 prompt 没有任何起始 token，生成函数就不知道从哪里开始。
        raise SystemExit('--prompt must not be empty. Try --prompt "The".')
        # 给出一个可以直接复制的例子。
    if args.checkpoint is not None and not args.checkpoint.is_file():
        # 推理模式必须指向已经存在的 model.pt。
        raise SystemExit(f"Checkpoint does not exist: {args.checkpoint}")
        # 提前报错比进入 torch.load 后再出现底层异常更容易理解。


def download_file(url: str, path: Path) -> None:
    # download_file 把一个 URL 下载到本地 path。
    print(f"Downloading {url}")
    # 打印下载地址，让使用者知道程序正在做什么。
    urllib.request.urlretrieve(url, path)
    # urlretrieve 执行真正的下载。
    print(f"Downloaded: {path}")
    # 打印本地保存位置。


def download_wikitext2(
    # download_wikitext2 负责准备 WikiText-2 的训练集和验证集。
    data_dir: Path,
    # data_dir 是数据目录。
    train_url: str,
    # train_url 是训练集 URL。
    validation_url: str,
    # validation_url 是验证集 URL。
) -> tuple[Path, Path]:
    # 返回训练文件路径和验证文件路径。
    raw_dir = data_dir / "wikitext-2"
    # raw_dir 是本地数据目录，例如 data/wikitext-2。
    train_file = raw_dir / "train.txt"
    # train_file 是本地训练集文件路径。
    val_file = raw_dir / "valid.txt"
    # val_file 是本地验证集文件路径。
    if train_file.exists() and val_file.exists():
        # 如果两个文件都已经存在，就不重复下载。
        print(f"WikiText-2 already exists: {raw_dir}")
        # 告诉使用者数据已经准备好。
        # 直接返回已有文件路径。
        return train_file, val_file

    raw_dir.mkdir(parents=True, exist_ok=True)
    # 创建数据目录；parents=True 表示父目录不存在也一起创建。
    if not train_file.exists():
        # 如果训练文件不存在，就下载它。
        download_file(train_url, train_file)
        # 调用上面的下载函数。
    if not val_file.exists():
        # 如果验证文件不存在，就下载它。
        download_file(validation_url, val_file)
        # 调用上面的下载函数。
    print(f"Data ready: {raw_dir}")
    # 告诉使用者数据已经准备完毕。
    # 返回两个本地文件路径。
    return train_file, val_file


def load_texts(args: argparse.Namespace) -> tuple[str, str, dict[str, str]]:
    # load_texts 根据参数读取训练文本和验证文本。
    if args.dataset == "tiny":
        # tiny 模式不需要网络，适合先确认程序能跑。
        train_text = (TINY_TRAIN_TEXT.strip() + "\n") * 100
        # 把内置训练文本重复 100 次，让它长度足够训练。
        val_text = (TINY_VAL_TEXT.strip() + "\n") * 25
        # 把内置验证文本重复 25 次。
        source = {"dataset": "tiny", "train_file": "built-in", "val_file": "built-in"}
        # source 记录数据来源，后面会写进 metrics.json。
        # 返回训练文本、验证文本、来源说明。
        return train_text, val_text, source

    train_file, val_file = download_wikitext2(
        # 如果不是 tiny，就准备 WikiText-2 文件。
        args.data_dir, args.download_url, args.validation_url
        # 把数据目录和两个 URL 传进去。
    )
    # download_wikitext2 返回本地训练文件和验证文件。
    train_text = train_file.read_text(encoding="utf-8")[: args.max_train_chars]
    # 读取训练文本，并截取前 max_train_chars 个字符。
    val_text = val_file.read_text(encoding="utf-8")[: args.max_val_chars]
    # 读取验证文本，并截取前 max_val_chars 个字符。
    source = {
        # source 是一个字典，用来记录数据从哪里来。
        "dataset": "wikitext2",
        # 记录数据集名称。
        "train_file": str(train_file),
        # 记录训练文件路径；str 把 Path 转成字符串。
        "val_file": str(val_file),
        # 记录验证文件路径。
    }
    # source 字典结束。
    # 返回训练文本、验证文本、来源说明。
    return train_text, val_text, source


def make_tensor(text: str, tokenizer: CharTokenizer) -> torch.Tensor:
    # make_tensor 把普通字符串变成 PyTorch 张量。
    # tokenizer.encode 得到整数列表；torch.tensor 把它变成模型可用的张量。
    return torch.tensor(tokenizer.encode(text), dtype=torch.long)


def get_batch(
    # get_batch 从长文本 token 中随机抽一批训练样本。
    data: torch.Tensor,
    # data 是整段文本对应的 token 张量。
    batch_size: int,
    # batch_size 表示一次抽多少段文本。
    block_size: int,
    # block_size 表示每段文本长度。
    device: torch.device,
    # device 表示数据要放到 CPU 还是 GPU。
    generator: torch.Generator,
    # generator 决定随机起点；训练和评估使用不同 generator，互不干扰。
) -> tuple[torch.Tensor, torch.Tensor]:
    # 返回 x 和 y；x 是输入，y 是正确答案。
    if len(data) < block_size + 1:
        # 数据太短时，无法切出输入和下一个 token 答案。
        raise ValueError("Dataset is too small for the selected block size.")
        # 直接报错，让使用者调小 block_size 或换更长数据。

    starts = torch.randint(
        0, len(data) - block_size, (batch_size,), generator=generator
    )
    # 随机生成 batch_size 个起点；torch.randint 的上界不包含，所以这里能覆盖最后一个合法片段。
    x = torch.stack([data[start : start + block_size] for start in starts])
    # x 是输入片段，例如 token 0 到 63。
    y = torch.stack([data[start + 1 : start + block_size + 1] for start in starts])
    # y 是答案片段，比 x 向右移动一格，例如 token 1 到 64。
    # 把 x 和 y 移动到 CPU/GPU，并返回。
    return x.to(device), y.to(device)


@torch.no_grad()
# 评估 loss 时不训练参数，所以关闭梯度计算，节省资源。
def estimate_loss(
    # estimate_loss 在训练集和验证集上估计平均 loss。
    model: MiniGPT,
    # model 是要评估的语言模型。
    train_data: torch.Tensor,
    # train_data 是训练 token。
    val_data: torch.Tensor,
    # val_data 是验证 token。
    args: argparse.Namespace,
    # args 里有 batch_size、block_size、eval_batches 等参数。
    device: torch.device,
    # device 表示评估用 CPU 还是 GPU。
) -> tuple[float, float]:
    # 返回 train_loss 和 val_loss。
    model.eval()
    # eval 模式会关闭 dropout，让评估更稳定。
    results = []
    # results 用来保存训练集和验证集的平均 loss。
    datasets_and_seeds = (
        (train_data, args.seed + 100),
        (val_data, args.seed + 101),
    )
    # 每次评估都从相同种子重新开始，因此不同 step 比较的是同一组抽样位置。
    for data, seed in datasets_and_seeds:
        # 先评估训练集，再评估验证集。
        eval_generator = torch.Generator().manual_seed(seed)
        # 评估 generator 只负责 CPU 上的随机切片，不会改变训练抽样顺序。
        losses = []
        # losses 保存多批数据的 loss。
        for _ in range(args.eval_batches):
            # 多抽几批数据，求平均更稳定。
            xb, yb = get_batch(
                data,
                args.batch_size,
                args.block_size,
                device,
                eval_generator,
            )
            # 从当前数据集中抽一批输入 xb 和答案 yb。
            _, loss = model(xb, yb)
            # 调用模型，得到 loss；logits 这里不需要，所以用 _ 接住。
            assert loss is not None
            # assert 告诉 Python：这里的 loss 必须存在，否则说明代码逻辑错了。
            losses.append(loss.item())
            # loss.item() 把 PyTorch 标量转成普通 Python 数字。
        results.append(sum(losses) / len(losses))
        # 把多批 loss 求平均，加入 results。
    model.train()
    # 恢复训练模式，后面的训练循环还要使用 dropout。
    # results[0] 是训练集 loss，results[1] 是验证集 loss。
    return results[0], results[1]


def safe_perplexity(loss: float) -> float:
    # safe_perplexity 把 cross entropy loss 转成困惑度 perplexity。
    try:
        # perplexity = e 的 loss 次方；越低表示模型越不困惑。
        return math.exp(loss)
    except OverflowError:
        # 只有真正发生浮点溢出时才使用无穷大。
        return float("inf")


def generate_text(
    # generate_text 用模型从 prompt 开始生成一段文本。
    model: MiniGPT,
    # model 是训练前或训练后的模型。
    tokenizer: CharTokenizer,
    # tokenizer 负责字符串和 token 互转。
    prompt: str,
    # prompt 是生成文本的开头。
    args: argparse.Namespace,
    # args 里有 generate_tokens 和 temperature。
    device: torch.device,
    # device 表示生成时用 CPU 还是 GPU。
) -> str:
    # 返回生成后的字符串。
    model.eval()
    # 生成时用 eval 模式，让 dropout 不再随机影响输出。
    token_ids = tokenizer.encode(prompt)
    # 把 prompt 转成 token 编号。
    unknown_chars = sorted({char for char in prompt if char not in tokenizer.stoi})
    # 如果 prompt 中有词表外字符，它们都会变成同一个 <unk>，生成结果会难以解释。
    if unknown_chars:
        shown = " ".join(repr(char) for char in unknown_chars)
        raise SystemExit(f"Prompt contains characters outside the vocabulary: {shown}")
    generation_generator = torch.Generator(device=device).manual_seed(args.seed + 200)
    # 每次生成都使用相同专用种子，训练前后文本的随机抽样条件保持一致。
    idx = torch.tensor([token_ids], dtype=torch.long, device=device)
    # 把 token 编号变成形状为 [1, prompt_len] 的张量，并放到对应设备。
    out = model.generate(
        idx,
        args.generate_tokens,
        args.temperature,
        generation_generator,
    )
    # 调用模型的 generate 方法生成新 token。
    model.train()
    # 生成结束后恢复训练模式。
    # out[0] 取出第一条生成结果；tolist 转成列表；decode 转回字符串。
    return tokenizer.decode(out[0].tolist())


def write_loss_history(history: list[dict[str, float]], output_dir: Path) -> Path:
    # write_loss_history 把训练过程中的 loss 写成 CSV 表格。
    path = output_dir / "loss_history.csv"
    # path 是输出表格文件路径。
    with path.open("w", encoding="utf-8", newline="") as csv_file:
        # with 会自动关闭文件；newline="" 可以避免 CSV 多出空行。
        writer = csv.DictWriter(
            # DictWriter 可以把字典列表写成 CSV。
            csv_file,
            # csv_file 是要写入的文件对象。
            fieldnames=["step", "train_loss", "val_loss", "train_ppl", "val_ppl"],
            # fieldnames 指定 CSV 的列名和顺序。
        )
        # DictWriter 创建完成。
        writer.writeheader()
        # 写入表头。
        for row in history:
            # 遍历每一次评估记录。
            writer.writerow(row)
            # 把当前记录写成一行。
    # 返回 CSV 文件路径，方便后面写进 metrics.json。
    return path


def scale_points(
    # scale_points 把 loss 数值映射到 SVG 图中的 y 坐标。
    values: list[float],
    # values 是一组 loss 数值。
    min_value: float,
    # min_value 是图中最低 loss。
    max_value: float,
    # max_value 是图中最高 loss。
    height: int,
    # height 是 SVG 总高度。
    top: int,
    # top 是上边距。
    bottom: int,
    # bottom 是下边距。
) -> list[float]:
    # 返回每个 loss 对应的 y 坐标。
    if max_value == min_value:
        # 如果所有 loss 一样，就没法按比例缩放。
        # 这种情况下把所有点放在图中间。
        return [(top + height - bottom) / 2 for _ in values]
    drawable_height = height - top - bottom
    # drawable_height 是真正能画曲线的高度。
    return [
        # 用列表推导式给每个 value 计算 y 坐标。
        top + (max_value - value) / (max_value - min_value) * drawable_height
        # loss 越大，点越靠上；loss 越小，点越靠下。
        for value in values
        # 遍历所有 loss。
    ]
    # 返回 y 坐标列表。


def write_loss_curve_svg(history: list[dict[str, float]], output_dir: Path) -> Path:
    # write_loss_curve_svg 不依赖 matplotlib，直接写一个简单 SVG 学习曲线。
    width = 760
    # SVG 图片宽度。
    height = 420
    # SVG 图片高度。
    left = 70
    # 左边距，留给 y 轴文字。
    right = 30
    # 右边距。
    top = 35
    # 上边距，留给标题。
    bottom = 60
    # 下边距，留给 x 轴文字。
    path = output_dir / "loss_curve.svg"
    # 输出 SVG 文件路径。

    steps = [row["step"] for row in history]
    # 取出所有评估 step。
    train = [row["train_loss"] for row in history]
    # 取出所有训练 loss。
    val = [row["val_loss"] for row in history]
    # 取出所有验证 loss。
    min_step, max_step = min(steps), max(steps)
    # 找出 step 的最小值和最大值，用来缩放 x 坐标。
    min_loss, max_loss = min(train + val), max(train + val)
    # 找出所有 loss 的最小值和最大值，用来缩放 y 坐标。
    if min_loss == max_loss:
        # 如果所有 loss 一样，就给上下各留一点空间。
        min_loss -= 1
        # 最小值向下扩一点。
        max_loss += 1
        # 最大值向上扩一点。

    drawable_width = width - left - right
    # drawable_width 是真正能画曲线的宽度。
    if max_step == min_step:
        # 如果只有一个 step，就把点放在中间。
        xs = [left + drawable_width / 2 for _ in steps]
        # 所有点的 x 坐标都取中间。
    else:
        # 如果有多个 step，就按比例映射到 x 轴。
        xs = [
            # 列表推导式计算每个 step 的 x 坐标。
            left + (step - min_step) / (max_step - min_step) * drawable_width
            # step 越大，点越靠右。
            for step in steps
            # 遍历所有 step。
        ]
        # x 坐标列表计算完成。
    train_y = scale_points(train, min_loss, max_loss, height, top, bottom)
    # 把训练 loss 转成 y 坐标。
    val_y = scale_points(val, min_loss, max_loss, height, top, bottom)
    # 把验证 loss 转成 y 坐标。

    def polyline(ys: list[float]) -> str:
        # polyline 把一串 x/y 坐标转成 SVG 需要的 "x,y x,y" 文本。
        # zip(xs, ys) 把 x 和 y 配对；join 把点连成字符串。
        return " ".join(f"{x:.1f},{y:.1f}" for x, y in zip(xs, ys))

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">
  <rect width="100%" height="100%" fill="white"/>
  <text x="{width / 2}" y="22" text-anchor="middle" font-family="sans-serif" font-size="18">Mini Transformer LM Loss Curve</text>
  <line x1="{left}" y1="{height - bottom}" x2="{width - right}" y2="{height - bottom}" stroke="#333"/>
  <line x1="{left}" y1="{top}" x2="{left}" y2="{height - bottom}" stroke="#333"/>
  <text x="{width / 2}" y="{height - 16}" text-anchor="middle" font-family="sans-serif" font-size="13">training step</text>
  <text x="18" y="{height / 2}" transform="rotate(-90 18 {height / 2})" text-anchor="middle" font-family="sans-serif" font-size="13">cross entropy loss</text>
  <text x="{left}" y="{height - bottom + 20}" text-anchor="middle" font-family="sans-serif" font-size="11">{min_step:.0f}</text>
  <text x="{width - right}" y="{height - bottom + 20}" text-anchor="middle" font-family="sans-serif" font-size="11">{max_step:.0f}</text>
  <text x="{left - 8}" y="{top + 4}" text-anchor="end" font-family="sans-serif" font-size="11">{max_loss:.3f}</text>
  <text x="{left - 8}" y="{height - bottom + 4}" text-anchor="end" font-family="sans-serif" font-size="11">{min_loss:.3f}</text>
  <polyline points="{polyline(train_y)}" fill="none" stroke="#2563eb" stroke-width="3"/>
  <polyline points="{polyline(val_y)}" fill="none" stroke="#dc2626" stroke-width="3"/>
  <rect x="{width - 190}" y="{top}" width="155" height="54" fill="white" stroke="#ddd"/>
  <line x1="{width - 175}" y1="{top + 18}" x2="{width - 135}" y2="{top + 18}" stroke="#2563eb" stroke-width="3"/>
  <text x="{width - 126}" y="{top + 22}" font-family="sans-serif" font-size="12">train loss</text>
  <line x1="{width - 175}" y1="{top + 39}" x2="{width - 135}" y2="{top + 39}" stroke="#dc2626" stroke-width="3"/>
  <text x="{width - 126}" y="{top + 43}" font-family="sans-serif" font-size="12">val loss</text>
</svg>
"""
    # 上面的大字符串是一张 SVG 图片；每一行都是图形元素，不是 Python 逻辑。
    path.write_text(svg, encoding="utf-8")
    # 把 SVG 字符串写入文件。
    # 返回 SVG 文件路径。
    return path


def choose_device(device_arg: str) -> torch.device:
    # choose_device 根据命令行参数决定使用 CPU 还是 GPU。
    if device_arg == "cuda":
        # 如果用户明确要求 CUDA，就检查 GPU 是否可用。
        if not torch.cuda.is_available():
            # 如果 CUDA 不可用，继续跑会报更难懂的错，所以这里提前停止。
            raise SystemExit("CUDA was requested, but torch.cuda.is_available() is False.")
            # SystemExit 会用清楚的信息结束程序。
        # 返回 CUDA 设备。
        return torch.device("cuda")
    if device_arg == "cpu":
        # 如果用户明确要求 CPU，就使用 CPU。
        # 返回 CPU 设备。
        return torch.device("cpu")
    # auto 模式：有 GPU 就用 GPU，没有就用 CPU。
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def jsonable_args(args: argparse.Namespace) -> dict[str, object]:
    # jsonable_args 把命令行参数转成 JSON 能保存的普通数据。
    result: dict[str, object] = {}
    # result 是最终要返回的字典。
    for key, value in vars(args).items():
        # vars(args) 把 args 对象转成字典；items() 逐个取出键和值。
        if isinstance(value, Path):
            # Path 对象不能直接写进 JSON，需要先转成字符串。
            result[key] = str(value)
            # 保存字符串版本的路径。
        else:
            # 普通数字、字符串、浮点数可以直接保存。
            result[key] = value
            # 直接复制到 result。
    # 返回 JSON 友好的参数字典。
    return result


def prepare_output_dir(output_dir: Path, overwrite: bool) -> Path:
    # prepare_output_dir 防止学生不小心把上一轮实验静默覆盖。
    project_root = Path(__file__).resolve().parent
    # 无论从哪个工作目录启动脚本，都以脚本所在仓库作为项目根目录。
    output_root_path = project_root / "output"
    # 先保留尚未 resolve 的真实路径，检查它是否被替换成软链接。
    if output_root_path.is_symlink():
        # 禁止通过 output 软链接把生成或删除操作引到项目外部。
        raise SystemExit("The project output/ folder must not be a symbolic link.")
    output_root = output_root_path.resolve()
    # 所有生成文件只能位于仓库的 output/ 内。
    resolved_dir = (
        output_dir.resolve()
        if output_dir.is_absolute()
        else (project_root / output_dir).resolve()
    )
    # 相对路径锚定到项目根目录，避免从其他目录运行时输出位置变化。
    if resolved_dir == output_root or output_root not in resolved_dir.parents:
        # 要求使用 output/ 下的实验子目录，例如 output/tiny_smoke。
        raise SystemExit(
            "--output-dir must be a subdirectory inside the project output/ folder."
        )
    if resolved_dir.exists() and any(resolved_dir.iterdir()):
        # 非空目录说明这里已有一轮实验结果。
        if not overwrite:
            raise SystemExit(
                f"Output directory is not empty: {resolved_dir}\n"
                "Choose a new --output-dir, or add --overwrite."
            )
        shutil.rmtree(resolved_dir)
        # 显式 --overwrite 时清理整个实验子目录，避免新旧文件混合。
    resolved_dir.mkdir(parents=True, exist_ok=True)
    # 目录不存在时创建，存在时保留。
    return resolved_dir
    # 返回绝对路径，后续所有文件都写到同一位置。


def load_checkpoint_and_generate(
    args: argparse.Namespace, device: torch.device
) -> None:
    # 这个函数演示“加载保存的模型 -> 重建结构 -> 独立推理”。
    assert args.checkpoint is not None
    # 只有传入 --checkpoint 时才会调用这里。
    checkpoint = torch.load(
        args.checkpoint,
        map_location=device,
        weights_only=True,
    )
    # map_location 让 CUDA 保存的模型也能在 CPU 上加载。
    saved_args = checkpoint["args"]
    # checkpoint 中保存了训练时的模型结构参数。
    tokenizer = CharTokenizer.from_vocab(checkpoint["vocab"])
    # 使用保存的词表恢复完全相同的 token 编号。
    model = MiniGPT(
        vocab_size=tokenizer.vocab_size,
        block_size=int(saved_args["block_size"]),
        n_embd=int(saved_args["n_embd"]),
        n_head=int(saved_args["n_head"]),
        n_layer=int(saved_args["n_layer"]),
        dropout=float(saved_args["dropout"]),
    ).to(device)
    # 必须先重建相同结构，才能装入保存的参数。
    model.load_state_dict(checkpoint["model_state_dict"])
    # 把训练好的权重放回模型。
    generated = generate_text(model, tokenizer, args.prompt, args, device)
    # 使用当前命令指定的 prompt、temperature 和生成长度执行推理。
    args.output_dir = prepare_output_dir(args.output_dir, args.overwrite)
    # 推理结果也统一写入 output/ 下。
    output_path = args.output_dir / "generated_inference.txt"
    # 独立推理使用单独文件名，和训练前后样例区分。
    output_path.write_text(generated, encoding="utf-8")
    # 保存推理文本。
    print(f"device: {device}")
    print(f"checkpoint: {args.checkpoint}")
    print(f"inference output: {output_path}")
    print("\n--- generated from checkpoint ---")
    print(generated)
    # 同时在终端显示结果，学生无需先寻找文件。


def main() -> None:
    # main 是程序入口，把下载、训练、评估、保存结果串起来。
    args = parse_args()
    # 读取命令行参数。
    validate_args(args)
    # 先检查参数是否合法；这样初学者看到的是清楚错误，而不是底层异常。

    random.seed(args.seed)
    # 设置 Python 随机种子。
    torch.manual_seed(args.seed)
    # 设置 PyTorch 随机种子。
    device = choose_device(args.device)
    # 根据参数选择 CPU 或 GPU。
    if args.checkpoint is not None:
        # 传入 checkpoint 时只做推理，不读取训练数据，也不更新参数。
        load_checkpoint_and_generate(args, device)
        return
        # 推理结束后退出 main，不进入下面的训练流程。
    args.output_dir = prepare_output_dir(args.output_dir, args.overwrite)
    # 训练前准备空输出目录，避免混入旧实验文件。

    train_text, val_text, source = load_texts(args)
    # 读取训练文本、验证文本和数据来源说明。
    tokenizer = CharTokenizer(train_text)
    # 用训练文本建立字符级 tokenizer。
    train_data = make_tensor(train_text, tokenizer)
    # 把训练文本转成 token 张量。
    val_data = make_tensor(val_text, tokenizer)
    # 把验证文本转成 token 张量。

    model = MiniGPT(
        # 创建 MiniGPT 模型。
        vocab_size=tokenizer.vocab_size,
        # 模型输出类别数等于词表大小。
        block_size=args.block_size,
        # 设置上下文长度。
        n_embd=args.n_embd,
        # 设置 embedding 维度。
        n_head=args.n_head,
        # 设置注意力头数。
        n_layer=args.n_layer,
        # 设置 Transformer block 层数。
        dropout=args.dropout,
        # 设置 dropout。
    ).to(device)
    # `.to(device)` 把模型移动到 CPU 或 GPU。
    optimizer = torch.optim.Adam(model.parameters(), lr=args.learning_rate)
    # Adam 优化器负责根据梯度更新模型参数。
    train_generator = torch.Generator().manual_seed(args.seed + 10)
    # 训练批次使用独立随机源，不受评估次数或生成长度影响。

    print(f"device: {device}")
    # 打印当前使用的设备。
    print(f"dataset: {source['dataset']}")
    # 打印数据集名称。
    print(f"train characters: {len(train_text):,}")
    # 打印训练字符数。
    print(f"validation characters: {len(val_text):,}")
    # 打印验证字符数。
    print(f"vocab size: {tokenizer.vocab_size}")
    # 打印词表大小。
    print(f"parameters: {sum(p.numel() for p in model.parameters()):,}")
    # 打印模型参数量；numel 表示一个张量里有多少个数字。

    before_text = generate_text(model, tokenizer, args.prompt, args, device)
    # 在训练前先生成一次文本，作为对比。
    (args.output_dir / "generated_before.txt").write_text(before_text, encoding="utf-8")
    # 把训练前生成文本写入文件。

    history: list[dict[str, float]] = []
    # history 用来记录每次评估的 loss 和 perplexity。
    for step in range(args.max_steps + 1):
        # 训练循环；+1 是为了包含 step 0 和最后一步评估。
        if step % args.eval_interval == 0 or step == args.max_steps:
            # 到达评估间隔或最后一步时，评估一次 loss。
            train_loss, val_loss = estimate_loss(
                # 调用评估函数，返回训练集和验证集 loss。
                model, train_data, val_data, args, device
                # 把模型、数据、参数和设备传进去。
            )
            # estimate_loss 执行结束，得到两个 loss。
            row = {
                # row 保存这一时刻的指标。
                "step": float(step),
                # 当前训练步数。
                "train_loss": train_loss,
                # 训练集 loss。
                "val_loss": val_loss,
                # 验证集 loss。
                "train_ppl": safe_perplexity(train_loss),
                # 训练集 perplexity。
                "val_ppl": safe_perplexity(val_loss),
                # 验证集 perplexity。
            }
            # row 字典结束。
            history.append(row)
            # 把这一行指标加入历史记录。
            print(
                # 分多行写 print，方便格式清楚。
                f"step {step:4d}: "
                # 打印 step，:4d 表示宽度为 4 的整数。
                f"train loss {train_loss:.4f}, val loss {val_loss:.4f}, "
                # 打印训练和验证 loss，保留 4 位小数。
                f"val ppl {row['val_ppl']:.2f}"
                # 打印验证 perplexity，保留 2 位小数。
            )
            # print 调用结束。

        if step == args.max_steps:
            # 如果已经到最后一步，只评估不再训练。
            break
            # 跳出训练循环。

        xb, yb = get_batch(
            train_data,
            args.batch_size,
            args.block_size,
            device,
            train_generator,
        )
        # 随机抽一批训练样本；xb 是输入，yb 是正确答案。
        _, loss = model(xb, yb)
        # 前向传播：模型根据 xb 预测 yb，并计算 loss。
        assert loss is not None
        # 训练时必须有 loss；如果没有，说明代码逻辑错了。
        optimizer.zero_grad(set_to_none=True)
        # 清空上一轮梯度；否则梯度会累加。
        loss.backward()
        # 反向传播：计算每个参数应该怎样调整。
        optimizer.step()
        # 优化器根据梯度更新模型参数。

    after_text = generate_text(model, tokenizer, args.prompt, args, device)
    # 训练结束后再生成一次文本，用来和训练前比较。
    (args.output_dir / "generated_after.txt").write_text(after_text, encoding="utf-8")
    # 把训练后生成文本写入文件。
    history_path = write_loss_history(history, args.output_dir)
    # 保存 loss_history.csv，并得到文件路径。
    curve_path = write_loss_curve_svg(history, args.output_dir)
    # 保存 loss_curve.svg，并得到文件路径。

    model_path = args.output_dir / "model.pt"
    # model_path 是模型参数保存路径。
    torch.save(
        # torch.save 用来保存 PyTorch 对象。
        {
            # 保存内容用字典组织。
            "model_state_dict": model.state_dict(),
            # state_dict 是模型所有可训练参数。
            "vocab": tokenizer.itos,
            # 保存词表，之后加载模型时需要同一套 token 编号。
            "args": jsonable_args(args),
            # 保存训练参数，方便复现实验。
        },
        # 字典结束。
        model_path,
        # 保存到 model_path。
    )
    # 模型文件保存完成。

    final = history[-1]
    # final 取最后一次评估结果，也就是最终指标。
    metrics = {
        # metrics 汇总本次实验的重要信息。
        "command": shlex.join(
            [sys.executable, str(Path(__file__).resolve()), *sys.argv[1:]]
        ),
        # 保存原始运行命令。
        "argv": sys.argv,
        # 同时保存原始参数数组，避免带空格的 prompt 或路径丢失边界。
        "source": source,
        # 保存数据来源。
        "device": str(device),
        # 保存运行设备。
        "train_characters": len(train_text),
        # 保存训练字符数。
        "validation_characters": len(val_text),
        # 保存验证字符数。
        "vocab_size": tokenizer.vocab_size,
        # 保存词表大小。
        "parameter_count": sum(p.numel() for p in model.parameters()),
        # 保存模型参数量。
        "final_train_loss": final["train_loss"],
        # 保存最终训练 loss。
        "final_val_loss": final["val_loss"],
        # 保存最终验证 loss。
        "final_train_perplexity": final["train_ppl"],
        # 保存最终训练 perplexity。
        "final_val_perplexity": final["val_ppl"],
        # 保存最终验证 perplexity。
        "outputs": {
            # outputs 记录所有重要输出文件路径。
            "loss_history": str(history_path),
            # loss 历史 CSV。
            "loss_curve": str(curve_path),
            # loss 曲线 SVG。
            "generated_before": str(args.output_dir / "generated_before.txt"),
            # 训练前生成文本。
            "generated_after": str(args.output_dir / "generated_after.txt"),
            # 训练后生成文本。
            "model": str(model_path),
            # 模型参数文件。
        },
        # outputs 字典结束。
        "args": jsonable_args(args),
        # 保存命令行参数。
    }
    # metrics 字典结束。
    metrics_path = args.output_dir / "metrics.json"
    # metrics_path 是指标 JSON 文件路径。
    metrics_path.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    # json.dumps 把字典转成 JSON 文本；ensure_ascii=False 允许中文正常显示。

    print(f"metrics: {metrics_path}")
    # 打印指标文件路径。
    print(f"loss history: {history_path}")
    # 打印 loss 表格路径。
    print(f"loss curve: {curve_path}")
    # 打印学习曲线路径。
    print(f"model: {model_path}")
    # 打印模型文件路径。
    print("\n--- generated before training ---")
    # 打印训练前样例标题。
    print(before_text)
    # 打印训练前生成文本。
    print("\n--- generated after training ---")
    # 打印训练后样例标题。
    print(after_text)
    # 打印训练后生成文本。


if __name__ == "__main__":
    # 只有直接运行这个文件时，下面才会执行；被 import 时不会自动训练。
    main()
    # 调用 main，开始完整实验流程。
