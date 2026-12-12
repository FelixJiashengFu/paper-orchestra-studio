# PaperOrchestra 开源工具与科研技能

[回到首页](../README.md) · [安装与升级](INSTALL.md) · [六个平台插件](../plugins/README.md)

## 一条可直接尝试的工作流

1. **迁移文献。** 在桌面「文献与图谱」里批量导入 Zotero 或 EndNote 导出的题录，核对重复项，按课题建文献夹。[导入示例与限制](REFERENCE_EXCHANGE.md)
2. **找漏读的论文。** 在插件工作台「文献与引文」输入两个公开 DOI，查看共同参考和共同后续研究。按需勾选补查题名与撤稿标记。[命令行与 MCP 参数](CITATION_TRAIL.md)
3. **核实一句话。** 勾选已关联本地 PDF 的文献，输入关键术语，查看候选原文和物理页码。核对否定词、实验条件、量纲及误差后再下结论。[证据定位](EVIDENCE_SEARCH.md)
4. **审稿与整理。** 先检查统计、创新性和因果措辞，再预览 BibTeX、LaTeX 和 arXiv 源码的差异。导出时使用新路径，在副本里重新编译。[措辞复核](PROSE_LINT.md) · [源码整理](SOURCE_CLEANUP.md)
5. **交接研究材料。** 明确选择要交付的文件，先预览清单，确认后创建 BagIt ZIP，再校验接收的文件。归档工具不会发布、投稿或执行包内脚本。[数据包示例](RESEARCH_BUNDLE.md)

## v1.5.0 接入方式

