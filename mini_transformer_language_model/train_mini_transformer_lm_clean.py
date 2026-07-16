from __future__ import annotations
import argparse
import csv
import json
import math
import random
import shlex
import shutil
import sys
import urllib.request
from pathlib import Path
import torch
import torch.nn as nn
import torch.nn.functional as F
WIKITEXT2_TRAIN_URL = 'https://raw.githubusercontent.com/pytorch/examples/main/word_language_model/data/wikitext-2/train.txt'
WIKITEXT2_VAL_URL = 'https://raw.githubusercontent.com/pytorch/examples/main/word_language_model/data/wikitext-2/valid.txt'
TINY_TRAIN_TEXT = '\nThe small robot reads a signal and makes a choice.\nThe light turns on when the room becomes dark.\nThe system observes input, transforms information, and creates output.\nA model can predict the next token when it has seen a pattern before.\nEngineers test one change at a time and record the result.\n'
TINY_VAL_TEXT = '\nThe system reads input and predicts the next signal.\nEngineers observe the output and improve the model.\n'

class CharTokenizer:

    def __init__(self, text: str) -> None:
        chars = sorted(set(text))
        self.itos = ['<unk>'] + chars
        self.stoi = {char: index for (index, char) in enumerate(self.itos)}

    @classmethod
    def from_vocab(cls, vocab: list[str]) -> 'CharTokenizer':
        tokenizer = cls.__new__(cls)
        tokenizer.itos = list(vocab)
        tokenizer.stoi = {char: index for (index, char) in enumerate(tokenizer.itos)}
        return tokenizer

    @property
    def vocab_size(self) -> int:
        return len(self.itos)

    def encode(self, text: str) -> list[int]:
        return [self.stoi.get(char, 0) for char in text]

    def decode(self, token_ids: list[int]) -> str:
        pieces = []
        for token_id in token_ids:
            if token_id == 0:
                pieces.append('?')
            else:
                pieces.append(self.itos[token_id])
        return ''.join(pieces)

class CausalSelfAttention(nn.Module):

    def __init__(self, n_embd: int, n_head: int, block_size: int, dropout: float) -> None:
        super().__init__()
        self.attn = nn.MultiheadAttention(embed_dim=n_embd, num_heads=n_head, dropout=dropout, batch_first=True)
        self.dropout = nn.Dropout(dropout)
        mask = torch.triu(torch.ones(block_size, block_size, dtype=torch.bool), 1)
        self.register_buffer('causal_mask', mask, persistent=False)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        seq_len = x.size(1)
        mask = self.causal_mask[:seq_len, :seq_len]
        (out, _) = self.attn(x, x, x, attn_mask=mask, need_weights=False)
        return self.dropout(out)

class FeedForward(nn.Module):

    def __init__(self, n_embd: int, dropout: float) -> None:
        super().__init__()
        self.net = nn.Sequential(nn.Linear(n_embd, 4 * n_embd), nn.GELU(), nn.Linear(4 * n_embd, n_embd), nn.Dropout(dropout))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)

class TransformerBlock(nn.Module):

    def __init__(self, n_embd: int, n_head: int, block_size: int, dropout: float) -> None:
        super().__init__()
        self.ln1 = nn.LayerNorm(n_embd)
        self.attn = CausalSelfAttention(n_embd, n_head, block_size, dropout)
        self.ln2 = nn.LayerNorm(n_embd)
        self.ffn = FeedForward(n_embd, dropout)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = x + self.attn(self.ln1(x))
        x = x + self.ffn(self.ln2(x))
        return x

