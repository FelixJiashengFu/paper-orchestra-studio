# 文献库的本地批量导入与导出

适用于 PaperOrchestra Studio 桌面版 0.3.0 及以上版本。打开 **文献与图谱** 即可操作。题录转换使用本地 [Citation.js](https://github.com/citation-js/citation-js) 插件，无需登录、联网或模型额度。

## 从 Zotero、EndNote 等工具迁移

1. 将待迁移条目导出为 UTF-8 编码的 BibTeX（`.bib` 或 `.bibtex`）、RIS（`.ris`）或 CSL-JSON（`.json`，单条对象或数组）。每批最多 500 条、2 MiB。
2. 选择 **批量导入**。先查看题名、作者、年份、来源、DOI 和引用键。缺少题名的记录会列出原序号并跳过。解析设置了 30 秒上限。
3. **仅选新文献** 默认排除与全库或本批其他条目疑似重复的记录。DOI 按大小写无关匹配，并移除常见网址前缀。至少一方缺少 DOI 时按规范化的题名和年份比对。DOI 不同或年份缺失的版本请人工核对。可逐条重新勾选。
4. 选择已有文献夹或输入新名字，确认课题关联后点击 **导入所选**。条目均标记为待读。程序用一次 SQLite 事务新增记录，不替换原有条目。写入失败时整批回滚。

可将这段示例存为 `sample.bib`。两条记录的 DOI 相同，预览应只勾选第一条。示例题录仅用于验证。

```bibtex
@article{example1, title={Solvation example}, author={Lee, Robin}, year={2025}, doi={10.1234/example}}
@article{example2, title={Solvation example}, author={Lee, Robin}, year={2025}, doi={10.1234/EXAMPLE}}
```

## 导出当前筛选结果

先按文献夹、课题或关键词缩小范围。选择 **导出 RIS** 或 **导出 CSL-JSON**，确认预览，再复制或使用 **另存为** 新建文件。原有 BibTeX 与 GB/T 7714 导出仍通过 Python 后端运行，也支持另存为。筛选结果为空时禁用导出和图谱生成，避免误用全库。

| 范围 | 处理方式 |
| --- | --- |
| 元数据 | 保留常用题名、作者、年份、来源、DOI、HTTP(S) 网址及摘要。卷、期、页码、出版社和 ISBN/ISSN 从可解析的 BibTeX 读取。 |
| 引用键 | 优先保留兼容的源键，缺失或含特殊字符时生成新键，冲突时添加序号。预览显示最终键。 |
| 隐私 | 新导入不采纳附件路径或私人备注。RIS、CSL-JSON 导出排除本地笔记、标签、分组、文件路径和项目 ID。导出前仍应检查摘要和网址。 |
| 格式差异 | 复杂 TeX 宏、精细日期、机构作者、特殊条目类型与自定义字段可能简化。保留原文件，投稿前核对源题录。导入不会联网核实 DOI，也不代表已阅读全文。 |

## 实现与验证

- [Citation.js 0.9.0 的 BibTeX 插件](https://github.com/citation-js/citation-js/tree/51a37ce28fd3508e5cc2957b7d17794cdbad8ed0/packages/plugin-bibtex)和 [RIS 插件](https://github.com/citation-js/citation-js/tree/51a37ce28fd3508e5cc2957b7d17794cdbad8ed0/packages/plugin-ris)采用 MIT 许可。[随桌面版打包的许可声明](../paper-orchestra-desktop/public/reference-exchange-licenses.txt)包含相关依赖。
- [转换器](../paper-orchestra-desktop/src/referenceExchange.ts)由按需启动的 [Web Worker](https://vite.dev/guide/features.html#web-workers) 运行。写入文件使用 [Tauri 原生保存对话框](https://docs.rs/tauri-plugin-dialog/2.8.4/tauri_plugin_dialog/struct.FileDialogBuilder.html#method.blocking_save_file)，只允许新建所选格式的文件。
- 在 `paper-orchestra-desktop/` 中使用 Node.js 22.12+ 执行 `npm ci`、`npm run test:references` 与 `npm run build`。在 `src-tauri/` 中运行 `cargo test --locked --lib` 验证批量写入、失败回滚和另存为保护。