| 开源项目与规范 | 入口 | 执行位置和限制 |
| --- | --- | --- |
| [Citation.js Core、BibTeX、RIS](https://github.com/citation-js/citation-js) | 桌面 0.3.0 的批量导入、筛选导出 | 随应用分发。Web Worker 本地转换，导入确认后用 SQLite 事务写入。 |
| [OpenCitations](https://api.opencitations.net/index/v2) 和 [OpenAlex](https://help.openalex.org/api/filtering/) | `po_citation_trail` | 点击查询才向 OpenCitations 发送种子 DOI。可选补查将种子和短名单 DOI 发送给 OpenAlex。限流或缺失记录保留为未核实。 |
| [SQLite FTS5](https://sqlite.org/fts5.html)、[PyMuPDF](https://github.com/pymupdf/PyMuPDF)、[pypdf](https://github.com/py-pdf/pypdf) | `po_evidence_search` | 临时索引。本机提取页码、摘录和文件摘要，支持中英文。PDF 功能复用后端依赖。 |
| [Vale](https://github.com/vale-cli/vale) | `po_prose_lint` | 内置六类规则，可选本机 Vale 和重复词检查。使用独立配置。 |
| [bibtex-tidy](https://github.com/FlamingTempura/bibtex-tidy)、[latexindent](https://github.com/cmhughes/latexindent.pl)、[arxiv-latex-cleaner](https://github.com/google-research/arxiv-latex-cleaner) | `po_source_cleanup` | 组合重音 NFC 修复内置。其余三项按需安装命令。默认只预览，导出不覆盖原件。 |
| [BagIt 1.0](https://www.rfc-editor.org/rfc/rfc8493.html)、[Library of Congress bagit-python](https://github.com/LibraryOfCongress/bagit-python) | `po_research_bundle` | 内置标准库实现，独立验证器用于互操作测试。SHA-256 和 SHA-512 保护完整性，不能证明作者身份或实验正确性。 |
| [Google DeepMind Science Skills](https://github.com/google-deepmind/science-skills) 与 [K-Dense Scientific Agent Skills](https://github.com/K-Dense-AI/scientific-agent-skills) | `po_custom_skills(action="discover")` | 18 份已知技能的本地比对与流程推荐。无网络、无安装、无脚本执行。 |
| [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) | `po_open_workbench` 和 `po_open_tool_tree` | 通过支持此协议的宿主使用面板。其他宿主可直接调用工具。 |

本机执行的工具仍会把结果返回当前宿主。摘录、文件名、补丁或本地路径可能进入对话上下文。请在选取资料前确认范围。插件不代替用户安装外部命令，`po_revision_toolkit(action="toolbox_status")` 可查可执行文件路径。检测到命令不保证其依赖完整。

## 外部科研技能

在插件「技能与环境」点 **检查本机版本**，或调用 `po_custom_skills(action="discover", stage="chemistry")`。目前查找 `~/.agents/skills`、`~/.codex/skills` 和 `~/.claude/skills` 下对应名称的 `SKILL.md`。每个条目给出上游固定版本链接、仓库许可、预期 SHA-256、发现位置和适合搭配的 Studio 工具。[固定版本与全部文件摘要](../plugins/shared/mcp_server/po_skill_catalog.py)

| stage | 候选 |
| --- | --- |
| literature | arXiv、OpenAlex、Europe PMC、bioRxiv、PubMed、citation-management、literature-review |
| chemistry | pubchem-database、chembl-database |
| analysis | statistical-analysis |
| writing | scientific-writing、markdown-mermaid-writing |
| figures | scientific-visualization、scientific-schematics |
| review | peer-review、venue-templates |
| presentation | latex-posters、scientific-slides |

比对的是入口文件字节。换行或本地更新可能造成差异。脚本、参考文件、数据授权、宿主是否启用都需要单独核实。需要使用外部技能时，通过宿主原生机制加载完整技能目录，保留脚本和资料链接。参见 [Agent Skills 规范](https://agentskills.io/specification) 与 [Google 数据源条款说明](https://github.com/google-deepmind/science-skills/blob/370f8f33e5bb27dffe8289ea9bdec436686613ce/SKILL_LICENSES.md)。

## 仍可搭配的现有工具

| 需求 | 入口 |
| --- | --- |
| PDF 文献表抽取 | `po_revision_toolkit(action="grobid_references")` 调用 [GROBID](https://github.com/kermitt2/grobid)，默认本机。指定远程服务会上传 PDF，须显式传 `allow_remote=true`。 |
| 引文核验和开放版本 | `doi_to_bibtex` 查询登记机构，`retraction_check` 查 Crossref，`open_access` 通过 [Unpaywall](https://unpaywall.org/products/api) 查询开放版本。后者需提供随请求发送的联系邮箱。 |
| 排版和格式转换 | `latex_lint` 调用 ChkTeX 或 lacheck。投稿审计可用 latexdiff，文档转换可用 Pandoc。 |
| 资料同步 | `po_reference_sync` 支持 Zotero 与 Overleaf。先看差异，明确确认后再推送。 |

## 其他调研项目与取舍

| 方向 | 评估过的实现 | 取舍依据 |
| --- | --- | --- |
| 文献问答与全文索引 | [PaperQA2](https://github.com/Future-House/paper-qa)、[Zotero Fulltext MCP](https://github.com/matthiaskloft/zotero-fulltext-mcp) | 借鉴可追溯到原文的交互。首版只对选定资料建立临时检索，不需要额外模型账号和常驻索引。 |
| 系统综述 | [ASReview](https://github.com/asreview/asreview) | 通过 RIS 交换题录，保留人工筛选和排除理由。未内置主动学习。 |
| 研究对象元数据 | [RO-Crate](https://github.com/ResearchObject/ro-crate-py) | 这版仅交付 BagIt 完整性清单。数据实体关系、署名和许可需要作者提供。 |
| 复杂版面和扫描件 | [Docling](https://github.com/docling-project/docling)、[Marker](https://github.com/datalab-to/marker)、[MinerU](https://github.com/opendatalab/MinerU) | 模型下载、权重许可和资源需求差异大，暂保留环境检测。 |
| 排版、语法和图表 | [Tectonic](https://tectonic-typesetting.github.io/)、[LanguageTool](https://github.com/languagetool-org/languagetool)、[TeXtidote](https://github.com/sylvainhalle/textidote)、[SciencePlots](https://github.com/garrettj403/SciencePlots) | 需单独核对模板兼容、宏包联网、语言服务与字体配置。未接入执行路径。 |

具体许可与使用方式见[第三方声明](../THIRD_PARTY_NOTICES.md)和各工具指南。
