# PaperOrchestra Studio（DeepSeek Harness 插件）

将完整的 **PaperOrchestra Studio v1.7.0** 科研工具链与交互工作台原生接入 DeepSeek Harness（DSH）：

在 DSH 侧栏打开 **PaperOrchestra → 分析台**。使用 `⌘K` 或 `Ctrl+K` 搜索。无法显示内嵌界面时，可让助手调用 `po_export_document`，指定 `action=workspace` 和新的 HTML 绝对路径 `out_path`，生成离线项目地图。

- **左侧边栏交互式工作台与工具树**：在 DSH 左侧导航栏直接打开 **PaperOrchestra** 面板，切换 **工作台（Workbench）** 与 **工具树（Tool Tree）**，查看课题、运行阶段与工具指南。
- **主 Python MCP 服务（`paper_orchestra`，42 个模型可见工具 + 资源）**：论文生成流水线、8 源学术检索、双向引文追踪（`po_citation_trail`）、本地原文证据检索（`po_evidence_search`）、中英文措辞与规范检查（`po_prose_lint`）、LaTeX 编译与双盲/投稿预检（`po_submission_audit` / `po_revision_toolkit`）等。
- **可选桌面端桥接服务（`paper_orchestra_bridge`，71 个工具）**：直接读写运行中的 `PaperOrchestra Studio` 桌面端课题、运行日志、Live Edit 与图表精修。
- **23 个内置工作流技能**：`po-paper-pipeline`、`po-research-studio`、`po-citation-trail`、`po-evidence-search`、`po-submission-auditor`、`po-submission-latex` 等直接注册进入 DSH 技能目录。
- **按需加载与 `/po-status`**：默认开启 `toolLoading: "on-demand"`（支持 DSH 0.3+），避免近百个工具一次性占用上下文；随时运行 `/po-status` 查看解释器路径、技能、侧边栏面板与服务连接状态。

## 常见配置项

在 DSH **插件 → PaperOrchestra Studio → 配置**（或 `cordis.patch.yml`）中可按需覆盖：

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `toolLoading` | `on-demand` | `on-demand` 通过 `load_tools` 按需加载；`eager` 一次性暴露全部工具 |
| `enableSidebarPanel` | `true` | 是否启用左侧边栏交互式工作台与工具树面板路由 |
| `enableDesktopBridge` | `true` | 是否同时挂载桌面端 71 个桥接工具 |
| `enableSkills` | `true` | 是否注册内置 23 个 `po-*` 科研技能 |
| `python` | `auto` | 自动探测 `.venv` / `PATH` / macOS Framework / Windows 安装路径 |
| `node` | `auto` | 自动探测 Node.js 22+（不回退到 Electron 可执行文件） |
| `toolCallTimeoutMinutes` | `15` | 单个 MCP 工具调用超时（分钟） |
| `repoDir` / `outputRoot` | `""` | 分别覆盖 `PAPER_ORCHESTRA_REPO` 与 `PAPER_ORCHESTRA_OUTPUT_ROOT` |

## 提示

- 装好并重启 DSH 后，左侧导航栏会出现 **PaperOrchestra** 图标，点击即可打开交互式工作台与工具树。
- 在对话中可运行 `/po-status`，或让助手调用 `po_check_environment` 做一次只读连通自检。