class MiniGPT(nn.Module):

    def __init__(self, vocab_size: int, block_size: int, n_embd: int, n_head: int, n_layer: int, dropout: float) -> None:
        super().__init__()
        self.block_size = block_size
        self.token_embedding = nn.Embedding(vocab_size, n_embd)
        self.position_embedding = nn.Embedding(block_size, n_embd)
        self.blocks = nn.Sequential(*[TransformerBlock(n_embd, n_head, block_size, dropout) for _ in range(n_layer)])
        self.ln_f = nn.LayerNorm(n_embd)
        self.head = nn.Linear(n_embd, vocab_size)

    def forward(self, idx: torch.Tensor, targets: torch.Tensor | None=None) -> tuple[torch.Tensor, torch.Tensor | None]:
        (batch_size, seq_len) = idx.shape
        if seq_len > self.block_size:
            raise ValueError(f'Sequence length {seq_len} exceeds {self.block_size}.')
        positions = torch.arange(seq_len, device=idx.device)
        x = self.token_embedding(idx) + self.position_embedding(positions)[None, :, :]
        x = self.blocks(x)
        x = self.ln_f(x)
        logits = self.head(x)
        loss = None
        if targets is not None:
            loss = F.cross_entropy(logits.reshape(batch_size * seq_len, logits.size(-1)), targets.reshape(batch_size * seq_len))
        return (logits, loss)

    @torch.no_grad()
    def generate(self, idx: torch.Tensor, max_new_tokens: int, temperature: float, generator: torch.Generator) -> torch.Tensor:
        for _ in range(max_new_tokens):
            idx_cond = idx[:, -self.block_size:]
            (logits, _) = self(idx_cond)
            logits = logits[:, -1, :] / max(temperature, 1e-06)
            probs = F.softmax(logits, dim=-1)
            next_idx = torch.multinomial(probs, num_samples=1, generator=generator)
            idx = torch.cat((idx, next_idx), dim=1)
        return idx

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description='训练或加载一个面向初学者的字符级 Mini GPT。')
    parser.add_argument('--dataset', choices=['wikitext2', 'tiny'], default='tiny', help='训练数据：tiny 为内置小文本，wikitext2 为仓库附带数据。')
    parser.add_argument('--data-dir', type=Path, default=Path('data'), help='训练数据目录。')
    parser.add_argument('--download-url', default=WIKITEXT2_TRAIN_URL, help='训练集备用下载地址。')
    parser.add_argument('--validation-url', default=WIKITEXT2_VAL_URL, help='验证集备用下载地址。')
    parser.add_argument('--output-dir', type=Path, default=Path('output/tiny_default'), help='保存指标、曲线、生成文本和模型的目录。')
    parser.add_argument('--max-train-chars', type=int, default=100000, help='最多读取多少个训练字符。')
    parser.add_argument('--max-val-chars', type=int, default=20000, help='最多读取多少个验证字符。')
    parser.add_argument('--batch-size', type=int, default=32, help='每一步同时训练多少段文本。')
    parser.add_argument('--block-size', type=int, default=64, help='每段文本包含多少个 token。')
    parser.add_argument('--max-steps', type=int, default=200, help='训练参数更新次数。')
    parser.add_argument('--eval-interval', type=int, default=50, help='每隔多少步评估一次。')
    parser.add_argument('--eval-batches', type=int, default=10, help='每次评估平均多少批样本。')
    parser.add_argument('--n-layer', type=int, default=2, help='Transformer Block 层数。')
    parser.add_argument('--n-head', type=int, default=4, help='注意力头数量。')
    parser.add_argument('--n-embd', type=int, default=64, help='每个 token 的向量维度。')
    parser.add_argument('--dropout', type=float, default=0.1, help='训练时随机丢弃比例。')
    parser.add_argument('--learning-rate', type=float, default=0.0003, help='Adam 学习率。')
    parser.add_argument('--seed', type=int, default=42, help='实验随机种子。')
    parser.add_argument('--prompt', default='The', help='生成文本的开头。')
    parser.add_argument('--generate-tokens', type=int, default=160, help='生成多少个新 token。')
    parser.add_argument('--temperature', type=float, default=0.9, help='生成随机性，必须大于 0。')
    parser.add_argument('--device', choices=['auto', 'cpu', 'cuda'], default='auto', help='计算设备；auto 会优先选择 CUDA。')
    parser.add_argument('--checkpoint', type=Path, help='加载已有 model.pt，只执行推理，不重新训练。')
    parser.add_argument('--overwrite', action='store_true', help='删除已有实验子目录及其中全部内容，然后重新创建。')
    return parser.parse_args()

