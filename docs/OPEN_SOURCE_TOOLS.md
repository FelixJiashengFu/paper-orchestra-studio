# 开源工具箱：已接入的与建议接入的

返回 [README](../README.md)

PaperOrchestra 的原则是**可选、不捆绑、不联网上传稿件**：下面的工具都由你自己安装，装了就用，没装就跳过；本仓库不打包它们的任何代码。让智能体调用 `po_revision_toolkit(action="toolbox_status")` 可以看到本机哪些已经就绪。

许可证一栏是写作时各项目仓库的声明，仅供参考，使用前请以项目当前的许可证为准（尤其是 GPL / AGPL 类工具和带模型权重的工具）。

## 已接入（本次新增，全部不调用大模型）

| 工具 | 许可证 | 做什么 | 怎么用 | 需要什么 |
| --- | --- | --- | --- | --- |
| [ChkTeX](https://www.nongnu.org/chktex/) + lacheck | GPL | LaTeX 校对：破折号长度、缩写后的空格、引号、不配对的括号与环境 | `po_revision_toolkit(action="latex_lint", run_dir=...)`，按问题类型汇总并给出首次出现的位置 | TeX Live / MacTeX / MiKTeX 自带；`tlmgr install chktex lacheck` |
| DOI 内容协商（Crossref / DataCite） | 公共接口 | 按 DOI 取登记机构自己的 BibTeX，一字不改 | `po_revision_toolkit(action="doi_to_bibtex", dois=[...], out_path=...)` | 无需安装。查不到的 DOI 标为「未核实」，绝不凭记忆补一条 |
| [Unpaywall](https://unpaywall.org/products/api) | 公共接口 | 按 DOI 找合法的开放获取全文链接、版本与许可证 | `po_revision_toolkit(action="open_access", dois=[...])` | 在 `.env` 里设 `UNPAYWALL_EMAIL`（Unpaywall 要求每个调用方提供联系邮箱，它会随请求发给 Unpaywall） |
| [GROBID](https://github.com/kermitt2/grobid) | Apache-2.0 | 把 PDF 的题名、作者、摘要和**参考文献表**解析成结构化数据 | `po_revision_toolkit(action="grobid_references", pdf_path=...)` | 本机起一个服务：`docker run --rm -p 8070:8070 grobid/grobid:0.8.2`。默认只连本机；`GROBID_URL` 指向别的机器时必须显式传 `allow_remote=true`，因为整份 PDF 会上传过去 |

配合起来的典型用法：拿到一篇 PDF → `grobid_references` 抽出参考文献 → 对有 DOI 的条目 `doi_to_bibtex` 换成登记机构的权威条目 → `retraction_check` 查撤稿 → `open_access` 找能合法下载的全文 → 写完后 `latex_lint` + `preflight`。

早先已经接入的开源组件：Zotero（本地 / Web API）、Overleaf git、latexdiff、pandoc、Lean 4、PyMuPDF / pymupdf4llm（PDF 文本）、8 个学术检索源（Semantic Scholar、arXiv、OpenAlex、Crossref、dblp、Europe PMC、PubMed、CORE）。

### 验证情况

| 项目 | 状态 |
| --- | --- |
| 四个新动作的离线单元测试（替身 ChkTeX、本地假 GROBID 服务、打桩的 DOI / Unpaywall 响应） | 通过，见 `plugins/tests/test_open_toolbox.py` |
| 真实 ChkTeX 的输出、真实 doi.org 与 Unpaywall 接口、真实 GROBID 服务 | **尚未实测**（开发环境没有 TeX、且不能访问这些站点）。请求格式分别按 ChkTeX 的 `-f` 格式串、DOI 内容协商规范、Unpaywall v2 与 GROBID REST 文档编写 |

## 建议清单（尚未接入）

按「投入小、收益大」排序。`toolbox_status` 已经能检测其中带命令行的工具是否安装，接入时只差调用逻辑。

### 值得优先做

| 工具 | 许可证 | 能补上的能力 | 接入思路 | 顾虑 |
| --- | --- | --- | --- | --- |
| [Tectonic](https://tectonic-typesetting.github.io) | MIT | 一个可执行文件就能编译 LaTeX，按需下载宏包，不必装几个 GB 的 TeX Live。**对新用户的上手门槛降低最明显** | 在 `po_latex_workbench(compile)` 里作为找不到 `pdflatex` 时的后备引擎 | 部分期刊模板依赖 `pdflatex` 专有行为，需要逐个模板验证；SyncTeX 支持要确认 |
| [arxiv-latex-cleaner](https://github.com/google-research/arxiv-latex-cleaner) | Apache-2.0 | 上传 arXiv 前删注释、删没用到的文件、压图 | 接进现有的「arXiv 投稿包」步骤 | 会改写源文件，必须只作用在副本上 |
| [bibtex-tidy](https://github.com/FlamingTempura/bibtex-tidy) | MIT | `.bib` 去重、字段规范化、按键排序 | `po_reference_sync` 合并 BibTeX 之后跑一遍 | 需要 Node；默认只输出差异，不直接覆盖 |
| 给订阅模式加图片输入 | 无 | 让「按页面截图检查版式」在订阅模式下也能跑 | `codex exec -i <图片>`、`qodercli --attachment`、Claude Code 用只读的 `Read` 工具读工作目录里的图 | 要给命令行开一个只读工具，需重新评估安全边界 |

### 看需求再做

| 工具 | 许可证 | 能补上的能力 | 顾虑 |
| --- | --- | --- | --- |
| [Docling](https://github.com/docling-project/docling) | MIT | PDF / DOCX / PPTX 转 Markdown 或 JSON，表格还原好 | 首次运行下载模型，体积大 |
| [marker](https://github.com/datalab-to/marker) | GPL-3.0，模型权重另有条款 | PDF 转 Markdown，公式和版面保留好 | GPL 与权重的商用限制；需要较好的 GPU 才快 |
| [MinerU](https://github.com/opendatalab/MinerU) | 见其仓库 | 中文与公式密集的 PDF 解析效果突出 | 许可证变动过，接入前要核对；依赖重 |
| [LanguageTool](https://github.com/languagetool-org/languagetool)（本地服务） | LGPL-2.1 | 语法与文体检查，可完全离线 | 只应连本机服务：公共接口等于把未发表的稿件发给第三方 |
| [Vale](https://vale.sh) | MIT | 按规则集检查用词与文风（可写期刊专用规则） | 需要维护规则集 |
| [TeXtidote](https://github.com/sylvainhalle/textidote) | GPL-3.0 | 把 LanguageTool 的结果映射回 LaTeX 源码行 | 需要 Java |
| [latexindent](https://github.com/cmhughes/latexindent.pl) | GPL-3.0 | 统一 LaTeX 源码格式，让 latexdiff 的结果更干净 | 会改动全文排版，建议只在用户要求时运行 |
| [SciencePlots](https://github.com/garrettj403/SciencePlots) | MIT | Matplotlib 的期刊风格样式（Nature、IEEE 等） | 仓库已有自带样式 `bestpaper_style.mplstyle`，收益有限 |
| [PaperQA2](https://github.com/Future-House/paper-qa) | Apache-2.0 | 对本地文献库做带引用出处的问答 | 自带一套模型调用与向量库，和现有文献库功能重叠较多 |
| [OpenCitations](https://opencitations.net) / [OpenAlex](https://openalex.org) 引用关系 | CC0 数据 | 给知识图谱补全引用与被引关系 | OpenAlex 已作为检索源接入，补的是图谱那一侧 |

### 不建议现在做

- **Nougat**：代码 MIT，但模型权重是非商用许可，而且项目已基本停止维护。
- **各类「一键写论文」的智能体框架**（STORM、GPT Researcher 等）：功能与本项目的流水线重叠，接进来只会多一套难以核查出处的生成路径。

想要其中哪一个，直接提 issue 或告诉智能体。
