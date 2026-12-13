# PaperOrchestra Studio 1.6 插件指南

## 先试一次

在 DeepSeek Harness 左侧打开 **PaperOrchestra → 工作台 → 分析台**，选择「工作区统计」，点击「运行分析」。在聊天框输入 `/po-status` 可以检查两组 MCP 连接和 23 个工作流技能。

在其他客户端，可以把这段话直接发给助手。

> 请调用 PaperOrchestra 的 po_workspace_overview，汇总工作区的项目、运行状态和文献数量。再选最近一次运行所属的项目，用 po_project_readiness 列出缺少的材料。只检查本机数据，不发起模型调用或在线查询。

客户端若支持 MCP Apps，可通过 `po_open_workbench` 的 `{"tab":"insights"}` 进入分析台。没有内嵌面板的客户端可以直接调用工具，也可以生成下文的离线项目地图。Claude Code 另有 `/po-pane` 原生侧栏扩展。

![使用示例数据的深空工作台](assets/studio-workspace-1.6.png)

## 使用工作台

项目地图的中心数字代表当前图上的项目数。每页最多显示 10 个项目，使用右侧列表切换。项目周围的小圆点对应近期运行，最多显示 7 次。点击项目查看模板、图稿数量、上次更新时间和运行状态，再点击「检查材料」进入分析台。状态栏显示数据库中的项目、运行和文献总数。

- **快速查找**　用 `⌘K` 或 `Ctrl+K` 按项目、工具名和操作关键词查找。方向键切换，回车打开。选择工具只会预填参数。
- **工具树**　按工作组、风险等级和关键词筛选 118 个操作节点。打开工具说明可以收藏、复制提示词或前往对应控制台。原稿修改和删除仍需确认。
- **配色与布局**　画板按钮提供 30 套主题，可以跟随宿主。检查面板可停靠在右侧或底部。窄窗口自动上下排列。宿主允许本地存储时会记住主题、收藏和面板偏好。
- **导出分析**　点击「导出结果」并选择保存 JSON。如果客户端禁止下载，可以选择文本后手动复制。

![使用示例数据的浅色主题和统计](assets/studio-rice-1.6.png)

## 13 个本机分析工具

| 任务 | 调用 | 如何理解结果 |
| --- | --- | --- |
| 工作区统计 | `po_workspace_overview` | 总数来自数据库。返回最近 60 个项目、100 条运行、30 个有运行的日期及最多 32 个发表年份。 |
| 全局查找 | `po_workspace_search` | `query` 支持空格分词，全部关键词都需匹配。可按项目、运行或文献限定范围。 |
| 材料核查 | `po_project_readiness` | 输入 `project_id`，检查想法、研究记录、模板、模型名称、图注、关联文献。仅检查是否具备。 |
| 对比运行 | `po_run_compare` | `run_ids` 指定 2–8 次不同运行。未结束或时间不一致时不计算耗时。 |
| 文献质量 | `po_library_audit` | 基于题名或 DOI 给出重复候选。不会合并，DOI 格式通过也不能证明该文献存在。 |
| 主题共现 | `po_library_network` | 同篇文章的题名或标签中共同出现的词会连接。中文标题分词为近似值。真实引文追踪使用 `po_citation_trail`。 |
| 阅读优先级 | `po_reading_queue` | 每个匹配词加 4 分，未读加 2 分，记录有 PDF 路径加 1 分。路径是否可读需要另查。 |
| 稿件结构 | `po_manuscript_outline` | 用 `text` 提供 Markdown 或 LaTeX。统计标题层级、行号、近似长度和遗留标记。 |
| 引用键核对 | `po_citation_crosscheck` | `text` 与 `bibtex` 配对。支持单行 LaTeX 引用与 Markdown 方括号引用，BibTeX 条目头各占一行。 |
| 改稿差异 | `po_revision_diff` | `before` 和 `after` 分别传旧版和新版。输出变更位置、增删行和限长摘录。 |
| 数值核对 | `po_numeric_changes` | 比较数值和常见单位的出现次数。可能包含年份、图号，无法判断同样的数字是否调换了语义。 |
| 数据表体检 | `po_table_profile` | `table` 包含标题行及数据。可指定 `delimiter`。仅统计列数一致的行，重复记录保留，异常行单独报告。 |
| 审稿回复 | `po_review_matrix` | `comments` 与 `responses` 使用每行一个 `编号 \| 内容`。提示漏答、未匹配编号和定位线索，仍需人工核对正文。 |

文献工具可用 `folder` 限定文献夹，每次最多扫描最近更新的 2,000 条，结果中的 `truncated` 标明是否截断。分析工具本身只读取本机数据或处理传入文本。通过云端对话传递的输入和工具回复仍受所用客户端与模型服务的数据策略约束。

![分析台和示例主题图](assets/studio-analysis-1.6.png)

## 离线项目地图

向助手明确提供一个不存在的 HTML 绝对路径，父目录需已存在。调用 `po_export_document`，使用以下参数。

```json
{
  "action": "workspace",
  "out_path": "/absolute/path/to/workspace.html",
  "include_titles": false
}
```

单个 HTML 文件包含项目地图、运行筛选和统计，生成后可在浏览器离线查看。项目和运行 ID 替换为报告编号。默认省略项目标题，不写入路径、日志、模型配置、论文正文或文献全文。文件保留模板、数量、阶段和时间，分享前请检查这些元数据。已有文件不会被覆盖。

## 插件安装与验证

[查看各平台打包和启用步骤](../plugins/README.md)。DeepSeek Harness 需要通过桌面版管理插件。在 Antigravity 里，服务 ID 改为 `po` 和 `app`，以便容纳较长的工具名。已有手工白名单需对应调整。其他宿主的服务 ID 保持原样。

```bash
python3 plugins/scripts/sync_platforms.py --check
python3 plugins/scripts/verify_platforms.py --strict
python3 -m unittest discover -s plugins/tests -v
node --test plugins/dsh/test/core.test.mjs
```

## English quick start

Use **PaperOrchestra → 分析台** in DeepSeek Harness. For MCP Apps, request `po_open_workbench` with `{"tab":"insights"}`. In a text-only client, ask for `po_workspace_overview` or export a standalone project map with the example above. Choose an unused absolute path and review metadata before sharing. Screenshots use synthetic records.

The seven bundles contain 42 model tools, a separate UI snapshot, 8 resources, 8 prompts and 23 shared skills. Muse also has its host-specific skill. The optional Studio bridge offers 71 tools. The standalone Claude Desktop MCPB bundles the Python service and UI separately. The [DSH guide](../plugins/dsh/README.md) includes a regression test against the actual Desktop runtime.