def validate_args(args: argparse.Namespace) -> None:
    positive_int_fields = ['batch_size', 'block_size', 'eval_interval', 'eval_batches', 'n_layer', 'n_head', 'n_embd', 'generate_tokens']
    for field in positive_int_fields:
        value = getattr(args, field)
        if value <= 0:
            raise SystemExit(f"--{field.replace('_', '-')} must be a positive integer.")
    if args.max_steps < 0:
        raise SystemExit('--max-steps must be 0 or a positive integer.')
    if args.max_train_chars <= 0 or args.max_val_chars <= 0:
        raise SystemExit('--max-train-chars and --max-val-chars must be positive.')
    if args.n_embd % args.n_head != 0:
        raise SystemExit('--n-embd must be divisible by --n-head.')
    if args.dropout < 0 or args.dropout >= 1:
        raise SystemExit('--dropout must be >= 0 and < 1.')
    if args.learning_rate <= 0:
        raise SystemExit('--learning-rate must be positive.')
    if args.temperature <= 0:
        raise SystemExit('--temperature must be positive.')
    if len(args.prompt) == 0:
        raise SystemExit('--prompt must not be empty. Try --prompt "The".')
    if args.checkpoint is not None and (not args.checkpoint.is_file()):
        raise SystemExit(f'Checkpoint does not exist: {args.checkpoint}')

def download_file(url: str, path: Path) -> None:
    print(f'Downloading {url}')
    urllib.request.urlretrieve(url, path)
    print(f'Downloaded: {path}')

def download_wikitext2(data_dir: Path, train_url: str, validation_url: str) -> tuple[Path, Path]:
    raw_dir = data_dir / 'wikitext-2'
    train_file = raw_dir / 'train.txt'
    val_file = raw_dir / 'valid.txt'
    if train_file.exists() and val_file.exists():
        print(f'WikiText-2 already exists: {raw_dir}')
        return (train_file, val_file)
    raw_dir.mkdir(parents=True, exist_ok=True)
    if not train_file.exists():
        download_file(train_url, train_file)
    if not val_file.exists():
        download_file(validation_url, val_file)
    print(f'Data ready: {raw_dir}')
    return (train_file, val_file)

def load_texts(args: argparse.Namespace) -> tuple[str, str, dict[str, str]]:
    if args.dataset == 'tiny':
        train_text = (TINY_TRAIN_TEXT.strip() + '\n') * 100
        val_text = (TINY_VAL_TEXT.strip() + '\n') * 25
        source = {'dataset': 'tiny', 'train_file': 'built-in', 'val_file': 'built-in'}
        return (train_text, val_text, source)
    (train_file, val_file) = download_wikitext2(args.data_dir, args.download_url, args.validation_url)
    train_text = train_file.read_text(encoding='utf-8')[:args.max_train_chars]
    val_text = val_file.read_text(encoding='utf-8')[:args.max_val_chars]
    source = {'dataset': 'wikitext2', 'train_file': str(train_file), 'val_file': str(val_file)}
    return (train_text, val_text, source)

def make_tensor(text: str, tokenizer: CharTokenizer) -> torch.Tensor:
    return torch.tensor(tokenizer.encode(text), dtype=torch.long)

def get_batch(data: torch.Tensor, batch_size: int, block_size: int, device: torch.device, generator: torch.Generator) -> tuple[torch.Tensor, torch.Tensor]:
    if len(data) < block_size + 1:
        raise ValueError('Dataset is too small for the selected block size.')
    starts = torch.randint(0, len(data) - block_size, (batch_size,), generator=generator)
    x = torch.stack([data[start:start + block_size] for start in starts])
    y = torch.stack([data[start + 1:start + block_size + 1] for start in starts])
    return (x.to(device), y.to(device))

