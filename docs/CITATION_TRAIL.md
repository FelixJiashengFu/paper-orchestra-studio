# 沿真实引文寻找漏读论文

[回到开源工具箱](OPEN_SOURCE_TOOLS.md)

已有的 `po_literature_library(action="build_graph")` 根据主题、年代或模型判断组织阅读路线。`po_citation_trail` 直接查询 OpenCitations 的有向引文，再和本地 DOI 比对。适合从两篇核心论文找出它们共同引用的前作、同时引用它们的新作，以及当前参考文献中还没有的候选。

## 试用

请智能体「从 10.1162/qss_a_00023 和 10.3233/ds-190016 双向追引，在线补题名和撤稿标记，把共同参考和共同后续研究分开列，保留引用方向及 OCI，先不入库。」

也可在仓库根目录运行 Python 3.11+，无需安装写作后端或调用模型。

```sh
python3 plugins/shared/mcp_server/po_citation_trail.py \
  10.1162/qss_a_00023 10.3233/ds-190016 --direction both --enrich --limit 10
```

以下为 MCP 参数示例。比较 Studio 写作结果时，将实际运行目录作为 `run_dir` 加入。也可直接用 `library_dois` 传入本地比对集合，两者按并集合并。

```json
{
  "dois": ["10.1162/qss_a_00023", "10.3233/ds-190016"],
  "direction": "both",
  "library_dois": ["10.1038/502295a"],
  "enrich": true,
  "limit": 10,
  "out_path": "exports/citation-trail.json"
}
```

- `references` 找种子引用的前作，`citations` 找引用种子的论文，默认 `both`。每次最多 5 个种子。每条边从引用者 `source` 指向被引者 `target`，保留可用的 Open Citation Identifier（OCI）。
- `citedBySeeds` 表示哪些种子引用该文，`citesSeeds` 表示该文引用哪些种子。同向至少两个种子才计为共同论文。排序先看同向重合数，再看关联的不同种子数，同分优先本次比对集合中未见的论文，然后按 DOI 排列。排序不代表论文质量。
- `run_dir` 仅读取本地 `literature_agent_output/references_meta.json` 中的 DOI。没有提供比对集合时，`inLibrary` 为 null。缺 DOI 的本地条目无法比对，计入 `skippedLocalRecords`。工具不修改文献库。
- 默认返回前 10 篇候选及相关边，可设 1–35。统计基于所有有效边。`out_path` 可选，仅新建 JSON，包含本次获取的全部去重 DOI 边、候选、来源和时间。命令行可用 `--out-path` 和 `--run-dir`。

## 怎么判断结果可信度

`queries` 按种子和方向列出来源、响应行数、跳过数与状态。仅处理常见 DOI 字符集，缺少明确 DOI、形式不支持或自环的记录会跳过。即使所有请求成功，索引覆盖也有缺口。引文关系不能证明某篇论文支持正文的特定论断。

- `partial` 表示有请求失败、响应异常或元数据未核实。HTTP 429 时停止尚未发出的同一索引请求并保留已获得的边。每次响应限 4 MiB，网络请求共享约 25 秒的时间预算。
- `unverified` 表示没有成功的索引查询，此时不写文件。请稍后重试，或只查一个方向。
- 启用 `enrich` 后，`metadata.flagged` 汇总 OpenAlex 标为撤稿或被移除的 DOI。查看 `isRetracted`、`isPulled` 和出版方公告再下结论。缺失标志为未知。标志为 false 仅说明查询时索引未标记。完整导出的候选中只有入选短名单的部分会查询元数据。

## 数据流与许可

[OpenCitations Index v2](https://api.opencitations.net/index/v2) 接收种子 DOI。可选的 [OpenAlex DOI 批查](https://help.openalex.org/api/filtering/) 接收种子和短名单 DOI，并按 [撤回记录说明](https://help.openalex.org/data/works/pulled/) 保留相关记录。仅用作比对的本地 DOI、题名、笔记、文件路径和稿件不会作为查询内容发送。如需使用自己的配额，可在服务器进程环境设置 `OPENCITATIONS_TOKEN` 和 `OPENALEX_API_KEY`，密钥只随对应服务的请求头发送。

[OpenCitations 数据](https://opencitations.net/) 和 [OpenAlex 数据](https://help.openalex.org/access/pricing/) 均为 CC0。两套服务的代码分别见 [oc_api（ISC）](https://github.com/opencitations/oc_api) 和 [openalex-api（MIT）](https://github.com/ourresearch/openalex-api)。此工具用 Python 标准库访问公开 API，未打包上游代码。服务限额及使用条件以提供方为准。
