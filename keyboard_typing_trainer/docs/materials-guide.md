# 素材添加指南

本文说明如何给 Key Trail 添加练习内容。请先区分两种路径：普通用户导入本地素材，或开发者发布新的内置素材。

## 普通用户：通过界面导入

用户不需要修改项目目录，也不需要把文件放进 `public/materials/`。

1. 启动应用并打开 `Library` 页面。
2. 点击 `Choose files` 导入一个或多个 UTF-8 `.txt` / `.md` 文件。
3. 或点击 `Choose folder` 导入一个目录；Chrome/Edge 支持递归目录读取，Firefox 会使用目录/多文件降级。
4. 检查导入预览，确认后点击 `Add to library`。
5. 导入后的材料会显示在 `My Materials`，并只保存到当前浏览器的 IndexedDB。

导入文本会经过 ASCII 规范化：常见弯引号、破折号等会转换为 ASCII；非 ASCII 字符会被替换为空格。导入材料不会上传，也不会进入 Git 仓库。

## 开发者：添加内置素材

内置素材会随应用包分发，因此必须有来源、许可证、署名和适龄审核记录。不能只把 `.txt` 文件放进 `public/materials/`。

### 目录位置

```text
public/materials/
  children/open-readers/<practice-file>.txt
  source/children/open-readers/<source-file>.txt
  manifest.json
  CONTENT_LICENSES.md
  source/LICENSE_EVIDENCE.md
```

练习文本和源快照必须分开。练习文本只包含儿童实际打字内容；许可证、署名和改编说明写入清单文件，不写入练习正文。

### Manifest 字段

每篇内置素材都需要在 `public/materials/manifest.json` 中登记：

- `id`：稳定唯一 ID。
- `relativePath`：练习文本相对 `public/materials/` 的路径。
- `title`：显示标题。
- `difficulty`：`starter`、`intermediate` 或 `challenge`。
- `sourceUrl`：上游来源 URL。
- `sourceSnapshotUrl`：固定 source snapshot 或 commit URL。
- `licenseName` / `licenseUrl`：准确许可证名称和官方 URL。
- `licenseEvidenceUrl`：许可证证据 URL。
- `attribution`：署名文本。
- `adaptationNotes`：节选、ASCII 化或标点调整说明。
- `sourceSha256` / `practiceSha256`：源快照和练习文本的 SHA-256。
- `wordCount`：练习文本词数。
- `contentWarnings`：适龄提示，可为空数组。
- `reviewedBy`：至少两个独立 reviewer 标识。

### 许可证要求

当前允许：

- `CC0-1.0`
- `CC-BY-3.0`
- `CC-BY-4.0`
- `CC-BY-SA-4.0`
- `Public-Domain`

`CC-BY-3.0` 和 `CC-BY-4.0` 都可以采用，但必须保留准确版本号、官方许可证 URL、署名文本和改编说明。不能把 3.0 材料标成 4.0。

### 校验步骤

1. 准备练习文本和源快照。
2. 更新 `manifest.json`。
3. 更新 `CONTENT_LICENSES.md`。
4. 更新 `source/LICENSE_EVIDENCE.md`。
5. 运行：

```bash
npm run validate:materials
```

6. 通过后再运行：

```bash
npm run build
```

如果许可证 URL、SHA-256、词数、ASCII 内容、reviewer 数量或 orphan 文件不匹配，素材门禁会失败。