@torch.no_grad()
def estimate_loss(model: MiniGPT, train_data: torch.Tensor, val_data: torch.Tensor, args: argparse.Namespace, device: torch.device) -> tuple[float, float]:
    model.eval()
    results = []
    datasets_and_seeds = ((train_data, args.seed + 100), (val_data, args.seed + 101))
    for (data, seed) in datasets_and_seeds:
        eval_generator = torch.Generator().manual_seed(seed)
        losses = []
        for _ in range(args.eval_batches):
            (xb, yb) = get_batch(data, args.batch_size, args.block_size, device, eval_generator)
            (_, loss) = model(xb, yb)
            assert loss is not None
            losses.append(loss.item())
        results.append(sum(losses) / len(losses))
    model.train()
    return (results[0], results[1])

def safe_perplexity(loss: float) -> float:
    try:
        return math.exp(loss)
    except OverflowError:
        return float('inf')

def generate_text(model: MiniGPT, tokenizer: CharTokenizer, prompt: str, args: argparse.Namespace, device: torch.device) -> str:
    model.eval()
    token_ids = tokenizer.encode(prompt)
    unknown_chars = sorted({char for char in prompt if char not in tokenizer.stoi})
    if unknown_chars:
        shown = ' '.join((repr(char) for char in unknown_chars))
        raise SystemExit(f'Prompt contains characters outside the vocabulary: {shown}')
    generation_generator = torch.Generator(device=device).manual_seed(args.seed + 200)
    idx = torch.tensor([token_ids], dtype=torch.long, device=device)
    out = model.generate(idx, args.generate_tokens, args.temperature, generation_generator)
    model.train()
    return tokenizer.decode(out[0].tolist())

def write_loss_history(history: list[dict[str, float]], output_dir: Path) -> Path:
    path = output_dir / 'loss_history.csv'
    with path.open('w', encoding='utf-8', newline='') as csv_file:
        writer = csv.DictWriter(csv_file, fieldnames=['step', 'train_loss', 'val_loss', 'train_ppl', 'val_ppl'])
        writer.writeheader()
        for row in history:
            writer.writerow(row)
    return path

def scale_points(values: list[float], min_value: float, max_value: float, height: int, top: int, bottom: int) -> list[float]:
    if max_value == min_value:
        return [(top + height - bottom) / 2 for _ in values]
    drawable_height = height - top - bottom
    return [top + (max_value - value) / (max_value - min_value) * drawable_height for value in values]

def write_loss_curve_svg(history: list[dict[str, float]], output_dir: Path) -> Path:
    width = 760
    height = 420
    left = 70
    right = 30
    top = 35
    bottom = 60
    path = output_dir / 'loss_curve.svg'
    steps = [row['step'] for row in history]
    train = [row['train_loss'] for row in history]
    val = [row['val_loss'] for row in history]
    (min_step, max_step) = (min(steps), max(steps))
    (min_loss, max_loss) = (min(train + val), max(train + val))
    if min_loss == max_loss:
        min_loss -= 1
        max_loss += 1
    drawable_width = width - left - right
    if max_step == min_step:
        xs = [left + drawable_width / 2 for _ in steps]
    else:
        xs = [left + (step - min_step) / (max_step - min_step) * drawable_width for step in steps]
    train_y = scale_points(train, min_loss, max_loss, height, top, bottom)
    val_y = scale_points(val, min_loss, max_loss, height, top, bottom)

    def polyline(ys: list[float]) -> str:
        return ' '.join((f'{x:.1f},{y:.1f}' for (x, y) in zip(xs, ys)))
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">\n  <rect width="100%" height="100%" fill="white"/>\n  <text x="{width / 2}" y="22" text-anchor="middle" font-family="sans-serif" font-size="18">Mini Transformer LM Loss Curve</text>\n  <line x1="{left}" y1="{height - bottom}" x2="{width - right}" y2="{height - bottom}" stroke="#333"/>\n  <line x1="{left}" y1="{top}" x2="{left}" y2="{height - bottom}" stroke="#333"/>\n  <text x="{width / 2}" y="{height - 16}" text-anchor="middle" font-family="sans-serif" font-size="13">training step</text>\n  <text x="18" y="{height / 2}" transform="rotate(-90 18 {height / 2})" text-anchor="middle" font-family="sans-serif" font-size="13">cross entropy loss</text>\n  <text x="{left}" y="{height - bottom + 20}" text-anchor="middle" font-family="sans-serif" font-size="11">{min_step:.0f}</text>\n  <text x="{width - right}" y="{height - bottom + 20}" text-anchor="middle" font-family="sans-serif" font-size="11">{max_step:.0f}</text>\n  <text x="{left - 8}" y="{top + 4}" text-anchor="end" font-family="sans-serif" font-size="11">{max_loss:.3f}</text>\n  <text x="{left - 8}" y="{height - bottom + 4}" text-anchor="end" font-family="sans-serif" font-size="11">{min_loss:.3f}</text>\n  <polyline points="{polyline(train_y)}" fill="none" stroke="#2563eb" stroke-width="3"/>\n  <polyline points="{polyline(val_y)}" fill="none" stroke="#dc2626" stroke-width="3"/>\n  <rect x="{width - 190}" y="{top}" width="155" height="54" fill="white" stroke="#ddd"/>\n  <line x1="{width - 175}" y1="{top + 18}" x2="{width - 135}" y2="{top + 18}" stroke="#2563eb" stroke-width="3"/>\n  <text x="{width - 126}" y="{top + 22}" font-family="sans-serif" font-size="12">train loss</text>\n  <line x1="{width - 175}" y1="{top + 39}" x2="{width - 135}" y2="{top + 39}" stroke="#dc2626" stroke-width="3"/>\n  <text x="{width - 126}" y="{top + 43}" font-family="sans-serif" font-size="12">val loss</text>\n</svg>\n'
    path.write_text(svg, encoding='utf-8')
    return path

