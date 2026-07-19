# Key Trail（儿童键盘盲打练习器）

Key Trail 是面向 10-12 岁儿童的英文 US QWERTY 盲打练习 PWA。应用无账号、无广告、无遥测，课程进度、导入素材和练习结果默认只保存在当前浏览器。

## 功能

- 7 阶段渐进课程：主行、上排、下排、大写与 Shift、数字、符号、短文。
- 错键不前进、允许温和重试，准确率决定星级，速度不参与解锁。
- US QWERTY 虚拟键盘、指法区域和双手 Shift 提示。
- Chrome/Edge 目录递归导入，Firefox/其它浏览器提供目录或多文件降级。
- UTF-8 `.txt`/`.md` 素材导入、ASCII 规范化和导入限制。
- 完整练习导入文本；单文件支持到 5 MiB，练习页对长文本分窗显示而不截断目标。
- 小写、大写、数字、符号四类练习范围可任意组合；未选字符仍完整显示并自动跳过。
- 长文位置自动保存，可恢复、从头练习或使用完整原文位置滑块跳转。
- Web Speech API 在用户点击练习区或开始输入后先读完整单词，并可选继续逐字符提示。
- 设置页提供语音测试按钮，复用练习时的单词优先发音流程。
- 设置页支持英文/中文界面切换。
- 13 篇内置材料提供离线生成并审核的中文段落辅助和重点词义。
- Service Worker 离线应用壳与更新提示。
- 13 篇经过许可证、署名、适龄性和校验值门禁的儿童阅读材料；当前内置文本为 CC BY 4.0，发布门禁也允许准确标注的 CC BY 3.0。

## 安装运行

要求 Node.js 20 或更高版本。

本项目没有独立应用后端。下面的端口配置指 Vite 本地开发服务器或构建后的本地预览服务器。

### 安装 Node.js 和 npm

`npm` 会随 Node.js 一起安装。本项目已经包含 `package.json` 和 `package-lock.json`，初始化项目时应执行 `npm install` 安装锁定依赖，不需要重新运行 `npm init`。

#### Windows 10/11

Windows 可以任选以下一种方式安装 Node.js 和 npm。有图形界面时，推荐先用图形安装包；熟悉命令行时可用 `cmd` 或 PowerShell。

##### 图形界面安装

1. 打开浏览器访问 <https://nodejs.org/>。

2. 下载 `LTS` 版本的 Windows Installer（`.msi`）。

3. 双击安装包，按默认选项安装。默认安装会同时安装 `node`、`npm`，并把它们加入 `PATH`。

4. 安装完成后，关闭并重新打开 `cmd` 或 PowerShell，让 `PATH` 生效。

5. 确认版本。`node` 需要 20 或更高版本：

```cmd
node -v
npm -v
```

6. 进入项目目录并初始化依赖。路径按本机实际位置替换：

```cmd
cd /d C:\path\to\keyboard_typing_trainer
npm install
```

##### cmd 安装

1. 打开“命令提示符”或 Windows Terminal 的 `Command Prompt`。

2. 如果系统支持 `winget`，安装 Node.js LTS：

```cmd
winget install OpenJS.NodeJS.LTS
```

3. 安装完成后，关闭并重新打开 `cmd`。

4. 确认版本。`node` 需要 20 或更高版本：

```cmd
node -v
npm -v
```

5. 进入项目目录并初始化依赖。路径按本机实际位置替换：

```cmd
cd /d C:\path\to\keyboard_typing_trainer
npm install
```

##### PowerShell 安装

1. 打开 PowerShell。

2. 如果系统支持 `winget`，安装 Node.js LTS：

```powershell
winget install OpenJS.NodeJS.LTS
```

3. 安装完成后，关闭并重新打开 PowerShell。

4. 确认版本。`node` 需要 20 或更高版本：

```powershell
node -v
npm -v
```

5. 进入项目目录并初始化依赖。路径按本机实际位置替换：

```powershell
cd C:\path\to\keyboard_typing_trainer
npm install
```

如果 PowerShell 报 `npm.ps1 cannot be loaded`，可以改用 `cmd.exe` 执行同样命令，或在 PowerShell 中为当前用户放开本地脚本执行：

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

#### Ubuntu 22.04

Ubuntu 22.04 默认软件源中的 Node.js 版本可能低于本项目要求。推荐使用 NodeSource 安装当前 LTS 版本。

1. 安装基础工具：

```bash
sudo apt update
sudo apt install -y ca-certificates curl gnupg
```

2. 配置 NodeSource LTS 源并安装 Node.js：

```bash
curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
sudo apt install -y nodejs
```

3. 确认版本。`node` 需要 20 或更高版本：

```bash
node -v
npm -v
```

4. 进入项目目录：

```bash
cd /root/dev/agent_workspace/tiny_proj/keyboard_typing_trainer
```

如果项目在其它位置，替换成实际路径。

5. 初始化本项目依赖：

```bash
npm install
```

### 开发模式

1. 进入项目目录：

```bash
cd /root/dev/agent_workspace/tiny_proj/keyboard_typing_trainer
```

2. 安装依赖：

```bash
npm install
```

