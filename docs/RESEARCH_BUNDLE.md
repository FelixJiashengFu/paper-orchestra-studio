# 让合作者核对收到的研究材料

[回到开源工具箱](OPEN_SOURCE_TOOLS.md)

`po_research_bundle` 将明确选择的数据、代码、图表和说明装入本地 BagIt 1.0 ZIP。每份文件都有 SHA-256 和 SHA-512 清单。协作者可以检查文件是否缺失、是否有新增文件以及内容有没有变化。这个过程离线完成，不调用模型，不上传材料，也不执行包内的脚本。

## 一次交接

可以请智能体「只把当前运行的 README.md、analysis.py、data/results.csv 做成科研数据包。先列出文件和大小，再按预览清单创建新的 study.zip，给我 SHA-256 清单摘要。」

以下参数中的目录及文件名需要替换成实际路径。预览只读取明确列出的文件。

```json
{
  "action": "preview",
  "run_dir": "/path/to/run",
  "files": ["README.md", "analysis.py", "data/results.csv"]
}
```

预览返回相对路径、每个文件的字节数和 SHA-256，以及总大小、文件数和 `manifestSha256`。创建时可把该值原样传给 `expected_manifest_sha256`。如有文件内容或路径改动，创建会失败并清理未完成的包。

```json
{
  "action": "create",
  "run_dir": "/path/to/run",
  "files": ["README.md", "analysis.py", "data/results.csv"],
  "bundle_path": "/path/to/exports/study.zip",
  "expected_manifest_sha256": "<替换为预览返回的 64 位十六进制摘要>"
}
```

创建时使用新路径，完成后重新读取 ZIP 检查内容。把 `manifestSha256` 通过可信的独立渠道交给协作者。摘要对应包内的 `manifest-sha256.txt`，可用来核对同一组文件的名称和内容。整个 ZIP 的哈希还会受压缩方式等影响。

```json
{
  "action": "verify",
  "bundle_path": "/path/to/exports/study.zip",
  "expected_manifest_sha256": "<替换为从独立渠道收到的摘要>"
}
```

验证仅读 ZIP，无需原始目录。工具在内存中分块计算文件摘要，检查清单、文件数、字节数和标签，不把包内文件解压到磁盘。若 `valid` 为 false，查看 `issues`，核对来源，再决定是否重新获取。省略 `expected_manifest_sha256` 时，只能检查包内数据能否相互印证。即使校验通过，仍需独立判断来源、运行环境和研究结论。

## 共享前检查

- 清单中优先包含说明、环境或依赖版本、许可允许分发的输入、分析代码和对应结果。请单独确认作者信息、伦理及知情同意、图片元数据、表格中的个人信息、路径和密钥。工具仅按文件名筛查常见敏感项，文件内容原样保留。
- 每次明确列出 1–256 个相对文件名。使用 `/` 分隔目录，单个文件不超过 128 MiB，合计不超过 256 MiB。路径最多 512 个 UTF-8 字节。拒绝隐藏项、常见凭据、日志和数据库文件名、目录、链接、绝对路径、路径穿越及易在不同文件系统上冲突的名称。为兼容旧读取器，本格式还排除百分号、通配符和控制字符。
- 此工具只写入和验证 Studio 的固定布局。若期刊要求源码位于 ZIP 顶层，请选用项目已有的投稿打包工具。其他合法 BagIt 实现可能使用不同标签、额外文件或不同清单布局，请用通用 BagIt 验证器读取。

## 格式和互操作

标准参见 [RFC 8493 §2](https://www.rfc-editor.org/rfc/rfc8493.html#section-2)。ZIP 根目录包含 UTF-8 的 `bagit.txt`、含 Payload-Oxum 的 `bag-info.txt`、两份 `manifest-*.txt`、两份 `tagmanifest-*.txt` 及保留相对路径的 `data/`。不写入系统用户名、原始文件权限或绝对来源路径。标签清单覆盖声明、载荷统计和两份内容清单。归档名称顺序固定，同一运行环境下可重复生成相同内容。

实现仅依赖 [Python 标准库 zipfile](https://docs.python.org/3.11/library/zipfile.html#zipfile.ZipFile.open) 和 hashlib。独立互操作测试使用 [美国国会图书馆 bagit-python](https://github.com/LibraryOfCongress/bagit-python#license)（1.9.0 声明为 CC0），验证包含中文和空格文件名的测试包。未捆绑第三方代码。测试环境可选安装 `bagit` 后运行以下命令，缺少依赖时仅跳过独立验证器测试。

```sh
python3 -m unittest discover -s plugins/tests -p test_research_bundle.py -v
```
