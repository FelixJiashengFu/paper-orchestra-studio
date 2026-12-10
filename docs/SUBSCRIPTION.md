# 订阅即用：不填 API Key，用你已有的 AI 订阅跑完整套流程

[English summary](#english-summary) · 返回 [README](../README.md)

PaperOrchestra 写论文需要大模型。以前的唯一办法是在 `.env` 里填各家的 API Key，按 Token 付费。现在多了一条路：**直接用你已经订阅的智能体**（Claude Pro / Max、ChatGPT Plus / Pro、Google AI Pro / Ultra、Qoder、WorkBuddy / CodeBuddy、Meta Muse），一个 Key 都不用填。

有两种用法，可以混着用。

| | 路线 A：智能体自己写 | 路线 B：后端调用本机命令行 |
| --- | --- | --- |
| 怎么回事 | 你正在对话的智能体负责写作，`po_*` 工具负责检索、编译、核查、导出 | 后端流水线的每一步模型调用，都变成一次本机官方命令行的无界面运行 |
| 适合 | 一节正文、摘要、审稿回复、图注，或想逐段把关的论文 | 一键跑完整篇论文、科研工坊 SOP、数据分析、绘图 |
| 需要配置 | 不需要 | 说一句「用我的订阅额度跑」，或在 `.env` 里加一行 |
| 用的额度 | 当前对话本身 | 同一个订阅账号，由命令行计入 |

## 路线 A：什么都不用配

装好任意一个平台的插件后，直接让智能体干活即可。它会用这些**不调用大模型**的工具：

| 环节 | 工具 |
| --- | --- |
| 找文献、筛文献 | `po_literature_library`（8 个学术检索源）、`po_reference_sync`（Zotero） |
| 参考文献元数据 | `po_revision_toolkit`：`doi_to_bibtex`、`open_access`、`retraction_check`、`grobid_references` |
| 模板与 LaTeX | `po_list_templates`、`po_latex_workbench`（打开、保存、编译、SyncTeX） |
| 核查 | `po_submission_audit`、`po_revision_toolkit`：`preflight`、`latex_lint`、`reporting_checklist` |
| 导出 | `po_export_document` |

## 路线 B：三步打开订阅模式

**第一步：装好并登录你订阅对应的命令行**（已经在用的可以跳过）。

| 你的订阅 | `PO_HOST_AGENT` | 后端运行的命令 | 安装与登录 |
| --- | --- | --- | --- |
| Claude Pro / Max / Team | `claude-code` | `claude -p` | `npm install -g @anthropic-ai/claude-code`，运行 `claude` 后 `/login` |
| ChatGPT Plus / Pro / Business | `codex` | `codex exec` | `npm install -g @openai/codex`，运行 `codex login`，选 Sign in with ChatGPT |
| Google AI Pro / Ultra | `antigravity` | `agy -p` | 按 [官方文档](https://antigravity.google/docs/install) 安装 Antigravity CLI，运行 `agy` 完成 Google 登录 |
| Qoder | `qoder` | `qodercli -p` | `npm install -g @qoder-ai/qodercli`，运行 `qodercli login` |
| WorkBuddy / CodeBuddy | `codebuddy` | `codebuddy -p` | `npm install -g @tencent-ai/codebuddy-code`，运行 `codebuddy` 后 `/login` |
| Meta Muse | `muse` | `muse exec` | 见 [plugins/muse/README.md](../plugins/muse/README.md)（Muse 插件默认就是这个模式） |

**第二步：打开开关。** 任选其一：

- 在智能体里说：**「用我的订阅额度跑 PaperOrchestra」**。技能 `po-subscription-mode` 会调用 `po_settings_and_setup(action="subscription_status")` 看本机装了哪些命令行，再用 `set_host_agent` 写入设置。
- 或者手动在 `paper-orchestra/.env` 里加一行：

  ```ini
  PO_HOST_AGENT=auto
  ```

  `auto` 的含义：优先用**当前平台自己的命令行**（在 Codex 里就是 `codex`，在 Claude Code 里就是 `claude`，依此类推），没装就用本机第一个已安装的；一个都没装则保持关闭，照常使用 `.env` 里的 API Key。想固定某一个就写它的名字，例如 `PO_HOST_AGENT=claude-code`。

**第三步：确认。** 让智能体调用 `po_check_environment`，返回里 `hostAgent.enabled` 为 `true`、`cliFound` 为 `true` 即可。`po_check_providers` 对这些命令行只运行 `--version`，不发提示词，检查本身不消耗额度。

桌面应用和命令行（`paper_writing_cli.py`）读的是同一个 `.env`，所以打开后它们也走订阅。

### 打开之后有什么不同

- 所有模型栏留 `auto` 即可。`.env` 里其他厂商的 Key 会被忽略，写着 `gpt-…`、`claude-…` 的模型名也改由命令行完成（严格模式）。想让显式写出的其他厂商模型继续走各自的 Key，设 `PO_HOST_AGENT_STRICT=0`。
- 指定模型：`claude-code:sonnet`、`codex:gpt-6.2-sol` 这样写，或在 `.env` 里设 `CLAUDE_CODE_DEFAULT_MODEL`、`CODEX_DEFAULT_MODEL` 等。不设就用命令行自己当前的模型。
- **只传文字**：图片不会发给模型（会在提示词里注明省略了几张）。所以图表评审和图注只能依据文字的绘图描述（以及原始数据、方法段落）来判断，正文写作时看不到图本身，「按页面截图检查版式」这一步直接跳过；图文件和图注照常进论文。
- 其他厂商的联网搜索与图像生成关闭：文献走学术检索源（它们不是大模型接口），示意图用 Matplotlib / SVG 代码绘制。
- 用量报告里会按命令行返回的真实 Token 数记账；订阅没有按 Token 的价目，所以不估算金额。

### 控制面板：随时换模型、调挡位、看 AI 在做什么

![实时论文工作台的订阅模型页（演示数据）](screenshots/08-live-workbench-subscription-models.png)

两个入口，读写的是同一份设置，用哪个都行：

- **实时论文工作台里的「订阅模型」页**（推荐）：`integrations/live-workbench` 的 `start-panel.cmd`（Windows）、`start-panel.command`（macOS）或 `node server.mjs --open`，左侧点「订阅模型」。总览页也会出现一张「AI 工作情况」小卡。用 `node server.mjs --run-log 路径\run.log`（或环境变量 `PO_RUN_LOG`）启动，还会在这一页显示那次运行的控制台日志。
- **独立面板**（不想开工作台时）：

```bash
cd paper-orchestra
python tools/agent_panel.py                    # 浏览器打开 http://127.0.0.1:8765
python tools/agent_panel.py --log out/run.log  # 顺便显示某次运行的控制台日志
```

两者功能相同：

- **模型与推理强度（挡位）**：每个已安装的命令行一栏。Antigravity 的模型列表直接取自 `agy models`；其他命令行可以手动输入模型名（一个词：字母、数字和 `. _ : / @ + -`）。点「应用」后，正在运行的流水线从**下一次**调用起就改用新设置，正在进行的调用按原设置跑完，不用重启。第一次用上某个设置时，运行窗口会打印一行 `[agent panel] …` 说明来源。
- **暂停新调用**：正在进行的调用跑完，新调用（包括排在并发上限后面的）等你点「继续」。适合想换模型又不想打断当前步骤的时候。暂停期间运行窗口会打印一行提示，写明设置文件位置；面板关了忘记继续，删掉那个文件也能接着跑。
- **工作情况**：正在进行的调用（步骤、模型、已用时间）、最近调用、按步骤统计的次数、耗时与 Token，出错时显示错误首行。
- 设置写在 `~/.paper-orchestra/agent_control.json`，调用记录写在同目录的 `agent_activity.jsonl`（`PO_AGENT_STATE_DIR` 可改目录）。只记模型、挡位、步骤、耗时、Token 数和出错时命令行给出的错误首行，**不记提示词和回答**。面板设置优先于 `.env` 里的 `<P>_DEFAULT_MODEL` 与 `PO_<P>_REASONING_EFFORT`；面板里点「恢复默认」就回到 `.env` 的设置。
- 两个入口都只监听 127.0.0.1。独立面板的读写接口都要带页面里的随机令牌；工作台沿用它的配对密钥、Cookie 与来源检查。别的网页或电脑都改不了设置，也不能让它反复运行 `agy models`。它们不改动各命令行自己的全局设置，平时直接用 `agy`、`claude` 不受影响。
- 运行日志若是 Windows PowerShell 5.1 的 `>` 或 `Tee-Object` 写出的 UTF-16 文件，面板会自动识别编码。
- 步骤名是尽力标注的：被交给其他线程的调用会显示为「未标注」，但模型与挡位设置对所有调用都生效。

### 可调参数

`<P>` 是名字的大写形式：`CLAUDE_CODE`、`CODEX`、`ANTIGRAVITY`、`QODER`、`CODEBUDDY`、`MUSE`。每个 `PO_<P>_X` 都可以用 `PO_AGENT_X` 一次设给所有命令行。

| 变量 | 作用 | 默认 |
| --- | --- | --- |
| `<P>_CLI` | 命令行可执行文件的路径 | 从 PATH 和常见安装目录查找 |
| `<P>_DEFAULT_MODEL` | 所有步骤使用的模型 | 命令行自己的设置 |
| `PO_<P>_REASONING_EFFORT` | 推理强度 | 命令行自己的设置 |
| `PO_<P>_CONCURRENCY` | 同时进行的调用数 | 2 |
| `PO_<P>_TIMEOUT` | 单次调用超时（秒） | 1800 |
| `PO_<P>_MAX_STEPS` | 单次调用允许的模型轮数 | 2（Muse 为 8） |
| `PO_<P>_LEAN=0` | 保留命令行自带的工具、MCP 服务和系统提示词 | 关闭它们 |
| `PO_<P>_EXTRA_ARGS` | 追加给命令行的参数 | 无 |
| `PO_<P>_ALLOW_API_KEY=1` | 不从子进程环境里剔除该厂商的 API Key | 剔除 |
| `PO_AGENT_STATE_DIR` | 控制面板的设置与调用记录所在目录 | `~/.paper-orchestra` |

## 它到底做了什么

每次模型调用是这样一条命令（以 Claude Code 为例，其余命令行同理）：

```bash
claude -p --output-format json --no-session-persistence --max-turns 2 \
       --tools "" --strict-mcp-config --disable-slash-commands \
       --system-prompt "<纯文本模型的约束 + 这一步的系统提示词>"      # 提示词从标准输入传入
```

- **运行的是你自己安装、自己登录的官方命令行**，原样未改，作为子进程启动。本项目不读取、不复制、不转发它的登录凭据，不自己连接厂商服务器；流水线本身也不监听任何端口（可选的控制面板只监听本机 127.0.0.1）。
- 工作目录是用完即删的空临时目录；内置工具与 MCP 服务全部关闭（否则本插件自己的 MCP 服务会在每次调用里再启动一遍）；不使用任何跳过权限确认的参数。命令行在这里只当「文本模型」用。
- 环境里的按量计费 Key（`ANTHROPIC_API_KEY`、`OPENAI_API_KEY`、`CODEX_API_KEY`、`GEMINI_API_KEY`、`CODEBUDDY_API_KEY`、`META_API_KEY`）会从子进程环境里剔除，**避免一次运行悄悄从订阅变成按 Token 扣费**。
- 子进程里会把 `PO_HOST_AGENT` 设为 `off`，一次调用不可能再引发新的调用。

实现见 [`paper-orchestra/utils/agent_cli_utils.py`](../paper-orchestra/utils/agent_cli_utils.py)。

## 使用边界（请务必读一下）

这个模式的前提是：**一个人，在自己的电脑上，用自己的账号。**

可以：

- 在自己的电脑上，用自己订阅登录的官方命令行跑自己的论文。

不要：

- 把它部署到多人共用的服务器、托管工作区（包括给别人用的 Coder 工作区）或公开仓库的 CI 里；
- 用它替别人处理请求，或把自己的订阅做成接口、中转、共享账号给别人用；
- 导出、复制命令行的登录凭据到别处使用。

这些场景请用 API Key。各厂商的条款对此写得很明确，例如 Anthropic 不允许第三方把 Claude 订阅登录接入自己的应用或代用户转发请求，OpenAI 不允许共享账号凭据、并要求公开或不受信任的环境使用 API Key。**各家的套餐与规则随时会变，如果某家当前的条款与本文不一致，以条款为准。**

另外两点要心里有数：

- 一次完整的论文流水线有几十到上百次模型调用，全部计入你的订阅限额，可能触发 5 小时或每周上限。开始前先看一眼额度（`claude` 里的 `/usage`、`codex` 里的 `/status`、`qodercli` 里的 `/usage`、`muse usage`）。额度用完后流水线会停下并提示，等恢复后用 `po_projects(resume_run)` 续跑，已完成的阶段不会重做。
- 厂商保留把这类自动化用量改为单独计费的权利（据公开报道，Anthropic 在 2026 年 5 月宣布过、6 月又暂停了一次这样的调整）。短内容优先用路线 A。

## 已验证与尚未验证

| 命令行 | 状态 |
| --- | --- |
| Claude Code（`claude` 2.1.335，Linux） | 用上面的参数真实调用成功，JSON 字段（`result`、`is_error`、`usage`）与解析一致；一句话提示词的输入开销约 1.7k Token |
| Codex（`codex` 0.173.0） | 参数逐项对照 `codex exec --help`；事件格式按官方文档；**尚未用已登录账号实跑** |
| Qoder CLI（`qodercli` 1.1.104） | 参数逐项对照 `qodercli --help`，并确认它会读取管道传入的标准输入；**尚未实跑** |
| CodeBuddy Code（`codebuddy` 2.188.1） | 参数逐项对照 `codebuddy --help`；**尚未实跑**。WorkBuddy 的命令行与它是同一个程序 |
| Antigravity CLI（`agy`） | 2026-12-03 在 Windows 上用已登录的 `agy` 1.5.22 经 `call_agent_cli` 实跑通过，返回结果与用量都能解析。`agy` 不从管道读提示词，超过约 2 万字符的提示词会写进空目录里的 `prompt.md` 让它自己读，这条路径也用 3.7 万字符的提示词实跑通过（无需确认，不写任何文件）。每次调用自带约 3.2 万输入 token 的固定开销（大部分走缓存），且会在 `agy conversations` 里留下记录。有第三方资料称个人套餐不允许把 `agy` 包进第三方智能体，请先核对 Google 当前条款；在 Antigravity 里更稳妥的是路线 A |
| Muse Code（1.4.14 / 1.4.25，macOS） | 见 [plugins/muse/README.md](../plugins/muse/README.md) |
| 整条流水线 | 离线端到端测试 `tests/e2e/run_e2e.py --scenarios subscription`：不配置任何 Key，用一个替身 `claude` 命令行跑完大纲、文献、绘图、正文、评审、润色到最终 PDF 的全部阶段。v1.3.0 还记录了 Windows 上使用已登录的 Antigravity 完成的 9 页示例稿（87 次调用）。[发布实测](releases/v1.3.0.md) |

实跑时发现参数或输出格式对不上，欢迎带上命令行版本号提 issue；临时可用 `PO_<P>_EXTRA_ARGS` 和 `PO_<P>_JSON=0`（改读纯文本输出）绕过。

## 常见问题

**额度用完了 / 被限速**：报错里会写「订阅额度已用完或被限速」。等限额恢复后续跑即可。

**提示未登录**：在终端运行一次对应的命令行并登录。本项目不会、也不应该替你处理登录。

**找不到命令行**：设置 `<P>_CLI` 为可执行文件的完整路径，例如 `CLAUDE_CODE_CLI=/Users/me/.local/bin/claude`。

**长章节超时**：调低 `PO_<P>_REASONING_EFFORT`，或调高 `PO_<P>_TIMEOUT`。

**想关掉**：`PO_HOST_AGENT=off`，或让智能体调用 `set_host_agent`，`host_agent="off"`。

---

## English summary

PaperOrchestra can run without any provider API key, on the AI subscription you already have.

- **Route A (nothing to set up):** the agent you are talking to writes the text, and the deterministic `po_*` tools do search, LaTeX, checks and export.
- **Agent panel:** the 订阅模型 page of the live workbench (`integrations/live-workbench`), or the standalone `python tools/agent_panel.py`, both local only (127.0.0.1) and sharing one settings file. Switch the model and reasoning effort of each CLI, pause new calls (queued ones included), and watch every call (step, model, time, tokens). A change applies to the next call of a run that is already going.
- **Route B (full pipeline):** set `PO_HOST_AGENT=auto` in `paper-orchestra/.env`, or ask the agent to "use my subscription". Every backend model call then becomes one headless run of the official CLI on your machine: `claude -p` (Claude Pro/Max), `codex exec` (ChatGPT Plus/Pro), `agy -p` (Google AI Pro/Ultra), `qodercli -p` (Qoder), `codebuddy -p` (CodeBuddy / WorkBuddy) or `muse exec` (Meta Muse).

The CLI runs unmodified, in an empty temporary folder, with its tools and MCP servers off and no permission bypass. PaperOrchestra never reads or forwards its credentials, the pipeline itself opens no port (the optional panels listen on 127.0.0.1 only), and it removes pay-as-you-go keys from the child's environment so a run cannot silently switch to per-token billing. Calls are text only: figure critique and captions work from the written figure description (plus the source data or methods text), the writing step does not see the figures, and the page-image format review is skipped. Figure files and captions still go into the paper.

**Personal use only:** one person, their own machine, their own account. Do not run this on a shared server, a hosted workspace for others, or CI of a public repository, and never share or resell a plan; use API keys there. Vendor terms change and take precedence over this page.

Verified so far: a real `claude -p` call (Claude Code 2.1.335) and an offline end-to-end run of the whole pipeline through a stand-in CLI. Codex, Qoder and CodeBuddy flags were checked against each CLI's `--help` but not run signed in; the Antigravity adapter ran signed in through `call_agent_cli` on agy 1.5.22 (Windows), including a 37k-character prompt read from a file.
