# 键盘盲打练习器技术架构文档

## 1. 架构设计

```mermaid
flowchart TB
    subgraph UI["React 表现层"]
        HOME["首页与课程"]
        PRACTICE["练习界面"]
        RESULT["结果与进度"]
        SETTINGS["设置与数据管理"]
    end

    subgraph DOMAIN["纯 TypeScript 领域层"]
        ENGINE["练习状态机"]
        FILTER["字符规范化与目标生成"]
        STATS["统计与奖励计算"]
        REPORT["Markdown 报告生成"]
        COURSE["课程与解锁规则"]
        SUPPORT["双语 segment 对齐"]
    end

    subgraph ADAPTERS["浏览器适配层"]
        INPUT["输入事件适配器"]
        FILES["文件与目录导入适配器"]
        SPEECH["Web Speech 适配器"]
        STORAGE["IndexedDB 仓储"]
        PWA["Service Worker 与安装"]
    end

    subgraph LOCAL["本地数据"]
        BUILTIN["内置课程与许可素材"]
        SIDECAR["中文辅助 sidecar 与词汇基线"]
        IDB["IndexedDB"]
        CACHE["Cache Storage"]
    end

    UI --> DOMAIN
    INPUT --> ENGINE
    FILES --> FILTER
    FILTER --> STORAGE
    SPEECH --> UI
    DOMAIN --> STORAGE
    STORAGE --> IDB
    BUILTIN --> COURSE
    SIDECAR --> SUPPORT
    SUPPORT --> PRACTICE
    PWA --> CACHE
```

架构遵循以下边界：

* 练习判定、统计、星级、课程解锁和报告生成均为无浏览器依赖的纯函数或状态机。

* React 只负责渲染和协调，不直接实现计分规则。

* 浏览器能力通过适配器封装，Firefox 降级不会污染领域逻辑。

* 无后端、无账号、无远程数据服务，应用可部署到任意 HTTPS 静态站点。

## 2. 技术选型

| 类别    | 选型                           | 决策理由                                 |
| ----- | ---------------------------- | ------------------------------------ |
| 前端    | React 18 + TypeScript        | 组件生态成熟，便于自动化测试和状态拆分                  |
| 构建    | Vite                         | 配置轻量、构建快、适合静态 PWA                    |
| 样式    | 原生 CSS + CSS Modules         | 控制体积和视觉一致性，不引入大型 UI 库                |
| 路由    | React Router 6               | 页面状态与 URL 对齐，刷新和深链接可恢复               |
| 状态    | React `useReducer` + Context | 状态规模有限，不引入 Redux                     |
| 本地数据库 | IndexedDB + `idb`            | 小型 Promise 封装，支持 schema 迁移和事务        |
| PWA   | `vite-plugin-pwa`            | 生成 manifest 和 Workbox Service Worker |
| TTS   | 原生 `speechSynthesis`         | 无模型下载、跨平台尽力支持、可静默降级                  |
| 单元测试  | Vitest                       | 与 Vite/TypeScript 集成                 |
| 组件测试  | React Testing Library        | 验证输入、焦点、提示和设置行为                      |
| 端到端测试 | Playwright                   | 覆盖 Chromium、Firefox、存储、导入和报告         |

不引入：后端、远程数据库、Redux、Tailwind、UI 组件库、图表库、Markdown 渲染器、第三方统计、第三方 TTS 或运行时语音模型。

## 3. 浏览器支持矩阵

| 能力         | Chrome / Edge           | Firefox                     | Safari / 移动端 |
| ---------- | ----------------------- | --------------------------- | ------------ |
| 核心练习       | 完整支持                    | 完整支持                        | 不作为 MVP 验收   |
| PWA 安装     | 支持                      | 仅网页使用                       | 不承诺          |
| 递归目录导入     | `showDirectoryPicker()` | `webkitdirectory` 快照；失败时多文件 | 多文件降级        |
| IndexedDB  | 支持                      | 支持                          | 不承诺          |
| Web Speech | 尽力支持                    | 尽力支持                        | 不承诺          |
| 离线启动       | 安装/首次在线加载后              | 首次在线加载后                     | 不承诺          |

* 支持范围为最新稳定版及前一个稳定版的 Chrome、Edge、Firefox Desktop。

* 所有能力使用特性检测，不使用浏览器名称作为唯一判断。

* File System Access API 仅在 HTTPS/localhost 和用户主动操作下调用。

## 4. 路由定义

