# 跟进问题与中英文对照实现记录

本文记录输入、语音、长文本导入和中英文辅助功能的决策与实现状态。

## 问题状态

| 编号 | 问题 | 状态 |
| --- | --- | --- |
| KT-001 | 中文输入法组合输入后，切回英文输入无响应 | 已修复，已补 Chromium/Firefox E2E |
| KT-002 | 带标点的单词需要输入标点后才朗读 | 已修复，已补单元测试和 E2E |
| KT-003 | 快速打字时字母发音延迟并被吞 | 已修复，已补 TTS 优先级 E2E |
| KT-004 | 导入文本只练习开头部分 | 已修复，已补 1 MiB 完整导入 E2E |

### KT-001：中文输入法组合输入后，切回英文输入无响应

现象：

- 进入练习页后，如果一开始使用中文输入法输入字符，界面没有明显变化。
- 随后切换回英文输入法，继续输入任意字符，正确或错误都没有反应，看起来像卡住。

期望：

- IME 组合输入应被忽略，不进入统计，也不改变 cursor。
- 组合输入结束或输入法切回英文后，普通英文按键应立即恢复工作。

实现：

- `beforeinput` 不再阻断 `insertCompositionText`，允许浏览器完成 IME 生命周期。
- 组合输入只清空隐藏输入框，不进入练习状态机和统计。
- 普通 ASCII `keydown` 会清理残留 composition guard 并直接提交字符；即使浏览器漏发 `compositionend`，切回英文后也能恢复。
- `focus`、`blur` 和 `compositionend` 均清理隐藏输入状态。

### KT-002：带标点的单词需要输入标点后才朗读完整单词

现象：

- 例如 `wonders,`，当前逻辑需要输入完 `,` 后才朗读完整单词。
- 用户感知上，这和空格前单词的处理不一致；`wonders` 输入完成时就应认为英文单词已完成。

期望：

- 标点应被视为单词边界。
- 输入完 `wonders` 后朗读 `wonders`。
- 随后的 `,` 仍作为下一个待输入字符，可以按标点名称朗读，例如 `comma`。

实现：

- ASCII 标点、空格和文本结尾统一视为单词边界。
- 两侧均为字母或数字时，撇号和连字符保留在词内。
- 已覆盖 `wonders, next`、`hello.`、`can't` 和 `child-friendly`。

### KT-003：打字很快时，字母发音延迟并被吞

现象：

- 打字速度较快时，字母发音存在延迟。
- 后续输入不断触发新的朗读请求，前面的发音可能被取消或听不完整。

期望：

- 语音提示不能拖慢输入体验。
- 快速输入时可以跳过过时的字母提示，但不应出现大量延迟、截断或互相覆盖的声音。
- 完整单词朗读优先级应高于单个字母提示。

实现：

- 字符提示使用 140 ms debounce，并采用 latest-wins；快速输入时不追赶过时字符。
- 完整单词优先于字符提示，可以取消正在播放的旧字符。
- 完整单词使用 FIFO 队列；前一个单词播放期间完成的多个后续单词不会互相覆盖。
- 完整单词播放期间，后续字符只更新 latest-wins prompt，不取消完整单词。
- 练习完成并保存后，结果页跳转等待完整单词队列结束，避免卸载练习页时取消末词。
- `BrowserSpeechAdapter.cancel()` 会结束被取消请求对应的 Promise，避免浏览器不触发 `onend`/`onerror` 时调度器永久等待。

### KT-004：导入文本只练习开头部分

现象：

- 导入较长的 `.txt` 或 `.md` 后，素材预览和 IndexedDB 已保存完整内容，但进入练习页只能练习开头一小段。

根因：

- 导入流水线没有截断文件；单文件上限原本就是 5 MiB。
- 练习页在构造 target 后调用 `trimPracticeText(..., 420)`，静默截断到约 420 个字符。

实现：

- 删除 420 字符截断，状态机始终持有完整规范化 target。
- 练习文本按 cursor 附近窗口渲染，每个窗口最多约 1200 个字符，避免 1 MiB 文本创建百万级 DOM 节点。
- 导入预览显示完整读取的字节数和规范化后的练习字符数。
- E2E 使用 1,048,576 字节文本验证完整 target 长度，同时验证 DOM 只渲染当前窗口。

## 中英文对照调研

### 业界常见模式

1. **并列双语文本**

   Bilingual Reader、SmartBook 等产品采用双语并列阅读：原文和译文靠近展示，常配合点击词义、音频、语法提示和词汇复习。

   优点是理解成本低，适合入门或略高于当前水平的文本。缺点是用户容易先读母语翻译，弱化英文输入和阅读注意力。

2. **句级或段级对齐**

   Duoreader、Libera 等平行文本阅读器强调 sentence-level / segment-level alignment。Libera 还支持点击一个语言片段时高亮另一个语言中的对应片段。

   对 Key Trail 更合适的是句级对齐，而不是整页左右两列。因为练习页核心是逐字符输入，过宽的左右并列会挤压英文练习文本。

3. **隐藏翻译 / 点击揭示**

   Readlang 类产品强调点击单词或短语翻译，并把查过的词保存到 flashcards；LingQ 类产品则进一步跟踪已知词、学习中词和词汇复习。

   这种模式更适合防止翻译依赖：默认先看英文，遇到困难时再显示中文。

