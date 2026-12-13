# Third-party notices

## Google PaperOrchestra (Upstream Base)

`paper-orchestra/` is forked from Google Research's **PaperOrchestra**
(`https://github.com/google-research/paper-orchestra`, commit `d9bae99`),
Copyright 2026 Google LLC, licensed under the Apache License, Version 2.0 (see `LICENSE`).

Major additions on top of upstream include multi-provider LLM routing (`utils/providers.py`),
rate-limited 8-source scholarly search (`utils/scholar_utils.py`), offline and online citation
verification (`utils/citation_audit.py`, `tools/submission_tools.py`), token & CAD cost accounting
(`utils/usage_tracker.py`, `utils/pricing.py`), journal template adaptation (`utils/venue_profile.py`),
Nature/ACS/AIP/RSC/Elsevier journal templates, and the `paper-orchestra-desktop/` Tauri desktop app.

---

## Lattice

Parts of `paper-orchestra/tools/submission_tools.py` and the templates `neurips2026`, `icml2026`,
`aaai2027`, `acl`, `ieee-conference` and `acm-sigconf` are adapted from Lattice
(`https://github.com/leo1oel/lattice`, commit `c605832`).

    Lattice
    Copyright 2026 Leonardo and the Lattice contributors

    Lattice is licensed under the Apache License, Version 2.0 (see LICENSE).

What was adapted and how it changed is detailed in `paper-orchestra/THIRD_PARTY_NOTICES.md`.
Lattice's `gpui/` (GPL-3.0) and Trellis whiteboard (non-commercial license) were **not** used.

---

## Conference and Journal Style Files

Bundled official conference style files (`neurips2026`, `icml2026`, `aaai2027`, `acl`,
`ieee-conference`, `acm-sigconf`) and journal styles (`journal-*`) include provenance, checksums,
and license notes in each template's `UPSTREAM.md` or `SOURCES.md` (including LPPL 1.2 / 1.3+).

---

## Studio interface design