| 路由                     | 用途                |
| ---------------------- | ----------------- |
| `/`                    | 首页、继续练习、今日进度      |
| `/library`             | 课程、内置素材和导入素材      |
| `/practice/:kind/:id`  | 练习准备与练习过程         |
| `/result/:sessionId`   | 单次练习结果和报告导出       |
| `/progress`            | 历史、关卡、星级和连续天数     |
| `/settings`            | 界面语言、显示、TTS、容错、隐私和数据清理 |
| `/content/:materialId` | 素材来源、许可证、署名和改编记录  |

路由使用 Browser History；静态部署必须将未知路径回退到 `index.html`。无法配置回退的部署环境可切换 Hash Router。

## 5. 领域模型

### 5.1 练习状态机

```ts
type PracticeStatus =
  | "ready"
  | "running"
  | "paused"
  | "completed"
  | "abandoned";

type PracticeConfig = {
  caseSensitive: boolean;
  practiceLowercase: boolean;
  practiceUppercase: boolean;
  practiceNumbers: boolean;
  practiceSymbols: boolean;
  practiceWhitespace: boolean;
  fingerHints: boolean;
  speechMode: "off" | "automatic" | "manual" | "delayed-error";
  speakCharacters: boolean;
};

type PracticeState = {
  status: PracticeStatus;
  target: string;
  cursor: number;
  correctAttempts: number;
  errorAttempts: number;
  backspaceCount: number;
  startedAt: number | null;
  activeElapsedMs: number;
  currentError: string | null;
  perKey: Record<string, KeyStats>;
};

type PracticeAction =
  | { type: "START"; at: number }
  | { type: "INPUT"; value: string; code?: string; at: number }
  | { type: "BACKSPACE" }
  | { type: "PAUSE"; at: number }
  | { type: "RESUME"; at: number }
  | { type: "COMPLETE"; at: number }
  | { type: "ABANDON"; at: number }
  | { type: "SEEK"; cursor: number };
```

状态转换规则：

* `ready` 收到首个有效字符后进入 `running`。

* 错误字符增加错误尝试，不移动 `cursor`。

* 正确字符增加正确尝试并移动 `cursor`。

* 页面失焦触发 `PAUSE`；暂停时输入不计分。

* 只有 `completed` 会生成持久化 session。

* `SEEK` 按原文位置映射到输入目标，重置当前尝试统计但不修改素材。

### 5.2 输入事件模型

```mermaid
flowchart LR
    KEY["keydown"] --> COMPOSING{"IME composing?"}
    COMPOSING -->|"是"| IGNORE["允许 IME 生命周期完成"]
    COMPOSING -->|"否，ASCII 字符"| ENGINE["练习状态机"]
    COMPOSING -->|"控制键"| CONTROL["Backspace / Escape"]
    KEY -->|"event.code"| HINT["物理键与指法提示"]
    BEFORE["beforeinput"] --> FILTER["拒绝粘贴和拖放"]
    INPUT["input fallback"] --> ENGINE
    COMP["compositionstart/end"] --> GUARD["忽略组合提交并清空隐藏输入"]
```

* 页面使用屏幕内可聚焦但视觉弱化的 `<textarea>` 接收输入。

* 普通 ASCII 字符由 `keydown` 直接提交，避免残留 IME 状态阻断英文输入；`input` 只作为非键盘字符提交的降级路径。

* `KeyboardEvent.code` 只用于 US QWERTY 物理键和指法映射。

* `isComposing` 和 key code `229` 被忽略但不阻断组合事件链；普通 ASCII `keydown`、`focus` 和 `blur` 会清理残留 guard。

* `event.repeat`、粘贴和拖放输入被拒绝或忽略。

* 练习页面不劫持浏览器和系统快捷键。

### 5.3 统计与奖励

```ts
type SessionMetrics = {
  correctCharacters: number;
  validAttempts: number;
  errors: number;
  activeDurationMs: number;
  wpm: number;
  cpm: number;
  accuracy: number;
  stars: 1 | 2 | 3;
};
```

* `minutes = max(activeDurationMs / 60000, 1 / 60)`，避免零除。

* `wpm = correctCharacters / 5 / minutes`

* `cpm = correctCharacters / minutes`

* `accuracy = validAttempts === 0 ? 0 : correctCharacters / validAttempts`

* `stars = accuracy >= 0.96 ? 3 : accuracy >= 0.90 ? 2 : 1`

* 浮点值内部保留完整精度，UI 和报告仅格式化显示。

## 6. IndexedDB 数据模型

