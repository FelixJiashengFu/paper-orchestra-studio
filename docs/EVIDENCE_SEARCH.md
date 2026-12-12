# 从一句论断回到原文

[返回开源工具箱](OPEN_SOURCE_TOOLS.md) · [工作流技能](../plugins/shared/skills/po-evidence-search/SKILL.md) · [实现](../plugins/shared/mcp_server/po_evidence_search.py)

在支持 MCP Apps 的宿主打开 `po_open_workbench(tab="library")`，勾选已关联本地 PDF 的文献，在「查找原文」每行输入一组关键词，选择「定位到页」。只导入 RIS、BibTeX、CSL-JSON 或 DOI 的记录没有 PDF，需另外指定本地原文。没有图形面板时也可以直接用智能体。

> 用 po-evidence-search 在我选中的两篇 PDF 里分别查 activation energy 和 uncertainty。列出物理页码、原文摘录、测量条件与单位，再指出哪些表述需要收窄。不要上传原件或改稿。

也可以传给 `po_evidence_search` 以下参数。文件名请换成本机绝对路径。可将 `files` 换成 `library_ids`，通过 `po_literature_library(action="list")` 获得已保存的 ID。

```json
{
  "files": ["/papers/article.pdf", "/papers/methods.tex"],
  "queries": ["activation energy", "uncertainty", "溶剂效应"],
  "match": "all",
  "limit": 3
}
```

## 阅读结果

- `sources` 按输入顺序编号，记录文件名、SHA-256、读取状态和 PDF 解析器。相同文件内容只索引一次。只检索本次选择的原件，忽略 AI 笔记和题录摘要。
- `results` 按检索词组返回候选段落和命中词。PDF 页码从 1 开始计入封面，可能与印刷页不同。纯文本标注摘录覆盖的起止行。没有命中时返回 `no_match`，结论仍待核对。
- 默认 `any` 允许部分词命中。`all` 要求同一片段命中所有检索词，词序不限。中文多字词按相邻双字切分。英文采用大小写折叠，带正负号的数值保留符号。化学式、同义词、换行连字符、单位换算和否定语义需要人工检查。
- 文本检索仅在内存中运行。默认使用 [SQLite FTS5 的 BM25](https://sqlite.org/fts5.html#the_bm25_function) 对检索词索引排序，SQLite 缺少 FTS5 时退回按词频稀有度加权的匹配。返回的摘录会进入当前 MCP 宿主，使用云端助手前请考虑材料的保密要求。
- 每批合计最多 24 个来源、12 个查询，每个查询 1–80 个有效词，每组返回 1–5 条。支持 UTF-8 的 .md、.markdown、.txt、.tex 和文本型 PDF。单个文本文件不超过 8 MiB，PDF 不超过 32 MiB，合计 128 MiB，提取文本最多 400 万字符。
- PDF 通过配置的后端 Python 调用 [PyMuPDF](https://pymupdf.readthedocs.io/en/latest/recipes-text.html) 或 [pypdf](https://pypdf.readthedocs.io/en/stable/user/extract-text.html)。每份最多读取前 250 页，单份提取超时为 18 秒。空白页、加密文件、截断、不可读文件会触发提示。暂不包含 OCR，公式、多栏和图表需对照原页。
