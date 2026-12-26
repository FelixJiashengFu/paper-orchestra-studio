# PaperOrchestra Studio

**简体中文** · [English](README.en.md) · [下载 v1.8.0](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/tag/v1.8.0) · [安装指南](docs/INSTALL.md)

PaperOrchestra Studio 把研究想法、实验记录和图表组织成可继续编辑的 LaTeX 稿件。你可以在桌面工作台选模板、跟踪写作、核对引文并编译 PDF，也可以在智能体或命令行里运行同一套 Python 流水线。项目基于 Google Research 开源的 PaperOrchestra。[上游项目](https://github.com/google-research/paper-orchestra)

[![GitHub Release](https://img.shields.io/github/v/release/FelixJiashengFu/paper-orchestra-studio?label=Release)](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest)
[![Plugin parity](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml/badge.svg)](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

## 1.8.0 · 更稳，也更快

- **确认框真的等你回答。** 旧版点「删除项目」「停止」后，还没回答就已经执行。请升级桌面端。
- **停止就是全部停止。** 停止运行或退出 Studio 会结束它启动的所有下级进程。运行途中退出会先询问，之后可以续跑。
- **坏草稿不再拖垮整次运行。** 编译不过的草稿会重写。绘图代码在独立进程里限时执行，环境变量里不带 API Key。
- **长日志和大 PDF 更流畅。** 接收 1,500 行日志的 CPU 时间从 11.5 秒降到 1.0 秒，读取 20 MB PDF 从 110 毫秒降到 11 毫秒。

[1.8.0 更新说明](docs/releases/v1.8.0.md)

## 1.7 起 · 从实验记录到论文初稿

桌面端可以先写作、稍后再配置模型。选择提纲、空白页或本地文件，按需切换单栏、并排和 Markdown 预览。下图使用示例数据。

![左侧编辑研究问题，右侧预览实验表格](docs/assets/writing-workspace-1.7.png)

- **找回修改前的文字。** 在「版本记录」对照两份材料，可以只恢复实验记录，保留已经改好的思路。
- **决定哪些内容交给模型。** 「推敲措辞」在本机标出套话和证据范围。点击「检查并生成」后可选择本次写作风格，核对或排除全局偏好与记忆。
- **接着上次的进度。** 从具体错误跳到日志行，或在成果页适宽阅读、另存 PDF 和导出 Overleaf 包。断点续跑沿用上次的材料快照。

[写作与恢复指南](docs/WRITING_1.7.md) · [从源码运行](#从源码运行与验证)

[下载 Windows、macOS 和插件](#下载安装) · [用荧光光谱示例练习](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-Writing-Examples-v1.8.0.zip)

## 项目地图与分析台（1.6 起）

七个平台共用 **42 个模型工具、23 个工作流技能、8 个资源和 8 个提示模板**。DeepSeek Harness 可从左侧栏打开 PaperOrchestra。支持 MCP Apps 的客户端可调用 `po_open_workbench` 打开工作台，其余客户端可使用工具或导出离线 HTML。

![PaperOrchestra 项目地图，使用示例数据](docs/assets/studio-workspace-1.6.png)

- **项目与文献**　按标题、作者或 DOI 搜索，检查研究材料，对比多次运行，查找重复文献，浏览主题共现图。
- **稿件与数据**　对照数值和单位、引用键、审稿回复与 CSV 表格。13 个新增分析工具只在本地处理，不调用模型。
- **工作台**　参考 [Particle HIVE](https://github.com/FelixJiashengFu/particle-rust) 的浮动面板，可选 30 套配色，使用 `⌘K` 或 `Ctrl+K` 搜索项目和工具。DeepSeek Harness 已修复侧栏 HTTP 400 和工具跳转问题。

[1.6 使用指南](docs/STUDIO_PLUGINS_1.6.md) · [七平台安装](plugins/README.md) · [DeepSeek Harness 说明](plugins/dsh/README.md)

## v1.5.0 · 文献与证据

在桌面 **文献与图谱 → 批量导入** 中选择 BibTeX、RIS 或 CSL-JSON。下图的三条示例记录中有两个 DOI 仅大小写不同，预览默认勾选两条。确认后整批写入同一文献夹。[试用示例与导出方法](docs/REFERENCE_EXCHANGE.md)

![文献批量导入预览，显示重复 DOI 和待导入的两条题录](docs/screenshots/13-reference-exchange.png)

插件增加 5 个工具与 6 个技能。可以直接请智能体完成下面的任务。

> 从 10.1162/qss_a_00023 和 10.3233/ds-190016 双向追引，分别列出共同参考文献和同时引用两者的论文。在线补查题名和撤稿标记，保留未核实项，先不要入库。

[追踪引文](docs/CITATION_TRAIL.md) · [回到原文](docs/EVIDENCE_SEARCH.md) · [检查中英文措辞](docs/PROSE_LINT.md) · [整理源码副本](docs/SOURCE_CLEANUP.md) · [验证科研数据包](docs/RESEARCH_BUNDLE.md) · [发现外部科研技能](docs/OPEN_SOURCE_TOOLS.md)

## 从实验记录到初稿

![本次生成可选择自然清晰的写作风格，查看已排除的偏好](docs/assets/writing-guide-choices-1.7.png)

1. **整理材料。** 新建项目后直接写入或导入研究思路和实验记录，按需添加图表。桌面端将两栏保存为运行快照中的 `idea_sparse.md` 和 `experimental_log.md`。选择模板、配置模型，核对「检查并生成」窗口后再点「开始生成」。
2. **检查运行。** 大纲完成后进入文献检索与可选绘图，随后写出正文、模拟评审、润色和排版。桌面应用和浏览器工作台可以查看运行阶段及日志。需要调整订阅模型时，用浏览器的「订阅模型」页切换模型或暂停新调用。
3. **复核交付物。** 在 LaTeX 编辑器用 SyncTeX 对照 PDF 检查正文，打开引文报告确认未匹配条目，再运行版式、双盲和投稿预检。

| 运行目录中的文件 | 用来检查什么 |
| --- | --- |
| `final_paper.pdf` | 最终编译稿 |
| `content_refinement_workdir/final_refined_paper.tex` | 最终 LaTeX 源码 |
| `citation_audit.md`、`citation_audit.json` | 正文引文与参考文献能否对应，以及记录的核查状态 |
| `literature_agent_output/references_meta.json` | 文献检索到的来源、DOI 和链接 |
| `usage_report.json` | 各步骤、模型的调用和 Token 统计，以及适用时的费用估算 |
| `pipeline_state.json` | 每个阶段的运行、失败与续跑状态 |

想先走一遍流程，可以在[安装源码依赖](#从源码运行与验证)后，从 `paper-orchestra/` 运行下面的回归示例。它读取仓库自带的想法与实验记录，用本地替身模拟已登录的订阅 CLI 和学术数据源。命令会打印运行目录，其中包含示例稿和核查报告。带 `--latex stub` 的 PDF 是测试产物。装好 TeX 且希望检查实际排版时，将参数改成 `--latex real`。[示例材料](paper-orchestra/tests/e2e/fixtures) · [端到端脚本](paper-orchestra/tests/e2e/run_e2e.py)

```bash
.venv/bin/python tests/e2e/run_e2e.py --scenarios subscription --latex stub
```

<details>
<summary>展开示例稿件首页</summary>

一次使用实际 TeX 编译的离线演示生成了 2 页稿件。PDF 嵌入了 2 张图，正文的 8 条引文全部对应测试参考文献，用量报告记录了 39 次模拟订阅调用。示例内容与实验数字来自测试数据。

<img src="docs/screenshots/e2e-sample-draft.webp" alt="真实 LaTeX 编译的示例稿首页，包含正文、方法示意图、结果表与柱状图" width="620">

</details>

<a id="下载安装"></a>
<a id="快速开始"></a>

## 下载与快速开始

**v1.8.0** 提供桌面端 **0.5.0**、配套后端和全部插件。只需本地写作、预览和版本恢复时，可单独安装桌面端。[全部发布文件](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/tag/v1.8.0) · [版本说明](docs/releases/v1.8.0.md)

| 入口 | 环境 | 下载 |
| --- | --- | --- |
| Windows 桌面端 | Windows 10/11 x64 | [Windows 安装程序](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-Studio_0.5.0_x64-setup.exe) |
| macOS 桌面端 | macOS 11+，Apple 芯片与 Intel | [通用 DMG](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-Studio_0.5.0_universal.dmg) |
| Python 后端 | Python 3.11+，编译 PDF 需要 TeX | [后端及安装脚本](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-Backend-v1.8.0.zip) |
| 浏览器实时工作台 | Node.js 22+ | [实时工作台 ZIP](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-LiveWorkbench-v1.8.0.zip) |
| Claude Desktop 扩展 | Claude Desktop | [MCPB 扩展包](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0.mcpb) |
| Claude Cowork | Claude Desktop | [Cowork 插件](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0.plugin) |
| Claude Code 侧栏 | 需先安装 Claude Code 主插件 | [侧栏 ZIP](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-pane-1.8.0.zip) |
| 写作练习 | 虚构光谱数据，无需模型 | [示例填写单和两份 Markdown](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-Writing-Examples-v1.8.0.zip) |
| 文件校验 | SHA-256 | [SHA256SUMS.txt](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/SHA256SUMS.txt) |

### 桌面与浏览器工作台

1. 需要生成论文时，安装 Python 3.11+ 和 TeX 发行版，解压后端 ZIP。在解压目录运行 `bash setup-backend.sh`（macOS），或 `powershell -ExecutionPolicy Bypass -File .\setup-backend.ps1`（Windows）。
2. 安装并打开桌面应用。在「环境与算力」确认后端目录与 Python 解释器，配置模型 API Key、本地模型或下文的订阅模式。
3. 需要浏览器工作台时，解压对应 ZIP，在其中运行 `node server.mjs --open`。桌面应用打开后，浏览器可以通过本地桥接读取课题与运行。单独监控订阅调用时，直接打开「订阅模型」页即可。

系统可能会提示确认启动未签名或未公证的 v1.8.0 安装包，具体操作与非默认后端路径配置见[完整安装指南](docs/INSTALL.md)。工作台还有双击启动器、终端日志接入等选项。[实时工作台与集成](integrations/README.md)

### 智能体插件

以 Claude Code 和 Codex 为例，添加仓库的插件市场，再在宿主中启用 PaperOrchestra Studio。

```bash
# Claude Code
claude plugin marketplace add FelixJiashengFu/paper-orchestra-studio
claude plugin install paper-orchestra-studio@paper-orchestra-studio

# OpenAI Codex
codex plugin marketplace add FelixJiashengFu/paper-orchestra-studio

# DeepSeek Harness (macOS Desktop)
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add "github:FelixJiashengFu/paper-orchestra-studio#path:plugins/dsh"
```

安装后，请智能体先调用 `po_check_environment`，再提供想法和实验记录的路径、目标模板和模型配置。七个宿主的安装包、命令、工具清单和 Coder 工作区部署见插件文档。[Claude Code、Antigravity、Codex、Qoder、WorkBuddy／CodeBuddy、Muse、DeepSeek Harness (DSH)](plugins/README.md)

**1.8.0 插件下载** [Claude Code](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-claude-code.zip) · [Antigravity](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-antigravity.zip) · [Codex](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-codex.zip) · [Qoder](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-qoder.zip) · [WorkBuddy / CodeBuddy](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-workbuddy.zip) · [Muse](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-muse.zip) · [DeepSeek Harness (DSH)](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-dsh.zip)

### 使用本机订阅

先安装并登录所用平台的官方 CLI，再在后端 `.env` 中设置 `PO_HOST_AGENT=auto`，或指定 `claude-code`、`codex`、`antigravity`、`qoder`、`codebuddy`、`muse`。也可以让智能体通过 `po_settings_and_setup` 检查本机的订阅 CLI 并设置宿主。

订阅模式将写作任务交给本机已登录的 CLI，调用计入相应账号的额度。它传入文字和图表描述，保留稿件中的图表并跳过基于页面截图的版式评审。对模型和挡位的调整应用于后续调用。[订阅配置、支持范围与实测记录](docs/SUBSCRIPTION.md)

## 工作流如何连接

```mermaid
flowchart LR
    UI["桌面工作台 · Tauri / React"] --> CLI["写作命令行 · Python"]
    MCP["智能体 · Python MCP"] --> CLI
    MCP --> DB["课题与运行记录 · SQLite"]
    UI --> DB
    WEB["浏览器实时工作台 · Node.js"] --> BRIDGE["本机桌面桥接"]
    BRIDGE --> UI
    CLI --> PLAN["读取材料与选定模板 → 大纲"]
    PLAN --> LIT["文献检索与筛选"]
    PLAN --> FIG["读取附图或生成绘图"]
    LIT --> WRITE["写作 → 评审与润色 → LaTeX 编译"]
    FIG --> WRITE
    WRITE --> OUT["稿件 · 引文报告 · 用量报告"]
    PLAN -. 阶段状态 .-> STATE["运行目录 · pipeline_state.json"]
    WRITE -. 阶段状态 .-> STATE
    CLI -. 分步模型路由 .-> MODEL["模型 API · 本地模型 · 订阅 CLI"]
    WEB -. 订阅控制 .-> SETTINGS["本机订阅设置与调用记录"]
    MODEL -. 订阅读写 .-> SETTINGS
```

桌面应用和插件可以读取同一台机器上的课题及运行记录。浏览器工作台通过本地桥接获取桌面状态，以一份共享设置读取和控制订阅调用。生成稿件和报告存放在本机运行目录，所选模型与学术检索服务接收处理相应步骤所需的内容。[Python 入口](paper-orchestra/paper_writing_cli.py) · [桌面运行器](paper-orchestra-desktop/src-tauri/src/runner.rs) · [插件与桥接](plugins/README.md)

## 界面与工具

![浏览器工作台显示流水线阶段、日志与后台任务](docs/screenshots/09-live-workbench-overview.png)

| 运行搜索与日志筛选 | 订阅模型与调用记录 |
| --- | --- |
| ![可按项目、运行状态、日志阶段和内容筛选的运行页](docs/screenshots/10-live-workbench-runs.png) | ![浏览器工作台中的订阅模型设置和调用记录](docs/screenshots/11-live-workbench-models.png) |

<details>
<summary>查看科研工坊、绘图、文献与投稿工具的发布版截图</summary>

![科研工坊中的工作流、产出和报告预览](docs/screenshots/02-research-studio-artifacts.png)

| 图表与文献 | 投稿前检查与配置 |
| --- | --- |
| ![绘图审阅台的局部精修](docs/screenshots/03-figure-review-bench.png) | ![成果、核查和用量报告](docs/screenshots/05-artifacts-audit-usage.png) |
| ![文献库及引用关系图](docs/screenshots/04-library-knowledge-graph.png) | ![Python 环境、模型配置和 GPU 主机](docs/screenshots/06-settings-providers-gpu.png) |

</details>

桌面工作台与浏览器面板借鉴 Apple 的侧栏和工具栏分组、Google Material 的图标与色彩角色，并在对应场景保留键盘操作和焦点提示。浏览器截图来自演示数据。[Apple 界面指南](https://developer.apple.com/design/human-interface-guidelines/) · [Swift-DocC-Render](https://github.com/swiftlang/swift-docc-render) · [Material Design Icons](https://github.com/google/material-design-icons) · [Material Color Utilities](https://github.com/material-foundation/material-color-utilities)

| 工作环节 | 支持的操作 |
| --- | --- |
| 工作台导航 | 在桌面按 `⌘K`（macOS）或 `Ctrl+K`（Windows）搜索项目、面板和操作。工作区在编辑后自动保存，并显示保存状态。[桌面使用说明](paper-orchestra-desktop/README.md) |
| 运行排查 | 在浏览器按项目或状态定位运行，按关键词或级别筛选最近 100 条日志，下载可见日志或复制运行目录。切换 LaTeX 文件或面板时，工作台会保留当前会话里的编辑草稿。[实时工作台](integrations/README.md) |
| 写作与排版 | 19 套会议、期刊、中文与数模模板，按任务配置模型，LaTeX 编辑与 PDF 双向 SyncTeX。[模板](paper-orchestra/templates/) · [模型配置](paper-orchestra/docs/PROVIDERS_zh.md) |
| 文献与证据 | 8 个学术检索源，文献库与引用图谱，可选 DOI 核验、撤稿或更正查询、Zotero 与 Overleaf 同步。[文献和同步工具](plugins/README.md) |
| 科研和绘图 | 论文精读、综述、选题、复现、数学建模、数据分析，科研绘图及框选局部精修。[桌面功能说明](paper-orchestra-desktop/README.md) |
| 修回与投稿 | 审稿意见响应矩阵、页数和摘要预检、双盲检查、LaTeX 日志诊断、`latexdiff`、arXiv 打包及可选 Lean 4 核查。[投稿与开源工具](docs/OPEN_SOURCE_TOOLS.md) |
| 阅读与导出 | Markdown、KaTeX、Mermaid、目录导航，Word、PDF 和 HTML 导出。[桌面功能说明](paper-orchestra-desktop/README.md) |

## 从源码运行与验证

需要 Python 3.11+ 和 Node.js。浏览器工作台使用 Node.js 22+，桌面前端需要 22.13+。编译稿件需要 TeX，运行原生桌面端还需要 Rust 和各平台的 Tauri 构建依赖。以下命令从仓库根目录开始，使用 Bash。Windows 的虚拟环境解释器在 `.venv\Scripts\python.exe`。[桌面构建说明](paper-orchestra-desktop/README.md)

```bash
cd paper-orchestra
python3 -m venv .venv
.venv/bin/python -m pip install --prefer-binary -r requirements.txt
cp -n .env.example .env
.venv/bin/python paper_writing_cli.py --help
cd ..

# 桌面源码运行
cd paper-orchestra-desktop
npm ci
npm run tauri dev
```

### 校验材料与续跑

在 `paper-orchestra/` 下用 `--check-inputs` 检查材料、模板及输出目录所需条件。这一步无需模型配置，也不会写入文件。

```bash
.venv/bin/python paper_writing_cli.py --check-inputs \
  --raw_materials_dir tests/e2e/fixtures \
  --latex_template_dir templates/cvpr2025
```

流水线中断后，原生成命令追加 `--resume --output_dir <原运行目录>` 即可续跑。续跑会验证阶段产物和材料版本，保留仍可用的结果，从失效的阶段继续。使用 `pipeline_state.json` 查找失败阶段和错误信息。桌面应用和 MCP 插件续跑时会沿用原运行的输入快照与配置。

### 自动化检查

分别从仓库根目录运行以下命令。

```bash
paper-orchestra/.venv/bin/python -m unittest discover -s paper-orchestra/tests -v
(cd paper-orchestra && .venv/bin/python tests/e2e/run_e2e.py)
python3 plugins/scripts/verify_platforms.py --strict
python3 -m unittest discover -s plugins/tests -v
(cd paper-orchestra-desktop && npm run build)
(cd paper-orchestra-desktop && npm test)
cargo test --manifest-path paper-orchestra-desktop/src-tauri/Cargo.toml
```

| 验证方式 | 覆盖范围 |
| --- | --- |
| Python 单元测试与离线端到端测试 | 模型路由、订阅适配、稿件和报告契约。端到端用例使用模拟模型和学术数据源，默认在检测到 TeX 时进行实际编译。[用例与运行方式](paper-orchestra/tests/e2e/run_e2e.py) |
| 源码端到端核验 | 使用真实 TeX 通过旧配置、自带图表、报告写入故障、自定义服务商、自动路由、订阅六种离线场景，另外核验了服务商诊断。 |
| Python 回归 CI | 后端测试和离线示例覆盖旧配置、已有图表与自定义服务商三条路径。[CI 工作流](.github/workflows/pipeline.yml) |
| 插件一致性检查与 CI | 七个平台的清单、技能和 MCP 握手，覆盖 Ubuntu、macOS、Windows。实际安装与登录依赖对应宿主。[CI 工作流](.github/workflows/plugin-parity.yml) |
| 已公开的真实订阅实跑 | v1.3.0 发布说明记录了 Windows 上用 Antigravity 完成的一篇 9 页示例稿及其中途模型切换。各宿主的登录、安装与长跑验证范围以实测记录为准。[v1.3.0 发布记录](docs/releases/v1.3.0.md) |

## 文档与许可

| 文档 | 内容 |
| --- | --- |
| [安装指南](docs/INSTALL.md) | 下载、首次启动与后端路径 |
| [订阅模式](docs/SUBSCRIPTION.md) · [实时工作台](integrations/README.md) | 模型和挡位、暂停新调用、浏览器启动 |
| [Python 后端](paper-orchestra/README.md) · [桌面应用](paper-orchestra-desktop/README.md) | 命令行、图文操作与构建 |
| [平台插件](plugins/README.md) · [开源工具箱](docs/OPEN_SOURCE_TOOLS.md) | MCP 接口、投稿核查、可选依赖 |
| [发布说明](docs/releases/) · [后端变更记录](paper-orchestra/CHANGELOG_zh.md) | 正式发布和上游扩展 |

项目采用 Apache License 2.0。感谢 Google Research PaperOrchestra、Lattice、Nature-Paper-Skills 和原有 LaTeX 模板的开源贡献。[许可证](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)