数据库名：`keyboard-typing-trainer`
初始 schema 版本：`1`

```mermaid
erDiagram
    MATERIAL {
        string id PK
        string origin
        string relativePath
        string title
        string normalizedText
        string contentHash
        datetime importedAt
    }
    SESSION {
        string id PK
        string materialId
        string courseId
        datetime completedAt
        number activeDurationMs
        number accuracy
        number wpm
        number stars
    }
    PROGRESS {
        string id PK
        string courseId
        boolean unlocked
        boolean completed
        number bestStars
        datetime updatedAt
    }
    SETTING {
        string key PK
        json value
    }
    REWARD {
        string id PK
        number currentStreak
        string lastPracticeDate
        number totalStars
    }
    MATERIAL ||--o{ SESSION : "used by"
```

### 6.1 Object Stores

| Store       | Key         | 索引                                          | 用途          |
| ----------- | ----------- | ------------------------------------------- | ----------- |
| `materials` | `id`        | `contentHash`, `relativePath`, `importedAt` | 导入文本和内置素材引用 |
| `sessions`  | `id`        | `completedAt`, `materialId`, `courseId`     | 已完成练习       |
| `progress`  | `courseId`  | `updatedAt`                                 | 关卡解锁和最佳星级   |
| `settings`  | `key`       | 无                                           | 用户偏好        |
| `rewards`   | `"summary"` | 无                                           | 连续天数和总星数    |

### 6.2 存储规则

* 导入后保存规范化文本和相对路径，不持久化目录句柄。

* 素材以 SHA-256 去重；相同内容不重复写入。

* 所有升级通过 `upgrade()` 显式迁移，不在运行时猜测旧结构。

* 写 session、progress 和 rewards 使用同一事务，避免部分成功。

* 启动时请求 `navigator.storage.persist()`，拒绝时继续工作并提示数据可能被浏览器清理。

* 捕获 `QuotaExceededError`，停止导入并保留已完成事务前的数据一致性。

* “清除全部数据”删除数据库、Cache Storage 和轻量设置后重新初始化。

## 7. 文件与素材架构

### 7.1 目录结构

```text
public/materials/
  children/
    open-readers/
  source/
    children/open-readers/
    vocabulary/
      cn-primary-grade-6-approx-v1.json
  support/
    zh-CN/
  manifest.json
  CONTENT_LICENSES.md
```

### 7.2 素材 manifest

```ts
type MaterialManifestEntry = {
  id: string;
  title: string;
  audience: "children" | "advanced";
  difficulty: "starter" | "intermediate" | "challenge";
  sourceUrl: string;
  sourceSnapshotUrl: string;
  licenseEvidenceUrl: string;
  retrievedAt: string;
  licenseName: "CC0-1.0" | "CC-BY-3.0" | "CC-BY-4.0" | "CC-BY-SA-4.0" | "Public-Domain";
  licenseUrl: string;
  attribution: string;
  publicDomainJurisdiction?: string;
  authors: string[];
  translators?: string[];
  originalSha256: string;
  practiceSha256: string;
  adaptationNotes: string[];
  wordCount: number;
  reviewedAt: string;
  reviewedBy: string[];
  reviewStatus: "approved";
  relativePath: string;
  learningSupport?: {
    language: "zh-CN";
    relativePath: string;
    sha256: string;
    vocabularyBaselineId: "cn-primary-grade-6-approx-v1";
    licenseName: string;
    licenseUrl: string;
    attribution: string;
    generatedBy: "offline-agent";
    generatedAt: string;
    reviewedBy: string[];
    reviewStatus: "approved";
  };
};
```

* 构建前脚本拒绝未知许可证、重复 ID、空文本、校验值不匹配、未审核素材或未审核学习辅助。

* 项目代码许可证与素材许可证分开；`CONTENT_LICENSES.md` 可离线访问。

* CC BY 3.0 和 CC BY 4.0 必须保留准确版本号、官方许可证 URL、署名文本和改编说明；这些信息随 `manifest.json`、`CONTENT_LICENSES.md` 和素材详情分发，不写入实际练习文本。

* 不把素材原始 HTML 或 Markdown 渲染为 HTML。

* 中文 sidecar 与对应英文练习文件分别计算 SHA-256；sidecar 的英文 segment 必须能完整重建练习文本。

* 重点词必须存在于对应英文 segment，且 lemma 不在指定词汇基线内；基线仅用于候选筛选，译文和词义仍需上下文审核。

### 7.3 导入流水线

