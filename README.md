# PaperOrchestra Studio

**简体中文** · [English](README.en.md) · [下载 v1.9.0](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/tag/v1.9.0) · [安装指南](docs/INSTALL.md)

<a href="https://github.com/FelixJiashengFu/paper-orchestra-studio#start-of-content" title="打开仓库后，点击右上角的 Star"><img src=".github/star-zh.svg" width="182" height="36" alt="在 GitHub 点星 · paper-orchestra-studio"></a>

把研究想法、实验记录和图表整理成可以继续编辑的 LaTeX 论文。你可以用桌面应用写作和跟踪进度，也可以在 Claude Code、Codex 等智能体或命令行里运行同一套流水线。项目基于 Google Research 开源的 [PaperOrchestra](https://github.com/google-research/paper-orchestra)。

[![Release](https://img.shields.io/github/v/release/FelixJiashengFu/paper-orchestra-studio?label=Release)](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest)
[![Desktop app](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/desktop.yml/badge.svg?branch=main)](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/desktop.yml)
[![Paper pipeline](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/pipeline.yml/badge.svg?branch=main)](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/pipeline.yml)
[![Plugin parity](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml/badge.svg?branch=main)](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

![工作台：左侧写研究思路，右侧预览实验记录里的表格](docs/screenshots/desktop-workspace.webp)

<sub>本页截图使用虚构的示例数据。</sub>

## 它能做什么

| 环节 | 功能 |
| --- | --- |
| 整理材料 | 并排写研究思路和实验记录，自动保存，可以对照并恢复旧版本。没有模型也能用。 |
| 生成初稿 | 大纲、文献检索、绘图、正文、模拟评审、润色、编译 PDF。中断后可以续跑。 |
| 文献 | 8 个学术检索源，DOI 和 PDF 入库，知识图谱，BibTeX、RIS、CSL-JSON 批量导入。插件还能同步 Zotero 和 Overleaf。 |
| 图表 | 用数据画图、画矢量示意图，框选局部后只改那一块，每一版都能找回。 |
| 核查 | 逐条核对引文，统计模型用量和估算费用，检查双盲、页数和 arXiv 投稿包。 |
| 科研工坊 | 论文精读、综述、选题、数据分析、文献复现、数学建模。 |

自带 19 套模板：CVPR、ICLR、NeurIPS、ICML、AAAI、ACL、IEEE、ACM、Nature 系列、ACS、RSC、AIP、Elsevier、中文期刊和数学建模。[全部模板](paper-orchestra/templates/)

生成的是初稿。投稿前请自己核对每一处数据、引文和结论。

## 1.9.0 更新

- **切换源码时保住新输入。** 读取另一个文件期间继续打字，编辑器会留在当前稿件。保存和恢复原稿前会比对文件内容，识别时间戳相同的外部修改。
- **断点续跑保留用量。** 用量页分别显示续跑前和本次新增的调用次数、失败次数与 token 数。两篇论文同时生成时分别计数。
- **长论文可以直接跳页。** 输入页码后按回车。查看用量或核查报告再返回，阅读器会回到刚才那一页。图表、日志和源码按需加载。
- **图表修改认准正文版本。** 历史版可预览或恢复。修改前检查当前版本，避免把旧图上的框选误用到新图上。

[完整更新说明](docs/releases/v1.9.0.md) · [历史版本](docs/releases/)

<a id="下载安装"></a>
<a id="快速开始"></a>

## 下载与安装

只想在本机写作、预览和找回旧版本，装桌面端就够了。要生成论文，再装 Python 后端。

| 入口 | 环境 | 下载 |
| --- | --- | --- |
| Windows 桌面端 0.6.0 | Windows 10/11 x64 | [安装程序](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/PaperOrchestra-Studio_0.6.0_x64-setup.exe) |
| macOS 桌面端 0.6.0 | macOS 11+，Apple 芯片与 Intel | [通用 DMG](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/PaperOrchestra-Studio_0.6.0_universal.dmg) |
| Python 后端 | Python 3.11+，编译 PDF 需要 TeX | [后端与安装脚本](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/PaperOrchestra-Backend-v1.9.0.zip) |
| 浏览器工作台 | Node.js 22+ | [实时工作台 ZIP](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/PaperOrchestra-LiveWorkbench-v1.9.0.zip) |
| 写作练习 | 虚构的光谱数据，不需要模型 | [示例填写单和两份 Markdown](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/PaperOrchestra-Writing-Examples-v1.9.0.zip) |
| 文件校验 | SHA-256 | [SHA256SUMS.txt](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/SHA256SUMS.txt) |

智能体插件的下载见[下文](#智能体插件)。

1. **安装桌面端。** 安装包没有代码签名，macOS 版也未经 Apple 公证，第一次打开时系统会提示。请先核对校验值，再按[安装指南](docs/INSTALL.md)放行。
2. **安装后端。** 解压后端 ZIP，在解压目录运行 `bash setup-backend.sh`（macOS）或 `powershell -ExecutionPolicy Bypass -File .\setup-backend.ps1`（Windows）。脚本会装到用户目录下的 `paper-orchestra`。
3. **连接两者。** 在 Studio 的「环境与算力」核对后端目录和 Python 解释器，再选一种模型来源：API Key、本机的 Ollama 等服务，或[已有的订阅](#使用已有的订阅)。

升级时重新下载并再运行一次即可，后端的 `.env`、密钥和 `.venv` 会保留。桌面端、后端和插件请一起升级。

## 写第一篇论文

1. **准备材料。** 新建项目，选提纲、空白页或已有文件，写下研究思路和实验记录，需要时附上图表，再选模板。
2. **检查。** 点「检查并生成」。它在本机核对材料、模板、后端、TeX 和模型配置，列出会带给模型的偏好和记忆，这时可以排除。
3. **生成。** 一次完整运行会调用模型几十次，通常要几十分钟。在「运行与日志」看阶段和花费，可以随时停止，之后续跑。
4. **复核。** 在「成果与 PDF」读稿、对照 LaTeX 源码修改、查看引文核查，再导出 PDF 或 Overleaf 包。

想先练手，可以用[荧光光谱示例](docs/examples/README.md)，全程不调用模型。更多操作见[写作与恢复指南](docs/WRITING_1.7.md)和[桌面应用说明](paper-orchestra-desktop/README.md)。

<details>
<summary>运行目录里有什么</summary>

| 文件 | 用来检查什么 |
| --- | --- |
| `final_paper.pdf` | 最终编译稿 |
| `content_refinement_workdir/final_refined_paper.tex` | 最终 LaTeX 源码 |
| `citation_audit.md`、`citation_audit.json` | 正文引文与参考文献能否对应，以及核查状态 |
| `literature_agent_output/references_meta.json` | 文献的来源、DOI 和链接 |
| `usage_report.json` | 各模型的累计调用次数、Token 和费用估算，以及本次续跑的新增用量 |
| `pipeline_state.json` | 每个阶段的进度、失败原因和续跑状态 |

</details>

## 界面

| 运行与日志 | 引用核查 |
| --- | --- |
| ![运行阶段、花费和可筛选的日志](docs/screenshots/desktop-runs.webp) | ![逐条核对参考文献的来源和 DOI](docs/screenshots/desktop-citations.webp) |
| **绘图：框选后只改局部** | **文献图谱与阅读顺序** |
| ![框选图例并输入修改要求](docs/screenshots/desktop-figures.webp) | ![文献知识图谱、推荐阅读顺序和对比表](docs/screenshots/desktop-library.webp) |
| **科研工坊** | **环境与算力** |
| ![数据分析工作流的参数和报告](docs/screenshots/desktop-research.webp) | ![后端路径、Python、模型和文献源设置](docs/screenshots/desktop-settings.webp) |

按 `⌘K`（macOS）或 `Ctrl+K`（Windows）可以跳到任何项目、面板或操作。

## 智能体插件

七个平台共用 **42 个工具、23 个工作流技能、8 个资源和 8 个提示模板**，另有 71 个工具可以操作正在运行的 Studio。工具服务只需要 Python 3.9+，不用安装依赖。

```bash
# Claude Code
claude plugin marketplace add FelixJiashengFu/paper-orchestra-studio
claude plugin install paper-orchestra-studio@paper-orchestra-studio

# OpenAI Codex
codex plugin marketplace add FelixJiashengFu/paper-orchestra-studio

# DeepSeek Harness (macOS Desktop)
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add "github:FelixJiashengFu/paper-orchestra-studio#path:plugins/dsh"
```

装好后，请智能体先调用 `po_check_environment`，再告诉它材料路径、模板和要做的事。例如：

> 用 PaperOrchestra 检查 `~/notes/idea.md` 和 `~/notes/log.md` 是否够写一篇 ACS 论文，缺什么列出来，先不要开始生成。

支持 MCP Apps 的客户端可以用 `po_open_workbench` 打开内嵌工作台，DeepSeek Harness 可从左侧栏进入。

![内嵌工作台的项目地图](docs/assets/studio-workspace-1.6.png)

**离线安装包** [Claude Code](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-claude-code.zip) · [Antigravity](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-antigravity.zip) · [Codex](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-codex.zip) · [Qoder](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-qoder.zip) · [WorkBuddy / CodeBuddy](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-workbuddy.zip) · [Muse](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-muse.zip) · [DeepSeek Harness](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-dsh.zip)

**Claude 桌面端** [MCPB 扩展](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0.mcpb) · [Cowork 插件](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0.plugin) · [Claude Code 侧栏](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-pane-1.9.0.zip)（需要先装主插件）

[各平台安装与工具清单](plugins/README.md) · [分析台指南](docs/STUDIO_PLUGINS_1.6.md) · [Coder 工作区](plugins/coder/README.md)

## 使用已有的订阅

没有 API Key 也能生成论文。安装并登录官方命令行（Claude Code、Codex、Antigravity、Qoder、CodeBuddy 或 Muse），然后在 Studio 的「环境与算力 → 模型服务 → 本机订阅」里选中它，或在后端 `.env` 里写 `PO_HOST_AGENT=auto`。

调用计入你自己账号的额度。这种模式只传文字：图表会进论文，但模型看不到图，按页面截图检查版式的步骤会跳过。[设置方法与实测记录](docs/SUBSCRIPTION.md)

## 浏览器工作台

解压工作台 ZIP，运行 `node server.mjs --open`，或双击 `start-panel.command`（macOS）、`start-panel.cmd`（Windows）。它通过本机桥接读取 Studio 的项目和日志，也能在运行途中切换订阅模型或暂停新调用。[使用说明](integrations/README.md)

| 总览 | 订阅模型与调用记录 |
| --- | --- |
| ![流水线阶段、当前调用与后台任务](docs/screenshots/09-live-workbench-overview.png) | ![切换订阅模型和查看每次调用](docs/screenshots/11-live-workbench-models.png) |

## 工作原理

```mermaid
flowchart LR
    UI["桌面应用 · Tauri / React"] --> CLI["写作流水线 · Python"]
    MCP["智能体 · Python MCP"] --> CLI
    UI --> DB[("项目与运行记录 · SQLite")]
    MCP --> DB
    WEB["浏览器工作台 · Node.js"] -->|本机桥接| UI
    CLI --> PLAN["大纲"]
    PLAN --> LIT["文献检索与筛选"]
    PLAN --> FIG["读取附图或绘图"]
    LIT --> WRITE["正文 → 评审与润色 → 编译"]
    FIG --> WRITE
    WRITE --> OUT["PDF · LaTeX · 引文与用量报告"]
    CLI -. 每一步可选模型 .-> MODEL["模型 API · 本地模型 · 订阅命令行"]
```

| 目录 | 内容 |
| --- | --- |
| [`paper-orchestra/`](paper-orchestra/README.md) | Python 流水线、模板和命令行工具 |
| [`paper-orchestra-desktop/`](paper-orchestra-desktop/README.md) | 桌面应用 |
| [`plugins/`](plugins/README.md) | 七个智能体平台的插件，由 `plugins/shared/` 生成 |
| [`integrations/`](integrations/README.md) | 浏览器工作台、Qoder 插件和工具地图 |

### 数据去了哪里

- 项目、稿件、报告和密钥都存在本机。密钥写在后端的 `.env`，日志里会打码。
- 开始生成后，材料会发送给你选的模型，检索词和文献标题会发送给学术检索源。
- 绘图和数据分析会运行模型写的 Python 代码。代码限时执行，环境变量里不带 API Key，但这**不是沙箱**，仍能读取本机文件。

<a id="从源码运行与验证"></a>

## 从源码运行

需要 Python 3.11+。桌面端还需要 Node.js 22.13+、Rust 和各平台的 Tauri 构建依赖。以下命令使用 Bash，从仓库根目录开始。Windows 上的解释器是 `.venv\Scripts\python.exe`。

```bash
# 后端
cd paper-orchestra
python3 -m venv .venv
.venv/bin/python -m pip install --prefer-binary -r requirements.txt
cp -n .env.example .env
.venv/bin/python paper_writing_cli.py --help

# 桌面端
cd ../paper-orchestra-desktop
npm ci
npm run tauri dev
```

命令行参数、续跑和不花钱的离线演示见[后端说明](paper-orchestra/README.md)，打包安装程序见[桌面端说明](paper-orchestra-desktop/README.md#自己打包安装程序)。

### 测试

在仓库根目录运行：

```bash
paper-orchestra/.venv/bin/python -m unittest discover -s paper-orchestra/tests
(cd paper-orchestra && .venv/bin/python tests/e2e/run_e2e.py)      # 离线端到端，模拟模型和学术数据源
python3 plugins/scripts/verify_platforms.py --strict
python3 -m unittest discover -s plugins/tests
(cd paper-orchestra-desktop && npm test && npm run build)
cargo test --manifest-path paper-orchestra-desktop/src-tauri/Cargo.toml
```

| CI | 覆盖范围 |
| --- | --- |
| [Paper pipeline](.github/workflows/pipeline.yml) | 后端测试：Linux / 3.11、Windows / 3.12、macOS / 3.13。用真实 TeX 跑三个离线端到端场景 |
| [Plugin parity](.github/workflows/plugin-parity.yml) | 七个平台的清单、技能和 MCP 握手，覆盖 Linux、macOS、Windows 和 Python 3.9 |
| [Desktop app](.github/workflows/desktop.yml) | macOS 与 Windows 的界面和 Rust 测试，合并后构建安装包 |

自动测试不使用真实的付费模型。各订阅命令行的实测范围见[订阅模式](docs/SUBSCRIPTION.md)。

## 文档

| 主题 | 文档 |
| --- | --- |
| 安装和上手 | [安装指南](docs/INSTALL.md) · [写作与恢复](docs/WRITING_1.7.md) · [桌面应用](paper-orchestra-desktop/README.md) |
| 模型 | [平台与文献源配置](paper-orchestra/docs/PROVIDERS_zh.md) · [订阅模式](docs/SUBSCRIPTION.md) |
| 文献与证据 | [批量导入导出](docs/REFERENCE_EXCHANGE.md) · [引文追踪](docs/CITATION_TRAIL.md) · [原文定位](docs/EVIDENCE_SEARCH.md) |
| 改稿与投稿 | [措辞检查](docs/PROSE_LINT.md) · [源码整理](docs/SOURCE_CLEANUP.md) · [科研数据包](docs/RESEARCH_BUNDLE.md) · [开源工具](docs/OPEN_SOURCE_TOOLS.md) |
| 变更记录 | [发布说明](docs/releases/) · [后端变更](paper-orchestra/CHANGELOG_zh.md) |

## 许可

[Apache License 2.0](LICENSE)。感谢 Google Research PaperOrchestra、Lattice、Nature-Paper-Skills 和各 LaTeX 模板的作者。[第三方声明](THIRD_PARTY_NOTICES.md)