如果已经在上一节完成过 `npm install`，这一步可以跳过。

3. 使用默认端口启动开发服务器：

```bash
npm run dev
```

4. 浏览器打开终端显示的本地地址，通常是 `http://localhost:5173/`。

5. 如需指定端口，使用 `-- --port` 传给 Vite：

```bash
npm run dev -- --host 127.0.0.1 --port 5180 --strictPort
```

`--strictPort` 会在端口被占用时直接失败，便于确认实际端口。去掉 `--strictPort` 时，Vite 可能自动切到下一个可用端口。

如需让同一局域网内其它设备访问，可显式监听所有网卡：

```bash
npm run dev -- --host 0.0.0.0 --port 5180 --strictPort
```

只在可信网络中使用 `0.0.0.0`。目录选择、PWA 和 Service Worker 需要 `localhost` 或 HTTPS，局域网 HTTP 地址可能只能验证普通页面功能。

### 构建后预览

1. 生成生产构建：

```bash
npm run build
```

2. 使用默认预览端口启动：

```bash
npm run preview
```

3. 或指定预览端口：

```bash
npm run preview -- --host 127.0.0.1 --port 4180 --strictPort
```

## 验证

```bash
npm run check
npm run lint
npm test
npm run validate:materials
npm run build
```

`npm run build` 会先执行素材门禁，许可证、审核状态、ASCII、词数或 SHA-256 不匹配都会阻止构建。

## 确认运行版本

页面底部会显示当前运行包的版本和 revision，例如 `v0.1.0 · rev 1fb8315 · commit 2026-07-17 16:32`。鼠标悬停可看到完整 commit、提交时间和构建时间。

在普通 git 工作区中，Vite 会从 `.git` 读取这些信息。通过 `git archive` 导出的源码包没有 `.git` 目录，因此项目使用 `export-subst` 在 archive 时写入 commit OID 和提交时间。推荐从明确 ref 导出：

```bash
git archive --format=zip -o key-trail.zip origin/master keyboard_typing_trainer
```

导出后可直接检查源码包是否包含预期 revision：

```bash
unzip -p key-trail.zip keyboard_typing_trainer/src/buildArchiveInfo.ts
```

如果 footer 显示的是新 revision，但浏览器仍看到旧界面，优先清理 PWA Service Worker 和 Cache Storage，或换无痕窗口重新打开。

## 浏览器支持

- Chrome/Edge：完整 MVP，包括 File System Access API 目录递归和 PWA 安装。
- Firefox：核心练习、IndexedDB、报告、`webkitdirectory`/多文件降级。
- Safari、手机和无物理键盘设备：不属于 MVP 验收范围。

## 添加练习内容

普通用户不需要修改项目文件。打开应用的 `Library` 页面，使用 `Choose files` 或 `Choose folder` 导入本地 UTF-8 `.txt` / `.md` 文件即可。导入文本会被规范化为 ASCII 练习文本，并完整保存到当前浏览器的 IndexedDB，不会写入 `public/materials/`，也不会上传。单文件上限是 5 MiB，练习页只分窗显示长文本，不会把练习目标截断成开头一段。设置中的字符类别只决定哪些字符需要输入，不会从页面删除原文；未完成位置只以素材指纹和原文偏移保存在本机，不保存第二份原文。

开发者如果要把新文本作为“内置素材”随应用发布，不能只把文件放进 `public/materials/`。内置素材必须走许可门禁：

1. 将练习文本放到 `public/materials/<category>/<source>/...`。
2. 将源文本快照放到 `public/materials/source/<category>/<source>/...`。
3. 更新 `public/materials/manifest.json`，填写稳定 ID、来源、许可证、署名、hash、难度、适龄审核等字段。
4. 更新 `public/materials/CONTENT_LICENSES.md` 和 `public/materials/source/LICENSE_EVIDENCE.md`。
5. 运行 `npm run validate:materials`，再运行 `npm run build`。

详细步骤见 [`docs/materials-guide.md`](docs/materials-guide.md)。

后续问题和中英文对照调研见 [`docs/follow-up-issues-and-bilingual-reading.md`](docs/follow-up-issues-and-bilingual-reading.md)。

## 项目结构

```text
src/domain/       练习状态机、统计、奖励、键位、报告
src/services/     素材导入 Worker、内置素材和 TTS 适配
src/storage/      IndexedDB schema 与事务
src/components/   可复用界面组件
src/pages/        首页、课程、练习、结果、进度、设置
public/materials/ 独立许可的源快照、练习文本和 manifest
scripts/          素材发布门禁
docs/             产品需求、技术架构、素材维护指南和后续调研记录
```

## 内容许可

项目代码与内置素材分开管理许可。内置阅读材料的来源、许可证版本、署名和改编说明见 [`public/materials/CONTENT_LICENSES.md`](public/materials/CONTENT_LICENSES.md)；逐项机器可读记录见 [`public/materials/manifest.json`](public/materials/manifest.json)。

CC BY 3.0 或 CC BY 4.0 的署名信息随应用包通过 `CONTENT_LICENSES.md` 和 `manifest.json` 分发，不写入儿童实际练习文本。若以后导出或单独分发素材包，必须同时带上对应许可证清单。
