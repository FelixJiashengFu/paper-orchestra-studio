# PaperOrchestra backend

The Python pipeline that turns an idea and an experimental log into a LaTeX paper. It is Google Research's [PaperOrchestra](https://github.com/google-research/paper-orchestra) with more model platforms and literature sources, resuming, reports and submission tools. The [desktop app](../paper-orchestra-desktop/README.md) and the [agent plugins](../plugins/README.md) run it for you. This page is for the command line.

中文用户：平台、密钥和文献源的完整说明见 [PROVIDERS_zh.md](docs/PROVIDERS_zh.md)，与原版的差异见 [CHANGELOG_zh.md](CHANGELOG_zh.md)。

![Overview of the PaperOrchestra agents](assets/overview.png)

## Install

You need Python 3.11+. Compiling PDFs also needs TeX (MacTeX, TeX Live or MiKTeX).

```bash
cd paper-orchestra
python3 -m venv .venv
.venv/bin/python -m pip install --prefer-binary -r requirements.txt
cp -n .env.example .env
```

On Windows use `.venv\Scripts\python.exe`. The release package installs all of this with one [setup script](../docs/INSTALL.md).

## Choose a model

Pick one of these:

- **API key.** Put a key in `.env`, for example `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY` or `DASHSCOPE_API_KEY`. More than 20 platforms work, including Ollama, LM Studio and vLLM. Declare others in `providers.json`, starting from [`providers.example.json`](providers.example.json).
- **A subscription you already have.** Set `PO_HOST_AGENT=auto` in `.env` to use a signed-in Claude Code, Codex, Antigravity, Qoder, CodeBuddy or Muse CLI. [Details](../docs/SUBSCRIPTION.md)

Leave the model options on `auto` to give each step a suitable model, or write `platform:model`, such as `qwen:qwen-max`. Check the setup before a run:

```bash
.venv/bin/python tools/check_providers.py                    # settings only
.venv/bin/python tools/check_providers.py --ping --scholar   # one tiny request to each model and source
```

A free [Semantic Scholar key](https://www.semanticscholar.org/product/api) (`SEMANTIC_SCHOLAR_API_KEY`) makes the literature search much faster.

## Write a paper

Put `idea_sparse.md` and `experimental_log.md` in one folder, then check them. This calls no model and writes nothing:

```bash
.venv/bin/python paper_writing_cli.py --check-inputs \
  --raw_materials_dir tests/e2e/fixtures \
  --latex_template_dir templates/cvpr2025
```

Start the run:

```bash
.venv/bin/python paper_writing_cli.py \
  --raw_materials_dir /path/to/materials \
  --latex_template_dir templates/cvpr2025 \
  --output_dir /path/to/output \
  --use_plotting true
```

If it stops, run the same command again with `--resume` and the same `--output_dir`. It keeps valid results and continues from the stage that failed. In this source build, `usage_report.json` carries forward recorded calls, token counts and estimated costs for that folder. `resume.current_totals` counts only the latest attempt. A run without `--resume` starts fresh.

If the earlier report is missing or corrupt, `resume.history_incomplete` flags the gap. A malformed report is kept as `usage_report.invalid-<id>.json` before writing a new snapshot. If the old file cannot be read or preserved, it is left untouched. The v1.8.0 release resets counters on resume, so usage already lost in an earlier run cannot be recovered.

| Option | Meaning |
| --- | --- |
| `--raw_materials_dir` | Folder with the idea and the experimental log (required) |
| `--latex_template_dir` | One of the 19 folders in `templates/`, or your own (required) |
| `--output_dir` | Output folder. Default: a new folder with a timestamp |
| `--idea_filename`, `--experimental_log_filename` | Other names for the two input files |
| `--use_plotting` | Draw figures with the plotting agent. Default: off |
| `--plotting_max_critic_rounds` | Self-correction rounds for each figure. Default: 3 |
| `--writer_model_name`, `--reflection_model_name`, `--plotting_model_name` | Models. Default: `auto` |
| `--image_model_name` | Image model for concept diagrams. Default: `gemini-3-pro-image` |
| `--research_cutoff` | Use only papers published before this month (`YYYY-MM`). Default: next month |
| `--resume` | Continue the run in `--output_dir` |
| `--check-inputs` | Check the materials, template and output path, then stop |

To use your own figures, put them in a `figures/` folder inside the materials folder, with an `info.json` that lists each `name` and `caption`.

The main results are `final_paper.pdf`, `content_refinement_workdir/final_refined_paper.tex`, `citation_audit.md`, `usage_report.json` and `pipeline_state.json`.

**Generated code runs on your machine.** Plotting and data analysis execute Python written by a model. It runs in its own process with a time limit (`PO_PLOT_TIMEOUT_SEC` for plots, 120 s) and without API keys in its environment. It is not a sandbox and can still read your files.

## Try it offline

This runs the whole pipeline with a simulated model and simulated literature sources, at no cost:

```bash
.venv/bin/python tests/e2e/run_e2e.py --scenarios subscription --latex stub
```

It prints the run folder with the sample paper and reports. With TeX installed, use `--latex real` for a real PDF.

## Other tools

Each prints one JSON object. The options are at the top of each file.

| Script in `tools/` | Use |
| --- | --- |
| `library_tools.py` | Search papers, import a DOI or PDF, build a knowledge graph, export references |
| `figure_studio.py` | Create a figure, change part of it, restore an earlier version |
| `research_studio.py` | Profile and analyze data, run the research workflows and custom skills |
| `latex_copilot.py` | Edit LaTeX, trace citations to their source, improve an abstract |
| `submission_tools.py` | arXiv package, double-blind check, log diagnosis, version diff, online citation check, manuscript audit |
| `doc_exporter.py` | Export Markdown to Word, PDF or HTML |
| `parse_intake_form.py` | Read a filled-in form (PDF, Word, Markdown or text) |

`tools/agent_panel.py` opens a local page to switch the subscription model during a run and see every call.

## Folders

| Folder | Contents |
| --- | --- |
| `methods/` | The agents and the pipeline |
| `utils/` | Model platforms, literature sources, usage, citation audit and run state |
| `templates/` | LaTeX templates. Add a folder to add your own |
| `autoraters/` | Simulated review and the evaluation scripts from the paper |
| `frontend/` | The original [Streamlit demo](frontend/README.md) |
| `tests/` | Unit tests and the offline end-to-end run |

Run the tests from this folder with `.venv/bin/python -m unittest discover -s tests`.

## Citation

PaperOrchestra was created by Yiwen Song, Yale Song, Tomas Pfister and Jinsung Yoon at Google Cloud AI Research. If it helps your work, please cite their paper:

```bibtex
@article{song2026paperorchestra,
  title={PaperOrchestra: A Multi-Agent Framework for Automated AI Research Paper Writing},
  author={Song, Yiwen and Song, Yale and Pfister, Tomas and Yoon, Jinsung},
  journal={arXiv preprint arXiv:2604.05018},
  year={2026}
}
```

The dataset used in the paper is not included in this repository.

## License

[Apache License 2.0](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

This is not an officially supported Google product.
