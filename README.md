<div align="center">

<img src="docs/assets/logo.svg" width="96" alt="PaperOrchestra Studio">

# PaperOrchestra Studio

**从想法到投稿的本地 AI 科研写作工作台**

多智能体论文流水线 · LaTeX 桌面工作台 · 六个智能体平台的同款插件 · 用订阅额度就能跑

**简体中文** · [English](README.en.md)

[![Release](https://img.shields.io/github/v/release/FelixJiashengFu/paper-orchestra-studio?color=2b4a70&label=release)](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest)
[![Plugin parity](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml/badge.svg)](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-2b4a70)](LICENSE)
![Platforms](https://img.shields.io/badge/desktop-macOS%20%7C%20Windows-2b4a70)
![Python](https://img.shields.io/badge/python-3.11%2B-2b4a70)
![MCP](https://img.shields.io/badge/MCP-24%20tools%20%2B%2071%20bridge-2b4a70)
![No API key needed](https://img.shields.io/badge/API%20key-optional-3a7d5c)

[下载安装](#下载安装) · [快速开始](#快速开始) · [订阅即用](#订阅即用不填-api-key) · [核心特性](#核心特性) · [智能体插件](#智能体平台插件) · [开源工具箱](#开源工具箱) · [文档](#文档索引)

<img src="docs/screenshots/01-workspace.png" width="880" alt="论文工作台：模板选择与 19 步分任务模型路由">

</div>

---

## 这是什么

PaperOrchestra Studio 把「一个研究想法 + 一份实验记录」变成一篇**可编译、可核查、可投稿**的论文，全部在你自己的电脑上完成。它基于 Google 开源的多智能体论文框架 [`google-research/paper-orchestra`](https://github.com/google-research/paper-orchestra) 深度扩展而来：保留原有零回退兼容性的同时，提供跨平台（macOS / Windows）桌面工作台、20+ 模型平台按步路由、8 源学术检索、双向 SyncTeX 实时编辑器、19 套会议/期刊 LaTeX 模板，以及离线投稿核查、科研工坊与类 Claude Artifacts 阅读导出工具。

| 你想怎么用 | 入口 | 需要什么 |
| --- | --- | --- |
| **在智能体里说句话就开工** | Claude Code、Google Antigravity、OpenAI Codex、Qoder、WorkBuddy / CodeBuddy、Meta Muse 的同款插件 | 该平台的订阅即可，[不必有 API Key](#订阅即用不填-api-key) |
| **要一个看得见的工作台** | Tauri 桌面应用（macOS / Windows） | Python 3.11+、TeX；模型用 API Key 或订阅 |
| **接进自己的脚本** | `paper_writing_cli.py` 命令行 | 同上 |
| **盯着运行、随时换模型** | 实时论文工作台（浏览器，`integrations/live-workbench`） | Node 22+；项目与运行读自桌面应用，「订阅模型」页不开桌面应用也能用 |

这些入口背后是同一套 Python 后端和同一份数据，装了桌面应用后，智能体还能通过桥接服务直接操作正在运行的应用。

三条不会让步的原则：

- **不编造**：DOI、引文、数据、基金号一律不许凭空生成；每次运行自动产出引文核查报告，查不到的明确标为「不可核实」。
- **本地优先**：稿件、文献库、密钥都留在本机；密钥只存在 `paper-orchestra/.env`，日志自动打码。
- **说清边界**：哪些功能有自动化测试、哪些还没在真实环境跑过，[下面逐项列出](#已验证与尚未验证)。

---

## 快速开始

### 方式一：在智能体里用（最快）

```bash
# Claude Code
claude plugin marketplace add FelixJiashengFu/paper-orchestra-studio
claude plugin install paper-orchestra-studio@paper-orchestra-studio

# OpenAI Codex
codex plugin marketplace add FelixJiashengFu/paper-orchestra-studio
```

其他平台见[下方的安装表](#智能体平台插件)。装好后对智能体说：

> 检查一下 PaperOrchestra 的环境，然后用我的订阅额度，按 NeurIPS 模板把 `~/idea.md` 和 `~/experiments.md` 写成论文。

智能体会依次调用 `po_check_environment`、打开[订阅模式](#订阅即用不填-api-key)、启动流水线并汇报进度。首次使用需要先准备好后端（下一小节的第 ② 步，或让智能体调用 `po_settings_and_setup(action="setup_info")` 带你完成）。

### 方式二：桌面应用

<a id="下载安装"></a>

不想编译源码？直接到 **[Releases 页面](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest)** 下载：

| 系统 | 桌面应用 | Python 后端（必装） |
| --- | --- | --- |
| Windows 10/11 | `PaperOrchestra-Studio_<版本>_x64-setup.exe` | `PaperOrchestra-Backend-<版本>.zip` → 运行 `setup-backend.ps1` |
| macOS 11+（Intel / Apple 芯片） | `PaperOrchestra-Studio_<版本>_universal.dmg` | `PaperOrchestra-Backend-<版本>.zip` → 运行 `setup-backend.sh` |

> 桌面应用的版本号独立于仓库版本：v1.3.0 Release 里的桌面安装包仍是 `0.1.0`（应用本身自 v0.1.0 起没有改动，只是重新构建），后端包、插件包与实时工作台包随 v1.3.0 更新。

只想在智能体里用？同一页面还提供各平台的插件包 `paper-orchestra-studio-<版本>-<平台>.zip`（`claude-code` / `antigravity` / `codex` / `qoder` / `workbuddy` / `muse`）和 Claude Desktop 一键扩展 `paper-orchestra-studio-<版本>.mcpb`，安装步骤见 [plugins/README.md](plugins/README.md)。

三步完成：**① 装 Python 3.11+ 与 TeX → ② 解压后端包运行安装脚本 → ③ 安装桌面应用，在「环境与算力」填入 API Key，或在 `.env` 里写一行 `PO_HOST_AGENT=auto` 改用订阅**。安装包暂未做代码签名，首次打开时的系统提示与完整图文步骤见 **[安装指南 docs/INSTALL.md](docs/INSTALL.md)**。

### 方式三：从源码运行

见[从源码运行（开发者）](#从源码运行开发者)。

---

## 订阅即用：不填 API Key

已经订阅了 Claude、ChatGPT、Google AI、Qoder、WorkBuddy 或 Muse？那就不需要再为 API 付一次钱。打开订阅模式后，后端流水线的每一步模型调用都变成一次**你本机官方命令行**的无界面运行，用的是你自己登录的账号。

| 你的订阅 | `PO_HOST_AGENT` | 后端运行的命令 | 状态 |
| --- | --- | --- | --- |
| Claude Pro / Max / Team | `claude-code` | `claude -p` | 已真实调用验证 |
| ChatGPT Plus / Pro / Business | `codex` | `codex exec` | 参数已对照命令行核对，待实跑 |
| Google AI Pro / Ultra | `antigravity` | `agy -p` | 已用真实订阅跑完一整篇论文（Windows） |
| Qoder | `qoder` | `qodercli -p` | 参数已对照命令行核对，待实跑 |
| WorkBuddy / CodeBuddy | `codebuddy` | `codebuddy -p` | 参数已对照命令行核对，待实跑 |
| Meta Muse | `muse` | `muse exec` | 已在 Muse Code 上实测调用格式 |

**打开方式**（任选其一）：

```text
对智能体说：用我的订阅额度跑 PaperOrchestra
```

```ini
# 或在 paper-orchestra/.env 里加一行（桌面应用与命令行同样生效）
PO_HOST_AGENT=auto        # 优先用当前平台自己的命令行；也可以写 claude-code / codex / ...
```

**它怎么保证安全与合规：**

- 运行的是你自己安装并登录的官方命令行，原样未改。本项目**不读取、不复制、不转发**登录凭据，流水线本身不监听任何端口；
- 每次调用都在用完即删的空目录里进行，命令行的工具与 MCP 服务全部关闭，不使用任何跳过权限确认的参数；
- 环境里的按量计费 Key 会从子进程里剔除，**不会悄悄从订阅变成按 Token 扣费**；
- 仅限**个人、本机、本人账号**。多人共用的服务器、托管工作区、公开仓库的 CI，以及任何替别人处理请求的场景请改用 API Key：各厂商条款都不允许共享或转售个人订阅。

**只传文字**：订阅模式目前只把文字交给命令行，图片不会发给模型。所以图表评审和图注只能依据文字的绘图描述（以及原始数据、方法段落）来判断，正文写作时看不到图本身，「按页面截图检查版式」这一步直接跳过；图文件和图注照常进论文。

**随时换模型、调挡位，看 AI 在做什么**：打开实时论文工作台（Windows 上双击 `integrations/live-workbench/start-panel.cmd`，macOS 上在该目录运行 `node server.mjs --open`），左侧点「订阅模型」；不开工作台时也可以运行 `python paper-orchestra/tools/agent_panel.py`。两处读写同一份设置，都只在本机可访问。

- 选模型和推理强度（Antigravity 的模型列表直接取自 `agy models`），点「应用」后，正在跑的流水线从下一次调用起生效，正在进行的那次按原设置跑完，不用重启；
- 「暂停新调用」让正在进行的调用跑完、新的调用排队等你点「继续」，适合换模型又不想打断当前步骤的时候；
- 实时列出正在进行的调用，按步骤统计调用次数、耗时和 Token，最近每一次调用的模型、挡位和结果也都看得到。调用记录只有步骤、模型、挡位、耗时、Token 数和出错时命令行给出的错误首行，不记提示词和回答。

<p align="center"><img src="docs/screenshots/08-live-workbench-subscription-models.png" width="820" alt="实时论文工作台的订阅模型页：正在进行的调用、调用统计、按步骤统计与模型挡位设置"></p>

短内容（一节正文、摘要、审稿回复）连开关都不用开：让对话里的智能体自己写，`po_*` 工具负责检索、编译与核查即可。两条路线的细节、可调参数、额度提醒与常见问题见 **[docs/SUBSCRIPTION.md](docs/SUBSCRIPTION.md)**。

---

## 工作原理

```mermaid
flowchart TB
    A1["<b>智能体平台</b><br/>Claude Code · Antigravity · Codex<br/>Qoder · WorkBuddy · Muse"]
    A2["<b>桌面应用</b><br/>Tauri + React"]
    A3["<b>命令行</b><br/>paper_writing_cli.py"]
    A4["<b>实时论文工作台</b><br/>浏览器 · 看运行 · 换模型"]

    subgraph P["插件层：一份源码，六个平台"]
        direction LR
        B3["13 个工作流技能<br/>投稿审计子智能体"]
        B1["Python MCP 服务<br/>24 个 po_* 工具 · 2 个交互界面"]
        B2["Studio 桥接服务<br/>71 个工具"]
    end

    subgraph C["Python 后端 paper-orchestra"]
        direction LR
        C1["多智能体流水线<br/>大纲 → 文献 → 绘图 → 正文 → 评审 → 版式"]
        C2["科研工坊 SOP · 绘图工坊<br/>LaTeX Copilot · 数据分析"]
        C3["引文核查 · 投稿体检<br/>用量与费用报告"]
        C1 ~~~ C2 ~~~ C3
    end

    D1["<b>API Key</b><br/>20+ 模型平台 · 19 步按任务路由"]
    D2["<b>订阅额度</b><br/>本机官方命令行无界面运行"]
    E1["<b>学术数据</b><br/>8 个检索源 · Zotero · Overleaf"]
    E2["<b>开源工具</b><br/>TeX · ChkTeX · GROBID · Unpaywall"]

    A1 --> P
    B2 -. 驱动 .-> A2
    A4 -. 读取项目与运行 .-> A2
    A4 -. 模型、挡位、暂停 .-> D2
    B1 --> C
    A2 --> C
    A3 --> C
    C --> D1
    C --> D2
    C --> E1
    C --> E2
```

---

## 核心特性

* **20+ 模型平台与 19 步分任务路由**
  * 内置 OpenAI、Anthropic、Gemini、DeepSeek、通义千问、Kimi、智谱 GLM、腾讯混元、百度文心、硅基流动、OpenRouter、Ollama / LM Studio / vLLM 等平台，并支持 `providers.json` 自定义网关与中转站；
  * 支持工作台按步骤单独指定模型（大纲、文献筛选、绘图规划/风格/图像生成、正文写作、内容润色、模拟审稿等），自动记录 Token 用量与实时费用估算（`usage_report.json`），密钥仅保存于本机 `paper-orchestra/.env` 并在日志中自动打码。
* **8 源限速文献检索与双层引文核查**
  * 集成 Semantic Scholar、arXiv、OpenAlex、Crossref、dblp、Europe PMC、PubMed、CORE，共享限速器防 429；
  * 每次运行自动产出离线 `citation_audit.json / .md`，并可在桌面端一键联网对照 Crossref / arXiv / Semantic Scholar 核验 DOI、作者与年份（`cite-online`）。
* **19 套会议、期刊与数模/中文 LaTeX 模板**
  * **会议模板（8 套）**：`CVPR 2025`、`ICLR 2025`、`NeurIPS 2026`、`ICML 2026`、`AAAI 2027`、`ACL / ARR`、`IEEE Conference`、`ACM sigconf`；
  * **期刊与中文/数模模板（11 套）**：*Nature*、*Nature Methods*、*Nature Biotechnology*、*npj Computational Materials*、*ACS (JCTC / JPC / JCIM)*、*AIP J. Chem. Phys.*、*RSC PCCP*、*Elsevier Comput. Mater. Sci.*，以及 `journal-chinese-gb7714`（中文期刊 GB/T 7714）、`math-modeling-mcm`（美赛 MCM/ICM）、`math-modeling-cumcm`（国赛 CUMCM）；
  * 期刊模板由 `venue.json` 驱动写作风格（如无单独 Related Work、Claim-Driven 结构、去 AI 味与统计报告规范），会议模板提示词保持原版一字不变。
* **AI-Native LaTeX 工作台与投稿体检（SyncTeX）**
  * 内置 CodeMirror + pdf.js 的「编辑并实时预览」窗口，支持代码与 PDF 双向 SyncTeX 定位；
  * 集成 **论文体检 (Nature)**（剥离注释/浮动体的字数统计、AI 写作痕迹与破折号/分号节奏检查、图表引用与图注核对、草稿占位符扫描、统计要素与期刊声明核查）、**arXiv 投稿包**、**双盲检查**、**LaTeX 日志诊断**、**latexdiff 改动对比**与 **Overleaf 一键导出**。
* **科研工坊（6 大 SOP + 数据分析与绘图局部精修）**
  * 内置论文 6 步精读、防编造文献综述、从零到一科研选题、文献复现七步法、数学建模全流程、可逆清洗与自修复数据分析；
  * 支持实时阶段进度、流式日志、任务中止与实时 Token / 费用监控，并提供科研绘图与框选局部精修工作坊。
* **文献库与知识图谱 / 算力与记忆 / 技能库 / 形式化审计**
  * 支持本地文献库与引用关系图谱、项目长期记忆、远程 SSH/GPU 主机管理、GitHub 技能库导入，以及 Lean 4 形式化证明核查（`lean-audit`）。
* **类 Claude Artifacts 文档阅读与多格式导出**
  * 内置 Markdown / KaTeX 公式 / Mermaid 图表 / 目录跳转 / 全屏预览，支持一键导出 Word（`.docx`）、PDF、HTML 及本机 Google Drive / Google Docs（可通过 `PO_DEFAULT_PDF_DIR` / `PO_GOOGLE_DRIVE_DIR` 自定义默认导出目录）。

---

## 界面一览

| | | |
| :---: | :---: | :---: |
| [![论文工作台](docs/screenshots/01-workspace.png)](docs/screenshots/01-workspace.png)<br/>**论文工作台**<br/>模板与 19 步模型路由 | [![科研工坊](docs/screenshots/02-research-studio-artifacts.png)](docs/screenshots/02-research-studio-artifacts.png)<br/>**科研工坊**<br/>6 大 SOP 与阅读导出 | [![绘图审阅台](docs/screenshots/03-figure-review-bench.png)](docs/screenshots/03-figure-review-bench.png)<br/>**绘图审阅台**<br/>框选局部精修 |
| [![文献库与知识图谱](docs/screenshots/04-library-knowledge-graph.png)](docs/screenshots/04-library-knowledge-graph.png)<br/>**文献库与知识图谱**<br/>阅读顺序与对比矩阵 | [![成果与投稿工具箱](docs/screenshots/05-artifacts-audit-usage.png)](docs/screenshots/05-artifacts-audit-usage.png)<br/>**成果与投稿工具箱**<br/>引文核查与论文体检 | [![环境与算力](docs/screenshots/06-settings-providers-gpu.png)](docs/screenshots/06-settings-providers-gpu.png)<br/>**环境与算力**<br/>SSH / GPU 与长期记忆 |

实时论文工作台（浏览器；「订阅模型」页与总览页的「AI 工作情况」卡片为 v1.3.0 新增）：

| | |
| :---: | :---: |
| [![实时总览](docs/screenshots/07-live-workbench-overview.png)](docs/screenshots/07-live-workbench-overview.png)<br/>**实时总览**<br/>当前运行、阶段进度与 AI 工作情况 | [![订阅模型](docs/screenshots/08-live-workbench-subscription-models.png)](docs/screenshots/08-live-workbench-subscription-models.png)<br/>**订阅模型**<br/>随时换模型、调挡位、看每次调用 |

### 实际使用界面与实例说明

下面以一篇开放量子系统研究课题 **《Onset of Subdiffusion in Dephased Quasiperiodic Lattices》** 为完整演示实例，展示从项目配置、论文精读 SOP、科研绘图局部修改、文献知识图谱到投稿审计与远程 GPU 算力调度的端到端实际使用界面，最后两幕是用订阅额度跑这篇论文时，实时论文工作台里看到的样子。

<details>
<summary><b>1. 论文工作台：项目配置与 19 步按任务模型路由</b></summary>

**实例场景**：在工作台新建课题并选中 `Nature · Flagship Article` 模板（自动启用期刊写作规范与当月截止日期 `2026-11`）。用户可以为大纲规划、文献检索、科研绘图、正文写作、内容润色、同行评审等 19 个节点按步骤混合路由 Claude、Gemini、GPT、DeepSeek 或本地 Ollama 模型；左下角实时监测 Python CLI、`pdflatex` 编译链、已配置平台与学术检索源状态，并可开启 **Plotting Agent** 进行至多 3 轮自动绘图自修。

![论文工作台：模板选择与 19 步分任务模型路由](docs/screenshots/01-workspace.png)

</details>

<details>
<summary><b>2. 科研工坊：6 大 SOP 实时流式监控与类 Claude Artifacts 阅读导出</b></summary>

**实例场景**：针对附带的量子退相干论文 PDF 运行 **「论文精读 SOP (6步)」**。右上监控面板实时展示当前阶段状态胶囊（`completeness → overview → formulas`）、流式日志、LLM 调用次数、已计费输入 / 输出 Token（如 14,820 / 3,240 tokens）与估算费用（如 `C$0.12`），支持随时中止运行。下方 **类 Claude Artifacts 阅读器** 自动排版 GFM 检查表、KaTeX 哈密顿量公式与 Mermaid 流程图，并可一键导出 Word（`.docx`）、PDF、富文本或直接同步至 Google Drive / Google Docs。

![科研工坊：实时 Token 监控与类 Claude Artifacts 导出](docs/screenshots/02-research-studio-artifacts.png)

</details>

<details>
<summary><b>3. 科研绘图审阅台：版本档案与鼠标框选局部精修</b></summary>

**实例场景**：在绘图工坊查看 `MSD 与亚扩散标度对比图 (Fig. 1)` 的历史版本（`v1 → v2`）时，发现左上角图例略靠近实验曲线。用户只需直接在画布上用鼠标拖拽圈选该局部区域（界面显示红色虚线框及坐标百分比 `6%, 9% · 28%×24%`），点击快捷提示或输入一句话修订指令，系统即可保持其余子图与数据曲线不变，仅局部重构脚本生成 `v3` 并自动存档同步到论文图表目录。

![科研绘图审阅台：框选局部修改与版本历史对比](docs/screenshots/03-figure-review-bench.png)

</details>

<details>
<summary><b>4. 文献库与知识图谱：多源入库、阅读顺序与对比矩阵</b></summary>

**实例场景**：通过关键词在线检索或 DOI / PDF 导入 5 篇相关文献后，点击「生成知识图谱与对比矩阵」。系统自动区分 **综述立框（蓝色）**、**经典奠基（绿色）**、**近期前沿（深蓝）** 与 **核心概念节点（橙色）** 并绘制引证演化连线，在下方生成推荐阅读路线（Abanin 2019 综述 → Aubry 1980 奠基 → Taylor 2024 前沿）及方法/临界条件对比表，并支持一键导出 GB/T 7714 或 `.bib`。

![文献库与知识图谱：节点角色、阅读顺序与对比矩阵](docs/screenshots/04-library-knowledge-graph.png)

</details>

<details>
<summary><b>5. 成果与投稿工具箱：引文核查、论文体检与 SyncTeX 实时预览</b></summary>

**实例场景**：流水线运行完成后进入「成果与 PDF」视图，左侧完整收纳从 **最终 PDF / LaTeX 源码** 到 **引用核查 / 联网核查 / LLM 用量** 以及 **论文体检 (Nature) / Lean 4 核验 / arXiv 投稿包 / 双盲检查 / LaTeX 诊断 / latexdiff 改动对比** 的全部投稿工具。图中展示了 `citation_audit.json` 的离线核查总览：14 条进入参考文献、19 条含 DOI 并通过核验、0 条缺失键（`[?]`），且自动剔除未引用的 6 条备用文献，可直接点击顶部「编辑并实时预览」进入双向 SyncTeX 编辑器或导出 Overleaf `.zip`。

![成果与 PDF：引文核查总览与投稿工具箱](docs/screenshots/05-artifacts-audit-usage.png)

</details>

<details>
<summary><b>6. 环境与算力：远程 SSH / GPU 集群监控与长期科研记忆</b></summary>

**实例场景**：当论文涉及大规模数值模拟或深度学习训练时，可在「环境与算力 → 算力主机 (SSH/GPU)」登记课题组服务器或云端 GPU 实例（如 `lab-a100-cluster`）。点击「测试连接 & nvidia-smi」即可实时获取系统环境与多卡 A100 算力利用率及显存占用进度条，并可在下方远程实验控制台直接执行训练命令或一键双向传输 `.csv` / 权重文件；配合上方「研究偏好与长期记忆」，后续所有论文写作与 SOP 都会自动继承课题组的统计与绘图规范。

![环境与算力：SSH / GPU 实时显存监控与远程控制台](docs/screenshots/06-settings-providers-gpu.png)

</details>

<details>
<summary><b>7. 实时论文工作台：当前运行、阶段进度与 AI 工作情况</b></summary>

**实例场景**：用 Google AI 订阅（`PO_HOST_AGENT=antigravity`）跑这篇论文。提纲、文献和 4 张图已经完成，流水线正在写正文。总览页顶部是当前运行的模板、写作模型、运行目录与阶段进度条；下面「对这个环节不满意？」一栏可以查看日志、改项目参数、生成重做指令或停止运行；「订阅模型 · AI 工作情况」卡片显示最近 6 小时 67 次调用、0 次失败，以及正在进行的那次调用（正文写作 · `gemini-4-neon-xhigh` · 挡位高，已用 4 分多钟）。

![实时论文工作台总览：当前运行、阶段进度与 AI 工作情况](docs/screenshots/07-live-workbench-overview.png)

</details>

<details>
<summary><b>8. 订阅模型页：随时换模型、调挡位，看每一次调用</b></summary>

**实例场景**：前面的文献与绘图步骤用的是 `.env` 里的默认模型 `gemini-4-neon-high`。进入写作前，在右侧 Antigravity 一栏把模型换成 `gemini-4-neon-xhigh`、挡位调到「高」并点「应用」，流水线从下一次调用起就用上了，不用重启。左侧是正在进行的调用、累计调用与 Token、模型耗时，以及按步骤统计（绘图代码 8 次、文献筛选 28 次……）；页面再往下是最近 60 次调用的明细；启动工作台时加上 `--run-log 运行日志路径`，还会显示这次运行的控制台日志。需要换模型又不想打断当前步骤时，点「暂停新调用」。

![订阅模型页：模型与挡位设置、正在进行的调用和按步骤统计](docs/screenshots/08-live-workbench-subscription-models.png)

</details>

> 第 7、8 幕的截图来自真实的工作台页面，但填的是演示数据：调用记录按 Windows 上一次真实订阅运行的规模生成（提纲、文献与绘图共 67 次调用），路径与时间是虚构的，不是那次运行的原始记录。

---

## 智能体平台插件

同一套功能在各平台上等价提供，全部由 `plugins/shared/` 一份源码生成：

* **零依赖 Python MCP 服务**（v1.3.0）：24 个模型可见工具 + 6 个资源（含 2 个 MCP Apps 交互界面：九标签工作台与工具树）+ 5 个提示词；
* **Studio 桌面桥接服务**（Node）：71 个工具，直接驱动正在运行的桌面应用；
* **13 个工作流技能** 与 1 个投稿审计子智能体（Codex 没有子智能体格式，以技能形式提供）。

| 平台 | 插件包位置 | 安装入口 |
| --- | --- | --- |
| **Claude Code**（及 Claude Desktop Cowork） | `plugins/claude-desktop/cowork-plugin/` | `claude plugin marketplace add FelixJiashengFu/paper-orchestra-studio` |
| **Google Antigravity** | `plugins/antigravity/` | `agy plugin install <路径>` |
| **OpenAI Codex** | `plugins/codex/` | `codex plugin marketplace add FelixJiashengFu/paper-orchestra-studio` |
| **Qoder** | `integrations/qoder-plugin/` | `qoder plugins install <路径>` 或在 Qoder Desktop 里装 zip |
| **WorkBuddy / CodeBuddy** | `plugins/workbuddy/` | 在插件页从仓库目录添加市场，或装 zip |
| **Meta Muse**（Muse Code，v1.3.0 新增） | `plugins/muse/` | `muse plugins install <路径>`，再 `muse plugins approve paper-orchestra-studio`。**定制版：所有大模型步骤都用你已登录的 Muse 自己完成，不调用其他任何 LLM API，也不需要 API Key**，详见 [plugins/muse/README.md](plugins/muse/README.md) |
| Coder (coder.com) 工作区 | `plugins/coder/` | 工作区内运行 `install-in-workspace.sh`（Coder 没有自己的插件格式，工作区里跑的仍是 Claude Code / Codex 的同一份插件包） |

各平台的清单格式、MCP 注册方式与完整工具列表见 **[plugins/README.md](plugins/README.md)**。

### v1.3.0 新增

* **订阅模式**：`PO_HOST_AGENT` 除 `muse` 外新增 `claude-code`、`codex`、`antigravity`、`qoder`、`codebuddy` 与 `auto`；`po_settings_and_setup` 新增 `subscription_status`、`set_host_agent` 两个动作；新技能 `po-subscription-mode` 进入全部平台。见 [docs/SUBSCRIPTION.md](docs/SUBSCRIPTION.md)；
* **实时论文工作台的「订阅模型」页**：在 `integrations/live-workbench` 里随时换模型、调挡位、暂停新调用，并实时查看每次调用的步骤、模型、耗时与 Token；总览页新增「AI 工作情况」卡片。不开工作台时可用独立面板 `paper-orchestra/tools/agent_panel.py`，两处共用一份设置。见 [docs/SUBSCRIPTION.md](docs/SUBSCRIPTION.md#控制面板随时换模型调挡位看-ai-在做什么)；
* **开源工具箱**：`po_revision_toolkit` 新增 `toolbox_status`、`latex_lint`、`doi_to_bibtex`、`open_access`、`grobid_references` 五个动作。见 [docs/OPEN_SOURCE_TOOLS.md](docs/OPEN_SOURCE_TOOLS.md)；
* **Meta Muse 定制版**：第六个平台 `plugins/muse/`，所有大模型步骤都用已登录的 Muse 完成，不调用其他 LLM API；
* **端到端测试**：离线测试新增 `subscription` 场景，不配置任何 Key，经替身命令行跑完整条流水线。

<details>
<summary><b>v1.2.0 新增</b></summary>

* **修回与投稿工具箱 `po_revision_toolkit`**（纯规则、不调用大模型）：审稿意见拆条成响应矩阵、投稿预检（页数/字数/摘要上限、占位符、未定义引用、双盲泄露、必备声明）、按 DOI 查 Crossref 撤稿与更正通告、CONSORT / PRISMA / STROBE / ARRIVE / ML 可复现性报告清单；
* **文献与稿件同步 `po_reference_sync`**：Zotero（本地 Zotero 7 API 或 Web API）检索、入库、合并 BibTeX、导出 RIS；Overleaf git 关联、拉取与推送（推送默认只演练，需 `confirm_push=true` 才真正执行，且只做快进、从不删除文件）；
* **5 个新技能**：`po-reviewer-response`（逐条回复信与 latexdiff 修订稿）、`po-venue-preflight`（选刊、防 desk reject 预检、压页、camera-ready、cover letter）、`po-claim-evidence-audit`（论断与证据台账、数字一致性、可复现性与数据/AI 使用声明）、`po-talk-poster`（论文转幻灯片、讲稿、问答演练、海报）、`po-submission-auditor`（端到端投稿审计）；
* **Claude Code 侧边栏面板 `/po-pane`**（`plugins/claude-code-pane/`，v0.2.1）：在对话旁常驻显示 Studio 连接状态、项目、运行（费用 / Token / 引文核查）、后台任务与文献库；「打开 PDF / 在文件夹中显示」支持 macOS、Windows、Linux 与 WSL。侧边栏面板是 Claude Code 独有的扩展点，其余平台通过同样的工具和 MCP Apps 工作台获得同样的信息；
* **Windows 兼容**：MCP 服务强制 UTF-8 标准输入输出，不再受系统代码页影响。

</details>

### 校验与打包

```bash
python3 plugins/scripts/verify_platforms.py --strict   # 59 项检查（含 Muse）：清单、文件、技能、子智能体、市场文件，并按各宿主的方式真实启动两个 MCP 服务比对握手结果
python3 -m unittest discover -s plugins/tests -v       # 同样的检查加上新工具的单元测试；CI 在 Ubuntu / macOS / Windows 上各跑一遍
python3 plugins/scripts/install.py --platform all      # 生成各平台 zip 到 plugins/dist/ 并打印安装步骤
```

### 已验证与尚未验证

说清楚边界，免得「多平台等价」「订阅即用」听起来比实际证据更响亮：

| 已由自动化检查覆盖 | 尚未在真实环境验证 |
| --- | --- |
| 五个插件包的清单、文件、技能与工具列表逐一比对一致 | 各宿主应用（Antigravity、Codex、Qoder、WorkBuddy 等）实际加载插件包的表现：校验脚本只模拟宿主启动 MCP 服务，不能证明应用界面里一定能装上 |
| 每个包里的两个 MCP 服务都能启动并完成握手 | `po_reference_sync` 连接真实 Zotero 账号与真实 Overleaf 项目：目前只有针对模拟服务的单元测试 |
| `po_revision_toolkit`、`po_reference_sync` 的离线单元测试 | `plugins/coder/paper-orchestra.tf` 在真实 Coder 部署上的 `terraform apply`：按模块文档编写，脚本语法已检查 |
| Ubuntu / macOS / Windows 三系统 CI | |
| Muse 版：模型路由、`muse exec` 调用参数与输出解析的离线测试（用假的 `muse` 脚本）；在一台 Mac 的 Muse Code 1.4.14 / 1.4.25 上实测了无界面调用的参数与 JSON 事件格式 | Muse 版跑完一整篇论文流水线的效果与耗时；Muse for Mac 图形界面里加载本插件的表现（只验证了 Muse Code 命令行这一侧） |
| 订阅模式：五个命令行的调用参数、输出解析、Key 剔除与报错分类的离线测试；不配任何 Key、经替身命令行跑完整条流水线的端到端测试；用真实的 `claude` 2.1.335（Linux）完成过一次后端调用；在 Windows 上用 Google AI 订阅（`agy` 1.5.22）跑完一整篇论文：87 次调用、0 次失败、约 1 小时 40 分，生成 9 页 PDF，引文全部能在参考文献里找到，32 个 DOI 全部核实 | 用 Claude 订阅跑完一整篇论文；Codex、Qoder、CodeBuddy 的已登录实跑（参数只对照过各自的 `--help`） |
| 开源工具箱：四个新动作的离线测试（替身 ChkTeX、本地假 GROBID、打桩的网络响应） | 真实的 ChkTeX、doi.org、Unpaywall 与 GROBID 服务 |
| 订阅模型页与独立面板：暂停和换模型对排队中的调用同样生效、中断的调用会记下结束并归还并发名额等离线测试；Node 与 Python 两侧的命令行表、设置文件与调用统计逐项比对；工作台接口的配对、令牌与来源检查。在 Windows 上一次真实的 `agy` 运行中，调用都记进了调用记录（步骤、模型、耗时与 Token），中途在订阅模型页换了模型，之后的调用用的就是新模型 | 在真实运行中暂停新调用的效果（目前只有离线测试）；页面在 macOS 上的显示 |

装好后的冒烟测试：让智能体调用一次 `po_check_environment`。遇到装不上的情况，欢迎带上平台与版本号提 issue。

---

## 开源工具箱

每个工具都是**可选**的：装了就用，没装就跳过，仓库不捆绑它们的代码，也不会把稿件发给第三方。

| 能力 | 工具 | 调用 |
| --- | --- | --- |
| LaTeX 校对 | ChkTeX、lacheck | `po_revision_toolkit(latex_lint)` |
| DOI → 权威 BibTeX | Crossref / DataCite 内容协商 | `po_revision_toolkit(doi_to_bibtex)` |
| 合法开放获取全文 | Unpaywall | `po_revision_toolkit(open_access)` |
| PDF → 结构化参考文献 | GROBID（本机服务） | `po_revision_toolkit(grobid_references)` |
| 撤稿与更正通告 | Crossref | `po_revision_toolkit(retraction_check)` |
| 文献管理与协作 | Zotero、Overleaf git | `po_reference_sync` |
| 改动对比、格式转换、形式化核查 | latexdiff、pandoc、Lean 4 | `po_submission_audit`、`po_export_document` |

`po_revision_toolkit(action="toolbox_status")` 会列出本机哪些已就绪。还有一份按性价比排序的**建议接入清单**（Tectonic、arxiv-latex-cleaner、bibtex-tidy、Docling、marker、MinerU、LanguageTool、Vale 等，附许可证与顾虑）：**[docs/OPEN_SOURCE_TOOLS.md](docs/OPEN_SOURCE_TOOLS.md)**。

---

## 仓库结构

```text
paper-orchestra-studio/
├── paper-orchestra/            # Python 多智能体论文流水线、模板库、核查/投稿工具与单元测试
├── paper-orchestra-desktop/    # Tauri (Rust + React/TypeScript) 桌面端应用与打包脚本
├── plugins/                    # 各平台原生插件包（claude-desktop/、antigravity/、codex/、workbuddy/、muse/ 与 shared/ 共享 MCP/UI/技能）、
│                               #   Claude Code 侧边栏面板（claude-code-pane/）、Coder 工作区部署脚本（coder/）及同步、校验、打包脚本
├── integrations/               # Qoder 插件（integrations/qoder-plugin/）、实时论文工作台（live-workbench/，含订阅模型页）、工具树与 Canvas 控制台
├── scripts/                    # 后端一键安装脚本（setup-backend.ps1 / .sh）
├── docs/                       # 安装指南（INSTALL.md）、订阅模式（SUBSCRIPTION.md）、开源工具箱（OPEN_SOURCE_TOOLS.md）、
│                               #   各版本发布说明（releases/）与界面截图（screenshots/）
├── LICENSE                     # Apache License 2.0
└── THIRD_PARTY_NOTICES.md      # 上游与第三方开源归属声明（Google / Lattice / Nature-Paper-Skills / TeX 样式）
```

---

## 从源码运行（开发者）

### 1. 准备 Python 后端环境（Python 3.11+）

```bash
cd paper-orchestra
python3 -m venv .venv
.venv/bin/python -m pip install --prefer-binary -r requirements.txt
cp .env.example .env
```

* 建议同时安装 TeX 发行版（macOS 推荐 MacTeX / BasicTeX，Windows 推荐 TeX Live 或 MiKTeX）以本地编译 PDF。
* 命令行用法与环境变量参考：[paper-orchestra/README.md](paper-orchestra/README.md) · [paper-orchestra/docs/PROVIDERS_zh.md](paper-orchestra/docs/PROVIDERS_zh.md)。

### 2. 运行或打包桌面应用（Node 20+ / Rust）

```bash
cd paper-orchestra-desktop
npm install
npm run tauri dev          # 开发模式运行
```

生成安装包：
* **macOS**：`./scripts/build-macos.sh`（可选 `universal` 或 `PO_MAC_DMG=1`）
* **Windows**：`powershell -ExecutionPolicy Bypass -File .\scripts\build-windows.ps1`

完整图文使用与配置说明见：[paper-orchestra-desktop/README.md](paper-orchestra-desktop/README.md) 与 [paper-orchestra/CHANGELOG_zh.md](paper-orchestra/CHANGELOG_zh.md)。

---

## 测试

```bash
# Python 单元测试（全部离线运行，无需真实 API Key）
paper-orchestra/.venv/bin/python -m unittest discover -s paper-orchestra/tests -v

# 整条流水线的离线端到端测试（含不配任何 Key 的 subscription 场景）
cd paper-orchestra && .venv/bin/python tests/e2e/run_e2e.py

# 五平台插件一致性测试（含实时工作台订阅模型页的 Node / Python 一致性测试，需要 Node 22+）
python3 -m unittest discover -s plugins/tests -v

# 前端类型检查与 Rust 单元测试
cd paper-orchestra-desktop
npx tsc --noEmit
cargo test --manifest-path src-tauri/Cargo.toml
```

---

## 文档索引

| 想了解 | 看这里 |
| --- | --- |
| 图文安装步骤、首次打开的系统提示 | [docs/INSTALL.md](docs/INSTALL.md) |
| 不填 API Key，用订阅额度 | [docs/SUBSCRIPTION.md](docs/SUBSCRIPTION.md) |
| 实时论文工作台与其他集成的启动方式 | [integrations/README.md](integrations/README.md) |
| 已接入与建议接入的开源工具 | [docs/OPEN_SOURCE_TOOLS.md](docs/OPEN_SOURCE_TOOLS.md) |
| 各平台插件的清单格式与完整工具列表 | [plugins/README.md](plugins/README.md) |
| 模型平台、`providers.json` 与环境变量 | [paper-orchestra/docs/PROVIDERS_zh.md](paper-orchestra/docs/PROVIDERS_zh.md) |
| 命令行用法 | [paper-orchestra/README.md](paper-orchestra/README.md) |
| 桌面应用的使用与配置 | [paper-orchestra-desktop/README.md](paper-orchestra-desktop/README.md) |
| 与原版相比改了什么 | [paper-orchestra/CHANGELOG_zh.md](paper-orchestra/CHANGELOG_zh.md) |
| 各版本发布说明 | [docs/releases/](docs/releases/) |

---

## 开源许可与致谢

本项目采用 **Apache License 2.0** 发布，详情见 [LICENSE](LICENSE) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
感谢 [`google-research/paper-orchestra`](https://github.com/google-research/paper-orchestra)、[`leo1oel/lattice`](https://github.com/leo1oel/lattice) 以及 [`Boom5426/Nature-Paper-Skills`](https://github.com/Boom5426/Nature-Paper-Skills) 的开源贡献。

Claude、ChatGPT、Codex、Gemini、Antigravity、Qoder、WorkBuddy、CodeBuddy、Muse 等名称是其各自所有者的商标；本项目与这些公司没有隶属或背书关系，只是调用用户自己安装的官方客户端。