def choose_device(device_arg: str) -> torch.device:
    if device_arg == 'cuda':
        if not torch.cuda.is_available():
            raise SystemExit('CUDA was requested, but torch.cuda.is_available() is False.')
        return torch.device('cuda')
    if device_arg == 'cpu':
        return torch.device('cpu')
    return torch.device('cuda' if torch.cuda.is_available() else 'cpu')

def jsonable_args(args: argparse.Namespace) -> dict[str, object]:
    result: dict[str, object] = {}
    for (key, value) in vars(args).items():
        if isinstance(value, Path):
            result[key] = str(value)
        else:
            result[key] = value
    return result

def prepare_output_dir(output_dir: Path, overwrite: bool) -> Path:
    project_root = Path(__file__).resolve().parent
    output_root_path = project_root / 'output'
    if output_root_path.is_symlink():
        raise SystemExit('The project output/ folder must not be a symbolic link.')
    output_root = output_root_path.resolve()
    resolved_dir = output_dir.resolve() if output_dir.is_absolute() else (project_root / output_dir).resolve()
    if resolved_dir == output_root or output_root not in resolved_dir.parents:
        raise SystemExit('--output-dir must be a subdirectory inside the project output/ folder.')
    if resolved_dir.exists() and any(resolved_dir.iterdir()):
        if not overwrite:
            raise SystemExit(f'Output directory is not empty: {resolved_dir}\nChoose a new --output-dir, or add --overwrite.')
        shutil.rmtree(resolved_dir)
    resolved_dir.mkdir(parents=True, exist_ok=True)
    return resolved_dir

def load_checkpoint_and_generate(args: argparse.Namespace, device: torch.device) -> None:
    assert args.checkpoint is not None
    checkpoint = torch.load(args.checkpoint, map_location=device, weights_only=True)
    saved_args = checkpoint['args']
    tokenizer = CharTokenizer.from_vocab(checkpoint['vocab'])
    model = MiniGPT(vocab_size=tokenizer.vocab_size, block_size=int(saved_args['block_size']), n_embd=int(saved_args['n_embd']), n_head=int(saved_args['n_head']), n_layer=int(saved_args['n_layer']), dropout=float(saved_args['dropout'])).to(device)
    model.load_state_dict(checkpoint['model_state_dict'])
    generated = generate_text(model, tokenizer, args.prompt, args, device)
    args.output_dir = prepare_output_dir(args.output_dir, args.overwrite)
    output_path = args.output_dir / 'generated_inference.txt'
    output_path.write_text(generated, encoding='utf-8')
    print(f'device: {device}')
    print(f'checkpoint: {args.checkpoint}')
    print(f'inference output: {output_path}')
    print('\n--- generated from checkpoint ---')
    print(generated)