4. **字幕式上下行**

   双语字幕工具通常使用“原文在上、译文在下”的上下行布局，并支持点击词义或语法解析。

   这和 Key Trail 的练习目标比较匹配：英文行保持主视觉和输入目标，中文行作为较小、较弱的辅助信息。

### Key Trail 实施方案

核心原则：

- 英文练习文本仍是唯一输入目标。
- 中文翻译、词义、语法说明都是 display-only 辅助信息。
- 中文内容不进入 typing target，不参与 cursor、准确率、错误统计、TTS 英文字符提示或 Markdown 报告正文。
- 仅显示当前段落中文，避免整篇译文挤占英文练习区域。

推荐 UI：

1. **练习页模式**
   - 英文原文内进度保持主视觉。
   - 设置中提供 `Show Chinese support`；当前默认开启，用户可随时关闭。

2. **当前句中文辅助**
   - 开启后，在当前英文句下方显示一行较小字号中文。
   - 只跟随当前 sentence/segment，不整篇展开。
   - 英文字符高亮和 caret 仍只在英文行上。

3. **重点词义**
   - 当前句下方显示最多 1-3 个重点词 chip，例如 `wonder · 想知道；奇迹`。
   - chip 只展示英文词和上下文中文义，不可交互，避免抢走打字焦点。
   - 词义不强制出现，避免每个词都标注造成视觉负担。

4. **阅读/预习模式**
   - 未来可在练习前增加 `Preview`：英文段落 + 中文对照 + 重点词。
   - 真正开始打字后，只显示当前句中文和少量重点词。

### 数据组织建议

继续保留纯文本素材路径：

- `.txt` / `.md` 导入仍只生成英文 ASCII 练习文本。
- 没有中文字段的素材按当前逻辑运行。

双语辅助使用结构化 JSON sidecar，而不是把中英文混在一个 `.txt` 里：

```json
{
  "id": "sample-story",
  "title": "Sample Story",
  "language": "en",
  "supportLanguage": "zh-CN",
  "segments": [
    {
      "id": "s1",
      "en": "Maya wonders about the bright moon.",
      "zh": "玛雅对明亮的月亮感到好奇。",
      "vocabulary": [
        {
          "term": "wonders",
          "lemma": "wonder",
          "meaningZh": "想知道；感到好奇",
          "partOfSpeech": "verb",
          "selectionReason": "outside-baseline"
        }
      ]
    }
  ]
}
```

内置素材 manifest 记录：

- `learningSupport.relativePath`：结构化中英文 sidecar 路径。
- `learningSupport.sha256`：sidecar 的 SHA-256。
- `learningSupport.vocabularyBaselineId`：重点词选择基线。
- `learningSupport.licenseName` / `licenseUrl` / `attribution`：译文许可和署名。
- `learningSupport.reviewedBy` / `reviewStatus`：独立审核记录。

用户自定义素材可分两阶段：

1. MVP：只支持英文纯文本导入，中文辅助只用于内置双语材料。
2. 后续：支持导入 `.keytrail.json`；再考虑从 Markdown/frontmatter 编译为 JSON。

### Human 批准/放开项

- **已批准：内置中文译文上线。** 中文译文可作为新的内置辅助内容分发；上线前仍需完成适龄性、准确性和许可/署名记录。
- **已批准：离线生成中文翻译。** 可根据现有内置英文材料由 agent 离线生成中文译文；不得引入在线翻译或在线 LLM，不上传用户或项目文本。
- **已批准：重点词义由 AI 生成。** 重点词义可由 agent 离线生成；选择标准为“超出上海 12 岁小学生词汇基线”的词汇。实现前需要在仓库中固化该基线词表或等价规则，并记录来源/生成口径。
- **已批准：报告中不包含中文辅助内容。** 中文翻译和重点词义只作为练习时的辅助信息，不进入 Markdown 报告正文，也不改变当前“不包含完整原文”的报告原则。

### 已采用的词汇基线

- 基线 ID：`cn-primary-grade-6-approx-v1`。
- 主要来源：教育部《义务教育英语课程标准（2022 年版）》附录 3 二级词汇表；二级对应 5-6 年级，官方列表包含 505 个基本词。
- 仓库展开常见美式拼写、复数和缩写变体，供确定性 lookup 使用。
- 该文件明确标注为“国内小学毕业阶段近似基线”，不声称是上海教委官方完整词表。
- 超出基线只是候选条件，重点词仍需结合上下文检查词形、词性和中文义。

### 推荐结论

短期不要做整页双栏对照。Key Trail 是打字练习器，不是纯阅读器；双栏会削弱英文主文本的视觉焦点。

当前实现采用“当前英文段落 + 下方中文辅助 + 少量重点词 chip”的低干扰方案。数据层用结构化 segment JSON 保存中英文对齐和词义；输入目标仍由 `segments[].en` 拼接和规范化得到，并与英文练习文件完整 target 交叉校验。

## 参考产品和资料

- Bilingual Reader: <https://bireader.com/>
- Readlang: <https://readlang.com/>
- Readlang Features: <https://readlang.com/features>
- LingQ: <https://www.lingq.com/>
- Duoreader bilingual reader overview: <https://www.duoreader.top/bilingual_readers.html>
- Libera Parallel Text Reader: <https://apps.apple.com/tr/app/libera-parallel-text-reader/id943767191>
- SmartBook Dual Language Books: <https://apps.apple.com/hk/app/smartbook-dual-language-books/id1278697399>
- DualCap bilingual captions: <https://dualcap.uxabhi.com/>