```mermaid
flowchart LR
    PICK["选择文件或目录"] --> LIMIT["校验数量、大小、扩展名"]
    LIMIT --> WORKER["Web Worker 解码与规范化"]
    WORKER --> PREVIEW["预览清洗摘要"]
    PREVIEW -->|"用户确认"| HASH["计算 SHA-256"]
    HASH --> STORE["IndexedDB 事务写入"]
```

* Chrome/Edge：`showDirectoryPicker()` 递归读取。

* Firefox：`input[webkitdirectory][multiple]`；不可用时多文件选择。

* 支持 UTF-8 `.txt`、`.md`；编码失败的文件单独报错，不中断全部导入。

* Worker 输出统一结构 `{ relativePath, title, normalizedText, warnings }`。

* 单文件最多 5 MiB，单次导入最多 20 MiB；通过限制后的文件使用 `File.text()` 完整读取，不做静默截断。

* 导入预览同时显示读取字节数和规范化后的字符数；确认后完整 `normalizedText` 写入 IndexedDB。

### 7.4 完整原文、输入目标与双语辅助

```mermaid
flowchart LR
    EN["完整英文原文"] --> NORMALIZE["ASCII 规范化"]
    NORMALIZE --> SOURCE["source：完整展示文本"]
    SOURCE --> FILTER["四类字符 OR 过滤"]
    FILTER --> TARGET["target：仅需输入字符"]
    FILTER --> MAP["targetSourceIndices"]
    JSON["中文 sidecar segments"] --> ALIGN["source segment ranges"]
    SOURCE --> UI["原文窗口"]
    MAP --> UI
    ALIGN --> UI
```

* `source` 保留所有规范化字符；小写、大写、数字、符号四类设置只控制 `target`，空白和未选字符不会从页面消失。

* `targetSourceIndices[targetCursor]` 将输入状态映射回原文；自动跳过字符随映射显示为已通过。

* 状态机持有完整 target，不按字符数截断；`PracticeText` 只渲染 source cursor 附近固定窗口：窗口 1200 字符、步长 800、前文上下文 200 字符。

* 长文位置控件使用完整 source 长度，选择后对齐到下一个 target 字符，因此可以跳到窗口之外的任意后续位置。

* 中文译文和重点词只用于显示，不进入 target、cursor、准确率、TTS 英文提示或报告。

* sidecar 加载后以 Web Crypto 重算 SHA-256；字节校验、结构校验或对齐失败时降级为纯英文练习，不阻断内置素材。

## 8. TTS 适配

```ts
interface SpeechAdapter {
  isAvailable(): boolean;
  getEnglishVoices(): SpeechSynthesisVoice[];
  speak(text: string, options?: { rate?: number }): Promise<void>;
  cancel(): void;
}
```

* voice 优先级：`en-US` -> `en-GB` -> 任意 `en-*`。

* 监听 `voiceschanged`；没有英文 voice 时禁用朗读并显示提示。

* `speechMode: "automatic"` 时，cursor 第一次进入一个单词便先朗读完整单词，而不是完成后补读。为满足浏览器语音播放的用户手势限制，练习页只在用户点击练习区或开始输入后启动队列；页面加载 effect 不直接调用 `speechSynthesis.speak()`。

* `manual` 和 `delayed-error` 保留为历史设置兼容值，当前 UI 不再暴露手动朗读按钮。

* `speakCharacters` 单独控制逐字符提示；开启时使用 140 ms debounce 和 latest-wins 合并，快速输入时丢弃过时字符。

* `typingSpeech` helper 集中定义单词优先 prompt、单词/字符 rate 和字符延迟；设置页的语音测试按钮和练习页队列必须复用该 helper，避免测试流程与真实练习发音分叉。

* 完整单词优先于字符：可以取消旧字符，但用户输入不会取消正在播放的完整单词；多个待播单词使用 FIFO 队列，全部完成后再朗读最新字符。

* 练习结果先持久化；启用 TTS 时，结果页跳转等待完整单词队列结束，防止组件卸载取消最后一个单词。

* `cancel()` 同时结束当前 utterance 对应的 Promise，避免浏览器取消时不回调导致队列停滞；页面暂停、离开或关闭朗读时清空队列。

* TTS 失败不改变练习状态，不计入错误。

## 8.1 未完成位置

* `localStorage` 只保存 `practiceId`、素材指纹、原文偏移和更新时间，不保存原文或输入内容。

* 返回同一素材时，原文偏移通过最新 `targetSourceIndices` 重新对齐，因此切换字符类别后仍能恢复到合理位置。