def main() -> None:
    args = parse_args()
    validate_args(args)
    random.seed(args.seed)
    torch.manual_seed(args.seed)
    device = choose_device(args.device)
    if args.checkpoint is not None:
        load_checkpoint_and_generate(args, device)
        return
    args.output_dir = prepare_output_dir(args.output_dir, args.overwrite)
    (train_text, val_text, source) = load_texts(args)
    tokenizer = CharTokenizer(train_text)
    train_data = make_tensor(train_text, tokenizer)
    val_data = make_tensor(val_text, tokenizer)
    model = MiniGPT(vocab_size=tokenizer.vocab_size, block_size=args.block_size, n_embd=args.n_embd, n_head=args.n_head, n_layer=args.n_layer, dropout=args.dropout).to(device)
    optimizer = torch.optim.Adam(model.parameters(), lr=args.learning_rate)
    train_generator = torch.Generator().manual_seed(args.seed + 10)
    print(f'device: {device}')
    print(f"dataset: {source['dataset']}")
    print(f'train characters: {len(train_text):,}')
    print(f'validation characters: {len(val_text):,}')
    print(f'vocab size: {tokenizer.vocab_size}')
    print(f'parameters: {sum((p.numel() for p in model.parameters())):,}')
    before_text = generate_text(model, tokenizer, args.prompt, args, device)
    (args.output_dir / 'generated_before.txt').write_text(before_text, encoding='utf-8')
    history: list[dict[str, float]] = []
    for step in range(args.max_steps + 1):
        if step % args.eval_interval == 0 or step == args.max_steps:
            (train_loss, val_loss) = estimate_loss(model, train_data, val_data, args, device)
            row = {'step': float(step), 'train_loss': train_loss, 'val_loss': val_loss, 'train_ppl': safe_perplexity(train_loss), 'val_ppl': safe_perplexity(val_loss)}
            history.append(row)
            print(f"step {step:4d}: train loss {train_loss:.4f}, val loss {val_loss:.4f}, val ppl {row['val_ppl']:.2f}")
        if step == args.max_steps:
            break
        (xb, yb) = get_batch(train_data, args.batch_size, args.block_size, device, train_generator)
        (_, loss) = model(xb, yb)
        assert loss is not None
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
    after_text = generate_text(model, tokenizer, args.prompt, args, device)
    (args.output_dir / 'generated_after.txt').write_text(after_text, encoding='utf-8')
    history_path = write_loss_history(history, args.output_dir)
    curve_path = write_loss_curve_svg(history, args.output_dir)
    model_path = args.output_dir / 'model.pt'
    torch.save({'model_state_dict': model.state_dict(), 'vocab': tokenizer.itos, 'args': jsonable_args(args)}, model_path)
    final = history[-1]
    metrics = {'command': shlex.join([sys.executable, str(Path(__file__).resolve()), *sys.argv[1:]]), 'argv': sys.argv, 'source': source, 'device': str(device), 'train_characters': len(train_text), 'validation_characters': len(val_text), 'vocab_size': tokenizer.vocab_size, 'parameter_count': sum((p.numel() for p in model.parameters())), 'final_train_loss': final['train_loss'], 'final_val_loss': final['val_loss'], 'final_train_perplexity': final['train_ppl'], 'final_val_perplexity': final['val_ppl'], 'outputs': {'loss_history': str(history_path), 'loss_curve': str(curve_path), 'generated_before': str(args.output_dir / 'generated_before.txt'), 'generated_after': str(args.output_dir / 'generated_after.txt'), 'model': str(model_path)}, 'args': jsonable_args(args)}
    metrics_path = args.output_dir / 'metrics.json'
    metrics_path.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding='utf-8')
    print(f'metrics: {metrics_path}')
    print(f'loss history: {history_path}')
    print(f'loss curve: {curve_path}')
    print(f'model: {model_path}')
    print('\n--- generated before training ---')
    print(before_text)
    print('\n--- generated after training ---')
    print(after_text)

if __name__ == '__main__':
    main()
