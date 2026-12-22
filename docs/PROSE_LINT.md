# 论文措辞复核

[返回开源工具箱](OPEN_SOURCE_TOOLS.md) · [技能说明](../plugins/shared/skills/po-prose-lint/SKILL.md) · [规则实现](../plugins/shared/mcp_server/po_prose_lint.py)

`po_prose_lint` 在本机逐行查找值得复核的英文和中文措辞。默认只用 Python 标准库，不调用模型，不联网，不修改稿件。MCP 会把匹配短语、文件路径与行列号返回给当前智能体宿主。

可以这样请智能体复核稿件。

> 用 po-prose-lint 检查 /papers/draft/main.tex。按行号列出首创性、显著性、因果推断和占位符问题。每处指出需要核对的证据，保留有充分依据的措辞，不改文件。

传给 `po_prose_lint` 的参数可以是

```json
{"source_path": "/papers/draft/main.tex", "engine": "both", "limit": 50}
```

| 规则 | 可能匹配 | 作者需核对 |
| --- | --- | --- |
| LongLeadIn | it is worth noting that、值得注意的是 | 是否能直接写出观察结果，保留必要限定 |
| GenericOpening | as is well known、众所周知 | 是否可以用问题和已有方法的局限开头 |
| Placeholder | TODO、待补充 | 缺失的是实验数据、出处，还是仍未处理的编辑标记 |
| Overclaim | clearly proves、完全证明 | 证据是否支持结论的确定程度与范围 |
| Novelty | for the first time、首次报道 | 相关领域的检索范围和更早的工作 |
| StatisticalClaim | statistically significant、显著提高 | 比较对象、效应量、不确定性及适用的检验 |
| VagueQuantity | a large number of、大量样本 | 能否给出具体数量或分母 |
| Causality | directly causes、直接导致 | 研究设计及可能的混杂因素 |
| Repetition（仅 Vale） | the the | 是否误重复了相邻英文单词 |

例如，“结果显著提高”会触发 StatisticalClaim，标记从第 3 个字符开始。若同段已给出比较对象和充分依据，就可以保留原表述。工具只识别措辞，不验证统计计算、首创性或因果关系。没有命中仍需人工审读。

## 选择引擎

- `builtin` 为默认选项。可离线使用前六类规则。
- `vale` 使用本机已安装的 [Vale CLI](https://github.com/vale-cli/vale)（MIT），运行同一套自有规则并额外检查重复英文单词。找不到 Vale 或报告无法核对时会报错。
- `both` 同时运行两个引擎，按规则、坐标、匹配内容合并。Vale 失败时保留内置结果，`status` 为 `partial`，详见 `warnings` 和实际运行的 `ran`。两个引擎使用相同规则，同时命中并不增加证据强度。

Vale 在临时目录中读取遮蔽了常见代码和公式的文本副本。插件只生成 [existence](https://docs.vale.sh/checks/existence) 和 [repetition](https://docs.vale.sh/checks/repetition) 规则，通过 [`--config` 与 `--no-global`](https://docs.vale.sh/topics/.vale.ini#search) 指定独立配置并禁用全局配置。无需 `vale sync`，不加载用户项目的样式或脚本。请从官方渠道安装可信程序，确保可执行文件位于稿件目录之外。

## 输出和限制

- `issues` 按出现顺序显示 `line`、`column`、`match`、`rule`、`review` 和 `engines`。行列从 1 起，列按 Unicode 字符计，单项最多展示 100 个字符。默认最多 50 项，可将 `limit` 设置为 1 到 200。出现 `truncated=true` 时，`counts` 和 `issueCount` 仍包含完整统计。
- 仅处理一个本地 UTF-8 文件，支持 .tex、.md、.markdown 和 .txt。最大 1 MiB、10 万行、每行 32,000 字符。内置检查超过一万处匹配时请分段检查。Vale 最多运行 25 秒，报告上限为 4 MiB。
- 会跳过常见行内数学、部分 LaTeX 环境及注释、Markdown 代码围栏等。自定义宏、跨行短语、嵌套标记及复杂转义可能误判或遗漏。工具不递归读取 `\input` 或 `\include` 指向的文件。

## 复现测试

默认离线测试使用合成文本和本地替身。第二条命令额外调用真实 Vale。

```bash
python3 -m unittest discover -s plugins/tests -p test_prose_lint.py -v
PO_TEST_VALE=1 python3 -m unittest discover -s plugins/tests -p test_prose_lint.py -v
```

在 macOS arm64 上以 [Vale 3.31.0](https://github.com/vale-cli/vale/releases/tag/v3.31.0) 验证了中英文定位、双引擎去重、额外重复词提示、配置隔离和零命中情况。其他平台上的真实 Vale 尚未实测。
