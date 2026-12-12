# 先看差异，再整理稿件副本

[返回开源工具箱](OPEN_SOURCE_TOOLS.md) · [技能说明](../plugins/shared/skills/po-source-cleanup/SKILL.md) · [实现](../plugins/shared/mcp_server/po_source_cleanup.py)

`po_source_cleanup` 可以在本机检查组合重音、整理文献和 LaTeX，或准备一份 arXiv 源码副本。默认只返回差异，不覆盖原件。工具本身不联网、不调用模型、不编译，也不提交论文。**MCP 结果可能包含正文、被移除的注释和文件名**，使用云端智能体前请确认这些内容可以发给当前宿主。

## 从一次编译报错开始

假设参考文献里用两个字符写了重音字母 é，即 `e` 和 `U+0301`。如果 pdfLaTeX 报组合字符错误，可以让智能体这样处理。

> 请使用 po-source-cleanup，检查 /papers/draft/refs.bib 中的组合重音。先预览差异和重复引用键，再把规范化副本导出到 /papers/review/refs.bib，保留原件。

下面是对应的两次 `po_source_cleanup` 参数。请先创建输出父目录，将第二次的哈希占位符换成预览返回的 `sourceSha256`。

```json
{"action": "bib_nfc", "source_path": "/papers/draft/refs.bib"}
```

```json
{
  "action": "bib_nfc",
  "source_path": "/papers/draft/refs.bib",
  "expected_sha256": "<sourceSha256>",
  "dry_run": false,
  "out_path": "/papers/review/refs.bib"
}
```

`nonNfcLines` 列出前 50 个发生变化的行号，`remainingCombiningMarks` 统计规范化后仍有非零组合类的字符。有些字母没有对应的预组字符。请在可信副本中重新编译并读新日志，确认原来的错误是否消失。

## 四种动作

| action | 输入与导出 | 本地依赖和处理方式 |
| --- | --- | --- |
| `bib_nfc` | UTF-8 的 .bib 文件 → 新 .bib | [Python unicodedata](https://docs.python.org/3.11/library/unicodedata.html#unicodedata.normalize) 的 NFC 规范化，保留换行符，无需安装 |
| `bib_tidy` | UTF-8 的 .bib 文件 → 新 .bib | [bibtex-tidy](https://github.com/FlamingTempura/bibtex-tidy#usage)（MIT）。按引用键排序，检测重复 DOI 和键，不合并条目，不自动转义 Unicode。需要 Node.js 22+ 和 `npm install -g bibtex-tidy` |
| `latexindent` | UTF-8 的 .tex 文件 → 新 .tex | [latexindent.pl](https://github.com/cmhughes/latexindent.pl)（GPL-3.0）。使用 [`-d` 默认设置](https://latexindentpl.readthedocs.io/en/latest/sec-how-to-use.html)，忽略个人及项目 YAML。安装 TeX Live 后用 `latexindent --version` 验证 Perl 依赖 |
| `arxiv_clean` | 顶层有 .tex 的独立源码目录 → 目录外的新目录 | [arxiv-latex-cleaner](https://github.com/google-research/arxiv-latex-cleaner#usage)（Apache-2.0）。调用 `--keep_bib`，按上游规则清注释和部分未引用文件，禁用自定义配置、压图、合并和编译。可用 `pip install arxiv-latex-cleaner` 安装 |

三个外部工具都由使用者自行安装。仅从受信任的搜索路径加载工具，建议先调用 `po_revision_toolkit(action="toolbox_status")` 查看命令能否找到。工具箱能找到命令时，仍可能缺少运行库。比如系统 Perl 缺少 File::HomeDir 或 YAML::Tiny 时，latexindent 无法启动。

### 复核与边界

- 使用本地绝对路径，避免符号链接、Windows 目录联接和 `..`。单文件上限 4 MiB。预览最多 6,000 个字符，从第一个变化附近截取最多 1,000 行比较。`previewTruncated` 为真时请核对完整副本。
- `duplicateKeys` 为常规 BibTeX 条目头的启发式检查，最多列出 20 项。若检测到引用键或其出现次数发生变化，工具会拒绝导出。引用键以外的字段也可能被格式化，请人工检查。两个条目的 DOI 相同并不能确定应该保留哪条。
- `arxiv_clean` 只接收源码目录。最多 1,000 个目录项、64 MiB 入选文件，单个 .tex 或 .tikz 不超过 4 MiB，每个相对路径不超过 300 字符。暂存区只复制常见 TeX 源码、样式、文献和图像后缀。隐藏项、脚本、Markdown、YAML、CSV 等会被排除，详细白名单见实现的 `_ALLOWED`。使用外部数据表或特殊字体的论文可能缺少必要文件。
- `excluded` 是进入清理工具前排除的项目，`removed` 是清理工具随后剔除的文件，`modified` 和 `retained` 分别列出变化和保留的文件。各列表最多显示 30 项，完整数量见对应的 `Count` 字段。目录哈希只覆盖入选文件，按相对路径排序，逐项计算文件名、NUL 和文件内容哈希的总 SHA-256。
- 导出时 `dry_run` 必须为布尔值 `false`，`out_path` 必须尚不存在。设置 `expected_sha256` 后若输入发生变化，先重新预览。目标磁盘写入失败可能留下未写完的副本，请另选空路径重试。
- 每个外部命令最多运行 45 秒。临时工作区隔离源文件和工具配置，不能隔离恶意可执行文件。请只运行可信来源的程序。清理后的目录仍可能包含根目录中的旧稿、未用文献或图像元数据，投稿前需检查隐私、文件清单和实际编译结果。

## 验证

从仓库根目录运行离线测试。如已安装全部工具，也可以运行第二条命令，使用合成 LaTeX 与 BibTeX 验证真实预览和副本导出。

```bash
python3 -m unittest discover -s plugins/tests -p test_source_cleanup.py -v
PO_TEST_CLEANUP_TOOLS=1 python3 -m unittest discover -s plugins/tests -p test_source_cleanup.py -v
```

本次在 macOS 上实测了 bibtex-tidy 1.16.1、latexindent 4.0.3 和 arxiv-latex-cleaner 1.4.3。示例同时保留两个相同 DOI 的条目，报告重复，调整列表缩进，剔除测试注释并保留参考文献。命令行验证使用隔离安装，未在 Windows 或 Linux 上运行外部工具。
