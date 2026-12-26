# From research notes to a draft

[简体中文](WRITING_1.7.md) · [Installation](INSTALL.md) · [Release notes](releases/v1.7.0.md)

This guide covers Desktop 0.4.0 and the 1.7.0 backend and plugins, and later versions. Screenshots use a sample project, an illustrative dataset and a simulated environment. Button labels below match the Chinese interface.

## Start locally

You can write, preview Markdown and keep versions before connecting a model. Use the home form or choose **新建** in the sidebar. You can change the venue template later.

| Starting point | What to choose |
| --- | --- |
| A question | **跟着提纲写** inserts a guided outline. Replace or remove each bracketed prompt before generation. |
| Notes on the clipboard | Choose **空白文稿**, then paste the idea and the experimental log. An empty pane can insert its own outline. |
| Existing documents | **从文件开始** accepts one or two UTF-8 .md, .markdown or .txt files, up to 5 MB each. The source files stay unchanged. |
| A structured intake form | **导入填写单** uses the backend to parse marked Markdown, text, Word or PDF forms and numbered PDF forms. Preview changes and select the fields to replace. Existing manuscript text starts unchecked. |
| A Research Studio result | **预览并导入工作台** opens a preview. Start a separate project by default, append to the current text or explicitly replace the corresponding fields. |

![Drafting beside a preview of the experimental table](assets/writing-workspace-1.7.png)

Switch between **并排** (both pages), **研究思路** (idea) and **实验记录** (log). Preview each pane independently. The local preview supports Markdown tables and dollar-delimited equations. It displays remote image descriptions without fetching the images. Add actual PNG, JPG or PDF files in the attachments area and leave the originals in place until the run starts.

- **Ctrl+K** or **⌘K** finds projects, panels and actions. Use the arrow keys, Enter and Esc.
- **Ctrl+B** or **⌘B** toggles the sidebar. Pin frequently used projects. The app tries to reopen your last selection.
- **Ctrl+S** or **⌘S** saves the current project. On the settings page, it saves environment settings. Research preferences have a separate **保存偏好** button.

## Review wording

**推敲措辞** finds English and Chinese expressions that merit a second look. **定位原文** selects the relevant text. It uses local pattern matching and skips common code, math and comment spans.

For example, a draft might claim that a peak “increased significantly, proving the effect of solvent polarity.” The example table gives means only. A more precise sentence is “The emission maximum in acetonitrile was 34 nm redder than in toluene. These observations alone cannot separate polarity from hydrogen bonding.” The difference is 481 nm minus 447 nm. A statistical claim would need additional analysis.

![The review lists a generic lead-in, an unquantified comparison and an overclaim](assets/writing-guide-prose-1.7.png)

These prompts leave the text intact. They cannot establish scientific correctness, priority or significance. For existing TeX or Markdown manuscripts, see [po_prose_lint](PROSE_LINT.md).

## Recover a draft

**已保存在本机** indicates a local SQLite save. The desktop saves existing figure captions and project edits together. If it cannot save while closing, the window stays open so you can recover the text.

Before a substantial change, open **版本记录**, enter a name and select **保留当前版本**. Select a version, expand **对照当前内容**, and tick only the input you want to restore. The previous nonempty text remains available after a restore.

![Compare two versions and restore only the research idea](assets/writing-guide-history-1.7.png)

| Storage | What it covers |
| --- | --- |
| Manual history | The most recent 10 named or unnamed snapshots per project. |
| Automatic history | The most recent 24 additional snapshots per project. Normal typing is coalesced over about two minutes. Major deletions, imports and restores may create a separate checkpoint. |
| Restored fields | Research idea and experimental log only. Restoring leaves the title, venue, models, attachments and captions unchanged. |
| Portable text | **导出材料** creates a new Markdown intake form containing the title, template, plotting options and both texts. Figure names and captions are included for reference. Back up the images separately. |

If another window has changed the same project, export a text copy before reloading. Reloading discards unsaved window edits. Deleting a project removes its versions and run records. Keep separate backups of your database and source materials.

## Choose what the model receives

In **环境与算力 → 模型服务** choose an installed, signed-in CLI, an API provider or a local model. Settings are shared by projects using that backend. If automatic subscription detection finds no CLI, generation may fall back to a configured API.

Open **检查并生成**. The desktop checks the local materials, figure paths, template files, Python, model configuration and typesetting tools without contacting a model. It cannot verify login, live connectivity, remaining quota or every TeX dependency. Older backends may lack the model probe.

![Check the writing instructions and exclude saved preferences for this run](assets/writing-guide-choices-1.7.png)

1. Follow the links next to required fixes. Review warnings, especially possible API fallback.
2. Keep the existing voice, request clearer or more concise prose, or write for an interdisciplinary audience. You can also add a one-off instruction. Review the actual output for accuracy.
3. Inspect the stored preferences and enabled memories. Uncheck them to exclude them from this desktop run only.
4. Choose **开始生成**. The selected model and literature services may receive relevant materials and use paid credits or subscription quota. Review again if the project or the selected preferences change.

## Recover a run and export

- **运行与日志** shows suggested next steps and links to the relevant log lines. Long logs open on the newest 2,000 entries. Load older pages to extend the search range.
- **从断点继续** reuses the saved run inputs. To use recent edits, start a new run.
- **成果与 PDF** provides fit-width reading, page navigation, a focused view and a native viewer for selection and search. **另存 PDF** refuses to overwrite an existing file. **导出 Overleaf 包** exports the final LaTeX sources.
- Check data, units, figures, citations and conclusions against the original evidence before submission.

## Browser and plugin sessions

The browser and embedded workbench retain separate edits for each project in the current session. Save before closing or reloading. A clipped plugin preview is read-only until **载入全文后编辑** retrieves the complete text. If the host masks or truncates the manuscript, edit it in Desktop. A title change only submits the title. The desktop writing-style and memory controls apply to new runs started through the desktop preflight.