* 完成练习、从头开始、清除历史或清除全部数据时删除对应草稿。

## 9. PWA 与缓存

* Web App Manifest 包含名称、短名称、主题色、背景色和本地应用图标。

* Service Worker 预缓存应用壳、本地字体、课程配置、内置素材 manifest 和获准素材。

* 导入素材与练习历史仅保存到 IndexedDB，不写入 Cache Storage。

* 首次在线加载成功后支持离线启动；首次访问仍需要网络。

* 检测到新 Service Worker 后显示“练习结束后刷新”提示，不在练习中强制更新。

* PWA 需要 HTTPS；本地开发允许 `localhost`。

## 10. 报告导出

* 通过纯函数生成 UTF-8 Markdown，再使用 `Blob` 和 `<a download>` 下载。

* 文件名格式：`typing-report-YYYY-MM-DD-HHmm.md`。

* 固定字段顺序：日期、素材/课程、有效时长、准确率、WPM、CPM、星级、错误键、建议。

* 转义标题和路径中的竖线、反引号和换行。

* 默认不包含姓名、完整原文、导入文本内容、中文译文或重点词。

* `showSaveFilePicker()` 只作为 Chrome 增强，不是必须路径。

## 11. 隐私与安全边界

* Content Security Policy 禁止第三方脚本和不必要的网络连接。

* 不使用分析 SDK、广告、埋点、远程字体或远程图片。

* 导入文本只作为纯文本处理，绝不使用 `dangerouslySetInnerHTML`。

* 不上传文件、统计、语音文本或报告。

* TTS 可能由浏览器/系统联网处理，启用前展示说明。

* 清除数据操作二次确认，但不要求账号或密码。

## 12. 性能预算

| 项目            | 预算             |
| ------------- | -------------- |
| 首屏 JavaScript | ≤ 150 KiB gzip |
| 首屏 CSS        | ≤ 30 KiB gzip  |
| 应用壳预缓存        | ≤ 1 MiB，不含按需素材 |
| 单个导入文件        | ≤ 5 MB         |
| 单次导入总量        | ≤ 20 MB        |
| 单次文件数         | ≤ 200          |
| 练习文本 DOM 窗口    | ≤ 约 1202 个 span |

路由按页面懒加载；不引入大型动画、图表或音频依赖。1 MiB 文本完整保存在练习状态中，但 UI 只渲染 cursor 附近窗口。

## 13. 测试策略

### 13.1 单元测试

* 表驱动测试：正确输入、错键、重试、大小写、跳过规则、暂停和完成。

* 属性测试：光标不越界、错键不前进、准确率始终在 `[0, 1]`。

* 统计公式、星级、连续天数和关卡解锁。

* ASCII 规范化、文件限制、报告转义和 manifest 校验。

* 时间和日期通过依赖注入，避免不稳定测试。

* 标点单词边界、撇号/连字符、双语 segment 对齐和 1 MiB 窗口化渲染。

### 13.2 组件测试

* 输入控件焦点、错误提示、非颜色反馈和减少动画。

* 虚拟键盘的键位、指法区域和双手 Shift。

* TTS 开关、voice 加载和失败降级。

* 清除数据确认和导入预览。

### 13.3 端到端测试

| 浏览器      | 场景                                    |
| -------- | ------------------------------------- |
| Chromium | 完整课程、目录导入、IndexedDB 持久化、报告、离线启动       |
| Firefox  | 核心练习、`webkitdirectory`/多文件降级、报告、刷新持久化 |

自动化补充覆盖：1 MiB 文件完整导入、字符类别 OR 组合与完整原文显示、长文恢复和位置跳转、IME 缺失 `compositionend` 后恢复、词优先 TTS 与可关闭字符提示、完整单词 FIFO 与末词跳转、sidecar hash fail-closed、中文辅助显示。

人工矩阵覆盖：Windows/macOS 系统 voice、真实 US QWERTY、Caps Lock、IME 开启、PWA 安装、离线、200% 缩放和减少动画。

## 14. 实施顺序

1. 初始化 React/TypeScript/Vite 和测试基座。
2. 实现纯 TypeScript 课程、输入状态机、统计和奖励。
3. 实现练习页和虚拟键盘。
4. 实现 IndexedDB、首页、进度和报告。
5. 实现文件/目录导入与清洗 Worker。
6. 实现 Web Speech 和 PWA。
7. 接入通过许可门禁的素材。
8. 执行 Chromium/Firefox 自动化与人工兼容性验证。
