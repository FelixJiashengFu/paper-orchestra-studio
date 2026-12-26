# PaperOrchestra Studio for WorkBuddy / CodeBuddy

为腾讯 WorkBuddy 和 CodeBuddy 提供 42 个工具、23 个工作流技能和 `paper-orchestra-auditor` 审计子智能体。Studio 桌面应用运行时，另有 71 个工具可以操作它。

## 安装

仓库根目录带有 `.codebuddy-plugin/marketplace.json`，整个仓库就是一个插件市场。

- **WorkBuddy 桌面端**：插件 → 添加市场（填 GitHub 地址或本地仓库目录）→ 安装 `paper-orchestra-studio`。也可以从[最新发布](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest)下载 `-workbuddy.zip` 本地安装。
- **CodeBuddy 命令行**：

```bash
codebuddy plugin install paper-orchestra-studio@paper-orchestra-studio      # 先添加市场
codebuddy --plugin-dir /path/to/paper-orchestra-studio/plugins/workbuddy    # 或只在当前会话加载
```

需要 `python3` 3.9+，桌面桥接还需要 `node` 20+。Windows 上没有 `python3` 时，把 `.mcp.json` 里的 `"command": "python3"` 改成 `"python"`。

## 使用

先让助手调用 `po_check_environment`。用 `po_open_workbench` 和 `{"tab":"insights"}` 打开分析台，按 `⌘K` 或 `Ctrl+K` 搜索项目和工具。宿主只显示文字时，可以让助手调用 `po_export_document`，指定 `action=workspace` 和一个新的 `.html` 绝对路径。

任务记录存在 `${CODEBUDDY_PLUGIN_DATA}`，升级插件不会丢失。

## English

This bundle adds 42 tools, 23 workflow skills and the auditor subagent to WorkBuddy and CodeBuddy, plus 71 tools for a running Studio. Add this repository as a marketplace and install `paper-orchestra-studio`, or install the `-workbuddy.zip` package locally. Then ask for `po_check_environment`.

[全部平台](../README.md) · [订阅模式](../../docs/SUBSCRIPTION.md)
