# PaperOrchestra Studio 桌面应用

[PaperOrchestra](../paper-orchestra/README.md) 的 macOS 与 Windows 工作台。可以先在本机写材料，准备好了再选模型生成论文。

[下载](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest) · [安装指南](../docs/INSTALL.md) · [写作与恢复指南](../docs/WRITING_1.7.md) · [English guide](../docs/WRITING_1.7.en.md)

![工作台：左侧写研究思路，右侧预览实验记录里的表格](../docs/screenshots/desktop-workspace.webp)

**目录**：[六个页面](#六个页面) · [安装与首次设置](#安装与首次设置) · [配置模型](#配置模型) · [文献检索来源](#文献检索来源) · [运行、停止与续跑](#运行停止与续跑) · [成果与核查](#成果与核查) · [自己打包安装程序](#自己打包安装程序) · [常见问题](#常见问题)

## 六个页面

| 页面 | 用来做什么 |
|---|---|
| 工作台 | 写研究思路和实验记录，添加图表，选模板，找回旧版本，检查并生成 |
| 科研工坊 | 论文精读、文献综述、选题、数据分析、文献复现、数学建模，另有绘图审阅台和技能库 |
| 文献与图谱 | 检索 8 个学术源，导入 DOI、PDF、BibTeX、RIS 和 CSL-JSON，生成知识图谱、阅读顺序和对比表 |
| 运行与日志 | 每次运行的阶段、花费和日志，停止和续跑 |
| 成果与 PDF | 读稿、边改 LaTeX 边看 PDF、引用核查、用量、投稿工具、导出 |
| 环境与算力 | 后端路径、模型、文献源、连接测试、研究偏好与记忆、SSH / GPU 主机 |

按 `⌘K`（macOS）或 `Ctrl+K`（Windows）搜索项目、页面和操作。按 `⌘B` 或 `Ctrl+B` 收起侧栏。

应用在后台运行 Python 流水线：**大纲** → **文献检索与绘图**（同时进行）→ **正文** → **润色**（编译、模拟评审、修改、版式检查）→ `final_paper.pdf`。

---

## 安装与首次设置

只在本机写作、预览和保留版本，装好应用就能用。要生成论文，还需要：

1. **Python 后端**，需要 Python 3.11 或更新版本；
2. **一个模型来源**：API Key、本机模型服务，或[已有的订阅](../docs/SUBSCRIPTION.md)；
3. **LaTeX**（强烈建议）。没有它就没有 PDF，润色也会跳过，只能得到 `.tex` 草稿。

### 安装后端

从[发布页](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest)下载 `PaperOrchestra-Backend-<版本>.zip`，解压后在该文件夹运行：

```bash
bash setup-backend.sh                                              # macOS
```

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-backend.ps1       # Windows
```

脚本把后端装到用户目录下的 `paper-orchestra`，建好 `.venv` 并安装依赖。升级时再运行一次新版的脚本即可，密钥和 `.venv` 会保留。

<details>
<summary>手动安装，或放在别的位置</summary>

应用会在这些位置找后端（找的是里面直接有 `paper_writing_cli.py` 的那一层）：用户目录、「文档」、「桌面」下的 `paper-orchestra`，以及 Windows 的 `D:\projects\paper-orchestra`。放在别处就在「环境与算力 → 本地环境」里手动选择。

```bash
cd ~/paper-orchestra
python3 -m venv .venv        # python3 --version 需为 3.11 或更新
.venv/bin/python -m pip install --prefer-binary -r requirements.txt
```

Windows 上是 `python -m venv .venv` 和 `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`，不需要 `activate`。用 conda 也可以，在设置里选中那个环境的 Python。

`.venv` 请放在电脑自带的硬盘上：exFAT 格式的移动硬盘不支持符号链接，建环境会出错，外接盘上首次加载也会很慢。

</details>

### 安装 LaTeX

- **macOS**：安装 [MacTeX](https://tug.org/mactex/)（或 `brew install --cask mactex-no-gui`）。不想输管理员密码可以装 TinyTeX，缺的宏包自己补：`~/Library/TinyTeX/bin/*/tlmgr install lineno eso-pic silence cleveref enumitem caption courier times psnfss`。
- **Windows**：安装 [MiKTeX](https://miktex.org/download)，并在 MiKTeX Console → Settings 里把 “Install missing packages on-the-fly” 设为 **Always**，否则编译时会卡住；或安装 [TeX Live](https://tug.org/texlive/)。

装完重启应用，侧栏「LaTeX 编译」显示「可用」即可。

### 安装应用

安装包没有代码签名，macOS 版也未经公证。请从发布页下载并核对 `SHA256SUMS.txt`。

#### macOS

打开 DMG，把 PaperOrchestra Studio 拖进「应用程序」。第一次打开被拦时：

- 右键点击应用 → 打开 → 再点「打开」；
- 没有「打开」按钮时，先双击一次，再到「系统设置 → 隐私与安全性」点「仍要打开」；
- 提示「已损坏，无法打开」时，在终端执行：

```bash
xattr -dr com.apple.quarantine "/Applications/PaperOrchestra Studio.app"
```

#### Windows

双击 `PaperOrchestra-Studio_<版本>_x64-setup.exe`，不需要管理员权限。出现「Windows 已保护你的电脑」时，点「更多信息 → 仍要运行」。默认装在 `%LOCALAPPDATA%\PaperOrchestra Studio`。

### 首次设置

1. 打开「环境与算力 → 本地环境」，确认仓库目录显示「已找到 paper_writing_cli.py」，Python 显示版本号。
2. 在「模型服务」选择本机订阅，或填写 API 平台、本地服务，然后保存。
3. 回到「工作台」新建项目，写好两份材料，点「检查并生成」，核对后再点「开始生成」。

---

## 配置模型

所有模型设置都在 **环境与算力 → 模型服务**，保存后写入仓库根目录的 `.env`（密钥）和 `providers.json`（自定义平台），只保存在本机。

模型可以这样写：

- `auto`：按已配置的密钥给每一步自动挑模型（默认，推荐）；
- 模型名，例如 `claude-sonnet-5-5`、`gpt-6.2-sol`；
- `平台:模型名`，例如 `qwen:qwen-max`。

### 本机订阅

安装并登录官方命令行（Claude Code、Codex、Antigravity、Qoder、CodeBuddy 或 Muse）后，在「模型服务 → 本机订阅」里选中它，就不需要 API Key。调用计入你自己账号的额度。严格模式下所有写作步骤都交给它，下面的分步设置不生效。[说明与限制](../docs/SUBSCRIPTION.md)

### 官方四家

| 平台 | 密钥（.env 变量） | 可选：接口地址 | 模型示例 |
|---|---|---|---|
| Anthropic · Claude | `ANTHROPIC_API_KEY` | `ANTHROPIC_BASE_URL` | `claude-sonnet-5-5`、`claude-opus-5-5` |
| OpenAI | `OPENAI_API_KEY` | `OPENAI_BASE_URL`（填了就能当 OpenAI 兼容中转用） | `gpt-6.2-sol`、`gpt-6.1-terra` |
| Google · Gemini | `GEMINI_API_KEY`，或 `VERTEX_AI_PROJECT` + `VERTEX_AI_LOCATION` | `GEMINI_BASE_URL` | `gemini-4-argon`、`gemini-3.8-flash` |
| DeepSeek | `DEEPSEEK_API_KEY` | `DEEPSEEK_BASE_URL` | `deepseek-v4-pro`、`deepseek-flash`（只有 `deepseek-flash` 能看图，其余会省略图片） |

- Gemini 只认 `GEMINI_API_KEY`，**不认** `GOOGLE_API_KEY`。
- 有 Gemini Key 时，会用 Gemini 联网搜索找候选论文，用 Gemini 图像模型画示意图。没有时改用学术数据库检索和 Matplotlib 画图。

### 预设平台（填 Key 即用）

这些平台都是 OpenAI 兼容接口，在「预设平台」卡片里填入密钥即可。模型名会随平台更新而变化，**以平台控制台为准**。

| 平台 | 密钥（.env 变量） | 模型写法示例 | `auto` 回退时默认用 |
|---|---|---|---|
| 通义千问 · DashScope | `DASHSCOPE_API_KEY`（或 `QWEN_API_KEY`） | `qwen:qwen-max` | `qwen-max` |
| Kimi · 月之暗面 | `MOONSHOT_API_KEY`（或 `KIMI_API_KEY`） | `moonshot:kimi-k3.1-pro` | `kimi-k3.1-pro` |
| 智谱 GLM | `ZHIPU_API_KEY`（或 `ZHIPUAI_API_KEY`、`GLM_API_KEY`） | `zhipu:glm-4-plus` | `glm-4-plus` |
| 腾讯混元 HY · TokenHub | `HUNYUAN_API_KEY`（或 `TOKENHUB_API_KEY`） | `hunyuan:hy4` | `hy4` |
| 百度文心 ERNIE · 千帆 | `QIANFAN_API_KEY`（或 `ERNIE_API_KEY`） | `qianfan:ernie-5.1` | `ernie-5.1` |
| 蚂蚁数科 Ling · DTMaaS | `ANTDIGITAL_API_KEY`（或 `DTMAAS_API_KEY`） | `antdigital:ling-3.1-flash` | 不参与（需自己指定） |
| 美团 LongCat | `LONGCAT_API_KEY` | `longcat:LongCat-2.5` | 不参与（需自己指定） |
| 硅基流动 · SiliconFlow | `SILICONFLOW_API_KEY` | `siliconflow:deepseek-ai/DeepSeek-V3` | `deepseek-ai/DeepSeek-V3` |
| OpenRouter | `OPENROUTER_API_KEY` | `openrouter:anthropic/claude-sonnet-5.5` | `anthropic/claude-sonnet-5.5` |
| xAI · Grok | `XAI_API_KEY`（或 `GROK_API_KEY`） | `xai:<模型名>` | 需自己填 |
| Groq | `GROQ_API_KEY` | `groq:llama-3.3-70b-versatile` | `llama-3.3-70b-versatile` |
| Mistral AI | `MISTRAL_API_KEY` | `mistral:mistral-large-latest` | `mistral-large-latest` |
| Together AI | `TOGETHER_API_KEY` | `together:<组织/模型名>` | 需自己填 |
| Ollama（本机） | 不需要；地址 `OLLAMA_BASE_URL`，默认 `http://localhost:11434/v1` | `ollama:qwen2.5:14b` | 需自己填 |
| LM Studio（本机） | 不需要；地址 `LMSTUDIO_BASE_URL`，默认 `http://localhost:1234/v1` | `lmstudio:<已加载的模型>` | 需自己填 |
| vLLM（自建） | 可选 `VLLM_API_KEY`；地址 `VLLM_BASE_URL`，默认 `http://localhost:8000/v1` | `vllm:<served-model-name>` | 需自己填 |

- 每个平台都可以用 `<平台名>_BASE_URL` 改接口地址、用 `<平台名>_DEFAULT_MODEL` 改默认模型（卡片的「高级选项」里就是这两项），例如 `QWEN_DEFAULT_MODEL=qwen-plus`。
- 「需自己填」的平台，如果想让 `auto` 用它，请在卡片里填写「默认模型」。

### 自定义平台（providers.json）

学校/实验室的中转站、自建网关、或者上表没有的平台，可以在 **模型服务 → providers.json** 里声明（会写到 `paper-orchestra/providers.json`）。直接复制下面这段，改成你的地址和模型名：

```json
{
  "providers": [
    {
      "name": "myrelay",
      "type": "openai",
      "base_url": "https://relay.example.com/v1",
      "api_key_env": "MY_RELAY_TOKEN",
      "models": ["my-model"],
      "default_model": "my-model"
    }
  ]
}
```

然后在 **其他环境变量** 里添加 `MY_RELAY_TOKEN = 你的密钥`，保存。之后模型框里写 `myrelay:my-model` 就会走这个中转站。

- `type`：`openai`（默认，所有 OpenAI 兼容接口）、`anthropic`、`gemini`。
- `models` 里列出的模型名，不带前缀时也会优先发到这里（上例中直接写 `my-model` 也会走中转站）。
  不想这样就删掉 `models` 这一行，只用 `myrelay:模型名` 调用。
- 不写 `api_key_env` 时，程序会自动读取 `<名字大写>_API_KEY`（上例为 `MYRELAY_API_KEY`）。
- 不建议把密钥直接写进 `api_key` 字段：单独安装的后端目录没有忽略 `providers.json`，上传或分享时容易带出去。
- 编辑框旁边有「校验」按钮；格式不对时侧边栏会显示「providers.json 有误」，此时运行会直接失败。

完整字段说明、更多示例见 [`paper-orchestra/docs/PROVIDERS_zh.md`](../paper-orchestra/docs/PROVIDERS_zh.md)，可直接复制的示例文件是 [`paper-orchestra/providers.example.json`](../paper-orchestra/providers.example.json)。

### 「平台:模型名」写法

- **只按第一个冒号拆分**：`ollama:qwen2.5:14b` 表示平台 `ollama`、模型 `qwen2.5:14b`。
- 平台名可以用别名：`kimi` = `moonshot`，`glm` = `zhipu`，`dashscope` / `bailian` = `qwen`，`hy` / `tencent` = `hunyuan`，`ernie` / `baidu` = `qianfan`，`sf` = `siliconflow`，`grok` = `xai`，`claude` = `anthropic`。
- 不带前缀时按名称识别：含 `claude` → Anthropic，含 `deepseek` → DeepSeek，`gpt-*` / `o1` / `o3` / `o4` → OpenAI，`gemini-*` → Gemini；
  `qwen-*`、`glm-*`、`kimi-*` 等也会发到对应平台（需要已填该平台的 Key）。
- 认不出的名字：选了「路由 → 默认平台」时发到那里；否则依次尝试已配置的自定义平台、Gemini、OpenRouter / 硅基流动 / OpenAI。
- 注意：`qwen:7b` 这种「平台名:数字b」会被当成 Ollama 本地模型标签，想用千问云端请写完整模型名，如 `qwen:qwen-max`。

### auto 智能分工

模型填 `auto` 时，流水线会给每个子任务挑模型：

1. 填了官方四家的 Key 时，按任务特点分工。例如大纲和评审优先 `deepseek-v4-pro`，正文、润色和看图的步骤优先 `claude-sonnet-5-5`；
2. 一个官方 Key 都没有时，使用第一个已配置平台的默认模型（自定义平台优先）。

想自己指定，在 **模型服务 → 路由** 里设置（也可以直接写 `.env`）：

| 设置项 | .env 变量 | 作用 |
|---|---|---|
| 统一 auto 模型 | `PO_AUTO_MODEL=qwen:qwen-max` | 所有 `auto` 任务都用这个模型 |
| 按任务指定 | `PO_TASK_MODEL_<任务>=平台:模型名` | 只改某一个任务，优先于统一 auto 模型 |
| 默认平台 | `PO_DEFAULT_PROVIDER=myrelay` | 认不出平台的模型名发到这里 |

可指定的任务（`<任务>` 处写英文名，大写）：

| 任务 | 说明 | 任务 | 说明 |
|---|---|---|---|
| `OUTLINE` | 大纲规划 | `SECTION_WRITING` | 正文写作 |
| `LITERATURE_QUERY` | 文献检索词 | `PEER_REVIEW` | 同行评审 |
| `LITERATURE_WRITE` | 文献综述 | `CONTENT_REFINEMENT` | 内容润色 |
| `PLOT_PLAN` | 绘图规划 | `FORMAT_REVIEW` | 版式质检 |
| `PLOT_CODE` | 绘图代码 | `FORMAT_FIX` | 版式修复 |
| `PLOT_CRITIC` | 图表视觉评审 | `CITATION_PARSE` | 引用解析 |
| `RELEVANCE_SCREEN` | 文献相关性筛选（跟随检索词） | `PLOT_RETRIEVAL` | 参考图检索（跟随绘图代码） |
| `PLOT_STYLE` | 图表风格优化（跟随绘图代码） | `DIAGRAM_CODE` | 示意图代码兜底（跟随绘图代码） |
| `PLOT_CAPTION` | 图注撰写（跟随视觉评审） | `IMAGE` | 示意图生成（图像模型） |
| `LITERATURE_SEARCH` | 文献联网检索：Gemini 模型、`deepseek-flash` 或 `off` | | |

例：`PO_TASK_MODEL_SECTION_WRITING=claude-sonnet-5-5`、`PO_TASK_MODEL_PEER_REVIEW=deepseek:deepseek-v4-pro`。
也可以在工作台的「模板与生成设置 → 分步模型」里改，两处是同一份设置，对所有项目生效。每项旁边标出实际生效的来源：按任务、跟随、统一或自动。旧项目如果还存着整体模型设置，那里会提示，并可以一键清除。

---

## 文献检索来源

在 **环境与算力 → 文献检索** 里可以开关来源、调整顺序、填写 Key。限速由程序自动遵守，不需要你操心。

| 来源 | Key / 环境变量 | 限速 | 适合学科 |
|---|---|---|---|
| Semantic Scholar | `SEMANTIC_SCHOLAR_API_KEY`（可选，**强烈建议申请**）；`S2_MIN_INTERVAL_SEC` | 每秒最多 1 次（默认间隔 1.1 秒） | 综合，带引用关系 |
| OpenAlex | `OPENALEX_EMAIL`（建议填）、`OPENALEX_API_KEY`（可选） | 约 8 次/秒 | 全学科 |
| Crossref | `CROSSREF_MAILTO`（建议填）、`CROSSREF_PLUS_TOKEN`（可选） | 约 5 次/秒 | 全学科，DOI 元数据 |
| arXiv | 不需要 | 每 3 秒 1 次（arXiv 官方要求） | 物理、数学、计算机预印本 |
| dblp | 不需要 | 每秒 1 次 | 计算机科学 |
| Europe PMC | 不需要 | 约 8 次/秒 | 生命科学、化学 |
| PubMed | `NCBI_API_KEY`（可选）、`NCBI_EMAIL`（可选） | 无 Key 约 3 次/秒，有 Key 接近 10 次/秒 | 生物医学 |
| CORE | `CORE_API_KEY`（**必填**，不填自动跳过） | 每秒 1 次 | 开放获取全文 |

**关于 Semantic Scholar 的 1 次/秒限制**：Semantic Scholar 的 API Key 规定所有接口合计每秒最多 1 次请求。程序里有一个全局限速器，
默认每 1.1 秒最多发一次，**多线程、甚至同时跑两篇论文也共享这个限额**，所以不会因为并发被封。

- 不要把「最小请求间隔」改到 1 秒以下，否则容易收到 HTTP 429（请求过多）。
- 没有 Key 时用的是公共额度，经常被限流；Key 免费，在 <https://www.semanticscholar.org/product/api> 申请。
- 某个来源连续 3 次返回 429 会暂停 60 秒；连续 3 次连不上会暂停 5 分钟，不会拖慢整个运行。

**这些来源怎么用**：流水线先找候选论文（有 Gemini Key 时联网搜索，否则查 Semantic Scholar，结果太少时补查 arXiv），再逐篇到 Semantic Scholar 核实标题、作者和摘要。其他来源在 Semantic Scholar 被关闭、连不上或结果太少时补充。只关心某个学科时，可以关掉用不到的来源加快速度（`.env` 里对应 `PO_SCHOLAR_SOURCES`）。

### 连接测试

在「环境与算力 → 诊断」里：

- **测试连接**：向每个已配置的模型平台发一次极小的请求（最多约 8 个输出 token，费用可以忽略），显示状态、延迟和出错原因。
- **测试文献源**：在每个已启用的文献来源检索一次，显示是否可用和命中数量（命中 0 条但状态正常，说明来源可用、只是没搜到）。
- 测试使用**上次保存**的配置；有未保存的修改时会提示先保存。结果只显示在页面上，不写入任何文件。
- 错误信息会尽量翻译成中文（如「网络错误（域名解析失败）」「HTTP 401」），密钥会被打码。

命令行等价写法（在 `paper-orchestra` 目录下）：`python tools/check_providers.py --ping --scholar`。

---

## 导入填写单

工作台工具栏的「导入填写单」支持 PDF、Markdown、纯文本和 Word 表单。确认前可以核对标题、模板、绘图选项和两份材料。已有文字的两栏默认不覆盖。旧表单中的文献截止月份会跳过，需要时请在项目中设置。

- **标记行**（推荐，任何格式都行）：每一栏前面单独一行标记，到下一个标记为止：`<!-- PO:title -->`、`<!-- PO:template -->`、`<!-- PO:cutoff -->`、`<!-- PO:plotting -->`、`<!-- PO:idea -->`、`<!-- PO:log -->`、`<!-- PO:end -->`。打印成 PDF 时 HTML 注释会消失，PDF 里请写成看得见的 `[[PO:idea]]`。
- **编号 PDF 填写单**：带圆形编号、栏位标题、灰色说明和深色内容的那种版式，按标题认栏位、按颜色分开说明和内容。

---

## 运行、停止与续跑

![运行阶段、花费和可筛选的日志](../docs/screenshots/desktop-runs.webp)

一次完整运行要调用几十次模型，通常需要几十分钟。

- **停止**：先询问，确认后结束这次运行的所有进程，包括它启动的 TeX 和订阅命令行。已写入的文件会保留。
- **退出应用**：有论文在生成时会先询问。确认后，从 Studio 启动的运行会停止，下次可以续跑。从 Dock 图标退出时可能不会询问。
- **续跑**：在「运行与日志」点「从断点继续」。它沿用原来的材料快照，保留仍然有效的结果。改过材料的话，请回到工作台重新生成。
- **日志**：先显示最近 2,000 行，可以向前加载，也可以按阶段、关键词或「只看警告和错误」筛选。日志里的 API Key 会打码。

生成的绘图和数据分析代码会在你的电脑上运行。它有时间限制，环境变量里也不带 API Key，但不是沙箱，仍能读取本机文件。

---

## 成果与核查

![逐条核对参考文献的来源和 DOI](../docs/screenshots/desktop-citations.webp)

### 阅读 PDF

在「最终 PDF」中输入页码并按回车，按 Esc 取消输入。选中 PDF 页面后可以用左右方向键翻页。放大到需要横向滚动时，左右键用来平移。切到其他产物再回来，或打开「专注阅读」，都会保留页码。窄窗口用「查看」菜单切换产物。

### 边改边看

点「编辑并实时预览」，左边改 LaTeX，右边看重新编译的 PDF。两边可以互相定位，第一次修改前会备份原稿，随时可以恢复。也可以让模型修改选中的几行，看过差异再接受。

如果在切换文件时继续打字，编辑器会留在原文件。等保存完成后再次选取目标文件即可。如果检测到磁盘上的文件已被别处修改，先复制还没保存的文字，再关闭并重新打开编辑页进行核对。

### 修改图表

在「生成图表」中选择正文正在使用的版本，拖动框选需要改动的区域。未框选时会修改整张图。查看历史版时先点「恢复此版本」或「返回正文图」，再提交修改。若其他窗口已经切换正文图，点「刷新图表」后重新核对。

### 引用核查

在「成果与 PDF → 引用核查」。最终 PDF 生成后自动进行，完全离线。

- **摘要**：正文引用了多少个键、参考文献有多少条、多少条有 DOI、多少条已核验。
- **缺失条目**（红色）：正文 `\cite` 了、但 `.bib` 里没有的键，PDF 里会显示成「[?]」，需要修正。
- **未被引用**（黄色）：`.bib` 里有、正文没引用的条目，不会出现在参考文献列表里，一般无需处理。
- **每条文献的状态**：
  - **已核验**：有 DOI，或有带链接的文献检索记录；
  - **仅元数据**：有检索记录，但没有 DOI 和链接；
  - **未核验**：找不到对应的检索记录，**建议人工确认这篇文献是否真实存在**。
- 可以按状态筛选，点 DOI / 链接直接打开原文页面；「打开 citation_audit.md」查看中文报告。

> 「已核验」只说明这条文献在学术数据库里有记录，不代表正文引用它的方式一定准确。投稿前请自己通读参考文献。

### 用量统计

在「成果与 PDF → 用量」。

显示这次运行的 LLM 调用次数、失败次数、输入 / 输出 token，以及按模型拆分的表格和占比。
运行中每 10 秒自动刷新；被「停止生成」中断的运行也会保留中断前的统计。
数据来自运行目录里的 `usage_report.json`。使用 v1.9.0 后端续跑时，总计包含同一目录里已经记录的用量。「成果与 PDF → 用量」会分列续跑前和本次新增的调用次数、失败次数和 token 数。若早期记录缺失或损坏，界面会标明缺口。v1.8.0 后端仍会在续跑时清零，已被覆盖的用量无法补回。

**估算费用（加元）**：用量页多一格「估算费用」和一列「费用 (CAD)」（鼠标停在格子上可看原币金额、价格来源、联网搜索次数和缓存命中），表格下方写明用的是哪天的价目表和汇率。「运行与日志」页的运行详情里有「本次已花约 C$…」，运行中每 10 秒更新；左侧运行列表每一行显示该次的费用，顶部显示所有运行的累计。

- 按各平台官方标价和加拿大央行当天汇率估算，不额外调用模型；价目表和汇率一天最多联网更新一次，离线时用上次的缓存；
- 免费额度、折扣、赠金和税费不计，实际以各平台账单为准；没有公开标价的模型（例如本机的 Ollama）不计入，并在表格下方列出；
- 很早的运行没有费用记录，显示「—」。某些中转站不返回 token 数，会显示为 0。

### 导出 Overleaf 包

把最终的 LaTeX 源码（主 `.tex`、`.bib`、样式文件、图表）打包成 `.zip`，默认保存到「下载」文件夹。
在 Overleaf 选择 **New Project → Upload Project**，上传这个 zip 就能在线编辑和编译。

- 只放一份主文档（通常是 `final_refined_paper.tex`），不会混入中间草稿、编译日志、审稿截图。
- 没装 LaTeX 的电脑也能用：运行结束后导出草稿，到 Overleaf 上编译出 PDF。

### 投稿工具

在「成果与 PDF → 投稿工具」，有 LaTeX 源码后可用。编译都在临时文件夹里进行，不改动运行目录。

- **论文体检**：按 Nature 等期刊的常见要求检查结构、措辞、图注和统计写法。
- **Lean 4 核验**：检查 Lean 项目里没有完成的证明和额外的公理。
- **arXiv 投稿包**：按论文编译时真正读到的文件打包，带上 `.bbl`（arXiv 不跑 BibTeX），可选删掉 `%` 注释、把 `\input` 并进主文档；
  再在空文件夹里单独编译一遍，检查缺失文件、参考文献、能否编译、TODO 注释和 50 MB 上限，没有红色问题才导出 `.zip`。
- **双盲检查**：按会议模板判断是否需要匿名，查 `\author`、`\thanks`、致谢、个人仓库链接、「我们之前的工作」、PDF 元数据，
  以及字体是否嵌入、有没有 Type 3。
- **LaTeX 诊断**：整理编译日志里的错误（附中文说明）、缺的宏包（可联网查是哪个 TeX Live 包）、未定义的引用和交叉引用、超出页边的行。
- **改动对比**：用 latexdiff 比较任意两个版本（初稿、各轮润色、别的运行），生成标出增删的 PDF。
- **联网核查**（在「引用核查」下面）：把每条被引文献拿到 Crossref、arXiv、Semantic Scholar 核对，找出查不到、标题对不上、DOI 或作者不一致的条目；
  只发送文献标题和 DOI，结果存为运行目录里的 `citation_online_check.json`。

命令行等价写法（在 `paper-orchestra` 目录下）：`python tools/submission_tools.py {arxiv,blind,diagnose,versions,diff,cite-online} ...`。

---

## 科研工坊与文献库

![数据分析工作流的参数和报告](../docs/screenshots/desktop-research.webp)

- **六种工作流**：填写问题、附上材料后运行，得到报告和图。「预览并导入工作台」可以把结果变成论文材料。
- **绘图审阅台**：在图上框出一块，写一句要求，只改那一块。每一版的图和代码都会保留，可以切回旧版。
- **技能库**：内置常用规范，也可以写自己的，或从 GitHub 导入 `SKILL.md`。
- **文献库**：批量导入前可以预览重复的 DOI。知识图谱、阅读顺序和对比表根据当前筛选的文献生成。[批量导入说明](../docs/REFERENCE_EXCHANGE.md)
- **研究偏好与记忆**（在「环境与算力」）：保存常用的语言、引用格式和研究方向。每次生成前都可以选择不带入。

---

## 自己打包安装程序

只想使用应用的话，拿到别人打包好的安装包即可，这一节可以跳过。

### Windows

**需要先安装：**

1. **Node.js 22.13 或更新版本**（<https://nodejs.org/>，选 LTS）；
2. **Rust**（<https://rustup.rs/>，默认选项即可，使用 MSVC 工具链）；
3. **Visual Studio C++ 生成工具**（<https://visualstudio.microsoft.com/visual-cpp-build-tools/>，勾选「使用 C++ 的桌面开发」）；
4. **WebView2**：Windows 10/11 一般自带。

**打包：** 在 PowerShell 里进入 `paper-orchestra-desktop` 文件夹，运行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-windows.ps1
```

脚本会检查上面的工具，然后依次执行 `npm install`、`npm run build`、`cargo test`、`npx tauri build`。常用参数：

- `-SkipTests`：跳过 Rust 测试，打包更快；
- `-SkipInstall`：跳过 `npm install`；
- `-Bundles nsis`：只生成 setup.exe（不生成 MSI）。

**产物位置**（脚本最后会打印准确路径）：

| 文件 | 位置 |
|---|---|
| 安装程序（推荐） | `src-tauri\target\release\bundle\nsis\PaperOrchestra Studio_<版本>_x64-setup.exe` |
| MSI 安装包 | `src-tauri\target\release\bundle\msi\PaperOrchestra Studio_<版本>_x64_en-US.msi` |
| 免安装 exe | `src-tauri\target\release\` 下的 `.exe`（需要电脑上有 WebView2） |

### macOS

**需要先安装：** Xcode 命令行工具（`xcode-select --install`）、Rust（<https://rustup.rs/>）、Node.js 22.13+。

**打包：** 在终端进入 `paper-orchestra-desktop` 文件夹：

```bash
./scripts/build-macos.sh              # 适配当前 Mac 的芯片（Apple 芯片或 Intel）
./scripts/build-macos.sh universal    # 通用版，两种芯片都能运行
```

默认只打包 `.app`：做 `.dmg` 的那一步要用脚本操控 Finder，没有授权或没人登录屏幕时会失败或卡住。
需要 dmg 时用 `PO_MAC_DMG=1 ./scripts/build-macos.sh`。

**产物位置：**

- 应用：`src-tauri/target/release/bundle/macos/PaperOrchestra Studio.app`
- 安装镜像（`PO_MAC_DMG=1` 时）：`src-tauri/target/release/bundle/dmg/PaperOrchestra Studio_<版本>_<架构>.dmg`
- 通用版在 `src-tauri/target/universal-apple-darwin/release/bundle/` 下。

安装：

```bash
ditto "src-tauri/target/release/bundle/macos/PaperOrchestra Studio.app" "/Applications/PaperOrchestra Studio.app"
```

在自己这台 Mac 上编译的应用可以直接打开。

### 开发模式

```bash
npm ci
npm run tauri dev                              # 带热更新的开发窗口
npm test                                       # 界面逻辑测试
cargo test --manifest-path src-tauri/Cargo.toml   # Rust 测试
```

---

## 常见问题

**Q：设置页显示「未找到 paper_writing_cli.py」。**
仓库目录要选到**里面直接有** `paper_writing_cli.py` 的那一层，通常叫 `paper-orchestra`。

**Q：提示外接盘没有连接。**
后端放在外接盘上时，盘断开后就不能生成论文，也打不开成果。重新接上，再回到应用。生成途中请不要拔盘。

**Q：Python 显示「不可用」，或日志里出现 `ModuleNotFoundError`。**
Python 解释器要选**装了依赖的那个**，通常是 `<仓库>\.venv\Scripts\python.exe`（Windows）或 `<仓库>/.venv/bin/python`（macOS）。
用这个解释器重新执行一次 `python -m pip install -r requirements.txt`。

**Q：一启动就失败，日志里有 `No LLM API credentials` 或 `has no API key`。**
模型框里用到的平台还没有 Key。到「环境与算力 → 模型服务」填好并**保存**，然后用「测试连接」确认。
如果用的是没有内置默认模型的平台（xAI、Together、本地模型等），还要在它的卡片里填「默认模型」，或者把模型框改成 `平台:模型名`。

**Q：测试连接显示 HTTP 401 / 403 / 404。**
401、403 通常是 Key 填错、余额不足或没开通该模型；404 多半是模型名写错，请到平台控制台复制准确的模型名。

**Q：测试连接显示「网络错误（域名解析失败 / 超时 / 代理）」。**
电脑连不上这个平台。国外平台在国内通常需要代理：在「其他环境变量」里添加 `HTTPS_PROXY = http://127.0.0.1:<代理端口>`，保存后再测。
也可以换用国内平台（通义千问、Kimi、智谱、DeepSeek 等）。

**Q：文献检索特别慢，或日志里很多 `HTTP 429`。**
去申请一个免费的 Semantic Scholar API Key 填上，限流会少很多。arXiv 规定每 3 秒只能查一次，这一步本来就需要一些时间。
在「文献检索」里关掉用不到的来源也能加快速度。

**Q：运行结束了，但没有 PDF（日志里有 `PDF Generation Failed`）。**
- 看侧边栏「运行环境」里的「LaTeX 编译」：「缺失」说明没装 LaTeX，「缺 bibtex」说明安装不完整；装好后**重启应用**。
- Windows 上用 MiKTeX 时，确认已开启「自动安装缺失宏包」。
- 如果输出路径里有中文或空格，可以把「论文输出根目录」换到纯英文路径（如 `D:\po_runs`）再试。
- 实在不行：在「成果与 PDF」里「导出 Overleaf 包」，到 Overleaf 上编译。

**Q：macOS 上提示「已损坏，无法打开」或「无法验证开发者」。**
这是未签名应用的正常拦截，按[macOS 安装说明](#macos)处理即可。

**Q：Windows 提示「Windows 已保护你的电脑」。**
点「更多信息」→「仍要运行」。

**Q：引用核查里有「未核验」的文献。**
说明这条文献在检索记录里找不到，可能是模型自己写出来的。请到 Google Scholar 搜一下标题，确认真实存在再保留。

**Q：用量统计里 token 全是 0。**
你用的中转站没有返回 token 数，调用次数仍然准确。具体费用以平台账单为准。

**Q：侧边栏显示「providers.json 有误」。**
自定义平台的 JSON 写错了，这时所有运行都会失败。到「模型服务 → providers.json」点「校验」，按提示修改；
不需要自定义平台的话，清空内容保存即可。

**Q：我的密钥安全吗？**
密钥只写在本机 `paper-orchestra/.env` 里，只会发给对应的平台。运行日志和测试结果里的密钥会打码。
不要把 `.env` 发给别人或上传到 GitHub。

**Q：项目和运行记录存在哪里？想重置怎么办？**
项目、设置和运行记录存在本地 SQLite 数据库里（路径显示在「环境与算力 → 本地环境」底部）：
Windows 为 `%APPDATA%\com.paperorchestra.studio\paper_orchestra_studio.db`，
macOS 为 `~/Library/Application Support/com.paperorchestra.studio/paper_orchestra_studio.db`。
关闭应用后删除这个文件即可重置（生成的论文在「论文输出根目录」里，不会被删除）。

**Q：生成的文件都在哪？**
每次运行一个文件夹：`<论文输出根目录>/<项目名>_<时间>_<编号>/`，里面主要有：

| 文件 | 内容 |
|---|---|
| `final_paper.pdf` | 最终论文 |
| `content_refinement_workdir/final_refined_paper.tex` | 最终 LaTeX 源码 |
| `latex_writeup/` | 初稿与模板 |
| `literature_agent_output/references.bib` | 参考文献 |
| `literature_agent_output/references_meta.json` | 每条文献的 DOI、链接、来源 |
| `citation_audit.json` / `citation_audit.md` | 引用核查结果 |
| `usage_report.json` | LLM 用量 |

---

## 相关文档

- [安装指南](../docs/INSTALL.md) · [写作与恢复指南](../docs/WRITING_1.7.md) · [订阅模式](../docs/SUBSCRIPTION.md)
- [模型与文献源参考](../paper-orchestra/docs/PROVIDERS_zh.md) · [后端说明（英文）](../paper-orchestra/README.md)
- [发布说明](../docs/releases/) · [智能体插件](../plugins/README.md)

## 第三方声明

投稿工具和部分会议模板改编自 [Lattice](https://github.com/leo1oel/lattice)（Copyright 2026 Leonardo and the Lattice contributors，Apache License 2.0），改动见 `paper-orchestra/THIRD_PARTY_NOTICES.md`。界面图标来自 [Google Material Design Icons](https://github.com/google/material-design-icons)，许可证在应用的「开源界面资源」里。