The desktop navigation distributes a subset of Google's Material Design Icons through
[`@material-design-icons/svg`](https://github.com/marella/material-design-icons),
licensed under [Apache License 2.0](LICENSE). The live workbench's light and dark
color palettes were generated with [Material Color Utilities](https://github.com/material-foundation/material-color-utilities)
0.3.0 (Apache-2.0, Copyright Google LLC).

The navigation design references Apple's [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/sidebars)
and the open-source [Swift-DocC Render](https://github.com/swiftlang/swift-docc-render). The Studio uses its
own layout and styles, with system fonts supplied by the operating system.

---

## Nature-Paper-Skills

Selected scientific writing rules, Nature Portfolio venue guidance, and offline
pre-submission audit checks are adapted from `Boom5426/Nature-Paper-Skills`
(`https://github.com/Boom5426/Nature-Paper-Skills`, MIT and Apache-2.0):

| Here | From Nature-Paper-Skills | Purpose |
|---|---|---|
| `paper-orchestra/templates/journal-nature{,-methods,-biotech}/` | `nature-portfolio-playbook`, `figure-style` | *Nature*, *Nature Methods*, and *Nature Biotechnology* venue profiles and guidelines |
| `paper-orchestra/utils/venue_profile.py` (`venue_note`) | `manuscript-optimizer`, `scientific-prose-style`, `anti-defensive-writing`, `stats-reporting-audit` | Claim-driven planning, anti-AI prose restraint, and statistical completeness for journal runs |
| `paper-orchestra/tools/submission_tools.py` (`cmd_manuscript_audit`) | `scientific-prose-style/scripts/ai_tells.py`, `submission-audit/scripts/check_figure_refs.py`, `draft-marker-discipline/scripts/prose_wordcount.py`, `stats-reporting-audit`, `data-availability` | Offline `manuscript-audit` check panel in 「投稿工具 → 论文体检 (Nature)」 |

---

## Best-Paper-Writing-Skill

Selected narrative routing rules, quantitative structural AI-rhythm metrics,
award-paper figure audit rules, Matplotlib print stylesheet, and author delivery
report workflow are adapted from `gulucaptain/Best-Paper-Writing-Skill`
(`https://github.com/gulucaptain/Best-Paper-Writing-Skill`, licensed under CC BY 4.0):

| Here | From Best-Paper-Writing-Skill | Purpose |
|---|---|---|
| `paper-orchestra/tools/submission_tools.py` (`audit_text_draft`, `_audit_ai_tells`, `_audit_figure_refs`) | `scripts/style_metrics.py`, `scripts/check_draft.py`, `scripts/check_figures.py` | Syntactic AI-rhythm checks (participle tails, antithesis density, short runs, number budgets) and conference figure checks |
| `paper-orchestra/methods/prompts/{outline,literature_review,section_writing,content_refinement}_agent.py` | `references/routing.md`, `references/claim-calibration.md`, `references/figures.md` | L1–L8 paper-type × motivation routing, claim-strength ladder, Figure 1 type selection |
| `paper-orchestra/utils/bestpaper_style.mplstyle`, `tools/figure_studio.py` | `assets/figures/bestpaper.mplstyle` | Print-ready Matplotlib rcParams preset |
| `paper-orchestra/tools/latex_copilot.py` (`polish-abstract`), `utils/author_report.py` | `SKILL.md` (Mode B change table & Step 8 `report.md`) | Field diagnosis + sentence change-table abstract polishing and `report.md` delivery summary |

Copyrighted paper excerpts in Best-Paper-Writing-Skill's `references/exemplars/` were **not** copied or included.

---

## Optional external tools (not bundled)

The tools below are **not** part of this repository and none of their code is
included or redistributed. PaperOrchestra Studio starts them as separate
programs, or calls their public web API, only when the user has installed or
configured them. Their own licences apply to their use.

| Tool | Used by | Licence (as stated by the project) |
|---|---|---|
| ChkTeX, lacheck | `po_revision_toolkit` (`latex_lint`) | GPL |
| GROBID | `po_revision_toolkit` (`grobid_references`), over HTTP to a server the user runs | Apache-2.0 |
| doi.org content negotiation (Crossref, DataCite) | `po_revision_toolkit` (`doi_to_bibtex`) | public API |
| Unpaywall API | `po_revision_toolkit` (`open_access`) | public API |
| Claude Code, Codex CLI, Antigravity CLI, Qoder CLI, CodeBuddy Code, Muse Code | subscription mode (`PO_HOST_AGENT`), started unmodified as child processes | proprietary; each vendor's terms of service |

Product names are trademarks of their owners. This project is not affiliated
with or endorsed by Anthropic, OpenAI, Google, Alibaba (Qoder), Tencent
(CodeBuddy / WorkBuddy) or Meta.

## Research toolkit and reference exchange (v1.5)

The desktop reference converter bundles [Citation.js](https://github.com/citation-js/citation-js) core and its BibTeX and RIS plugins (MIT). Copyright and dependency licenses ship in [reference-exchange-licenses.txt](paper-orchestra-desktop/public/reference-exchange-licenses.txt).

- The optional external commands [bibtex-tidy](https://github.com/FlamingTempura/bibtex-tidy) (MIT), [latexindent.pl](https://github.com/cmhughes/latexindent.pl) (GPL-3.0), [arxiv-latex-cleaner](https://github.com/google-research/arxiv-latex-cleaner) (Apache-2.0) and [Vale](https://github.com/vale-cli/vale) (MIT) run as separate processes. These executables are not distributed with Studio.
- OpenCitations and OpenAlex supply public metadata under CC0. Their API terms and rate limits apply. See [the citation trail guide](docs/CITATION_TRAIL.md).
- The offline skill catalog records names, upstream links and hashes from [Google DeepMind](https://github.com/google-deepmind/science-skills) (Apache-2.0) and [K-Dense](https://github.com/K-Dense-AI/scientific-agent-skills) (MIT). It does not include their prompts or scripts. Individual data and service terms still apply.
- The research ZIP implements [RFC 8493](https://www.rfc-editor.org/rfc/rfc8493.html) using the Python standard library. The independent [bagit-python](https://github.com/LibraryOfCongress/bagit-python) package is optional for interoperability tests.

## Particle HIVE Studio

The theme families and palette values in `plugins/shared/ui_src/studio.ts` reference [Particle HIVE](https://github.com/FelixJiashengFu/particle-rust/tree/08d287e/crates/hive-app/src/ui/themes). The workbench renders them with CSS and SVG.

MIT License

Copyright (c) 2026 FelixJiashengFu

Inspired by Particle HIVE (https://github.com/0ffz/particle-hive).

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
