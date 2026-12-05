# Computational Materials Science (Elsevier): Paper Writing Guidelines

Target venue: **Computational Materials Science** (Elsevier, `elsarticle`).

## Scope & Frontmatter Requirements
* Requires new conceptual or computational insight, validation/transferability of non-first-principles potentials or models, and **FAIR data and code** for data-driven/ML papers.
* **Out of scope**: primarily experimental papers, biomolecules/drugs/bone/medical apps, asphalt/cement/concrete. Frame molecular/transport/device work in terms of materials structure, defects, phases, and properties.
* **Article target**: ~8–12 printed pages (~5,000–8,000 main words, 6–10 floats; ~20–30 12pt preprint pages).
* **Title**: concise, sentence case, no full stop, avoid formulas/abbreviations.
* **Highlights** (`highlights` env, required): 3–5 `\item` lines, each **<= 85 chars incl. spaces**, concrete findings, no citations/figures/undefined acronyms. Keep `\item` on every line.
* **Abstract**: one `abstract` paragraph <= 250 words (aim 150–250), no citations or displayed equations.
* **Keywords** (`keyword` env): 1–7 English keywords separated by `\sep` (avoid "and"/"of").

## Structure & Reproducibility
* **Section order**: Graphical abstract + highlights -> frontmatter -> 1. Introduction (includes literature context; no Related Work) -> 2. Computational methods -> 3. Results and discussion -> 4. Conclusions -> Back matter (CRediT authorship contribution statement, Declaration of competing interest, Declaration of generative AI, Data availability, Supplementary material, Acknowledgements) -> Appendices -> References (`\bibliography{references}`). Sentence-case headings; no orphan `\subsection`.
* **Electronic-structure (solids/surfaces/molecules)**: code & exact version, XC functional + Hubbard U rationale, dispersion, PAW/pseudopotential library + cutoff or Gaussian basis + ECPs, k-points + smearing, SCF/force/stress/cell relaxation convergence, supercell/slab vacuum/dipole/charged-defect corrections, spin/SOC, implicit solvation, phonons/NEB images.
* **Atomistic MD/MC**: code & version, potential/force field source (e.g., OpenKIM/NIST) + validation, box/BC/ensemble/thermostat/barostat/time step, equilibration/production length/replicas, uncertainty method.
* **ML interatomic potentials**: model/version, cutoff/hyperparameters, training data source/theory level/count/active learning, train/val/test splits, held-out E/F/stress errors, out-of-distribution validation, mandatory FAIR data/code/model availability.
* **Mesoscale/continuum**: governing equations, calibrated parameters, mesh/time-step convergence, solver tolerances.

## Units, Notation, Figures & Graphical Abstract
* Pick **one energy unit** consistently (convert once if two appear: 1 eV = 96.485 kJ/mol = 23.061 kcal/mol). Use `\qty`/`\SI`/`\unit`/`\si`/`\num` (plus `\calorie`, `\atom`, `\angstrom`; no `\sisetup`, `\DeclareSIUnit`, or `S` columns) and `\ce{...}`. Write crystal directions `[110]`, planes `(111)`, space groups `$Fm\bar{3}m$` (No. 225).
* Cross-references: `Eq.~\eqref{eq:x}`, `Fig.~\ref{fig:x}`, `Table~\ref{tab:x}`, `Section~\ref{sec:x}` (no `\cref`/`\autoref`). Label every figure/table/equation that is cited and cite every labeled float.
* Single-column plots use `width=0.65\linewidth`; full-width use `width=\linewidth`. Sans-serif ~7 pt labels, >= 300 dpi (1000 dpi line art), RGB, colorblind-safe + grayscale-readable, axis quantity + unit, no panel titles; crystal structures state projection & color key. Editable `booktabs` tables only (no images/vertical rules/shading). Disclose AI schematic tools in captions; never alter data with AI.
* **Graphical Abstract (`graphicalabstract`)**: 13 cm x 5 cm landscape strip (>= 1328 x 531 px; no generative-AI images). Replace both `figures/toc_graphic.png` paths in `template.tex` with the best existing landscape figure in `figures/` (keep `width=13cm,height=5cm,keepaspectratio` and the `\fbox` placeholder branch), or leave unchanged if none suits.

## References & Back Matter
* Numbered square brackets (`elsarticle-num`); do not use `\citet`/`\citep`. Protect title acronyms/formulas with braces in `.bib`.
* Back-matter defaults when inputs omit details: `"To be completed by the authors."`
  * **Competing interest** (if none stated): `"The authors declare that they have no known competing financial interests or personal relationships that could have appeared to influence the work reported in this paper."`
  * **Generative AI declaration** (keep section with Elsevier template): `"During the preparation of this work the author(s) used [NAME OF TOOL / SERVICE] in order to [REASON]. After using this tool/service, the author(s) reviewed and edited the content as needed and take(s) full responsibility for the content of the published article."`
  * **Data availability**: mandatory FAIR links (`\url{...}`) for data-driven papers if provided.
  * **Supplementary material**: describe only files supported by inputs (cited as Fig. S1 / Table S2).

## Important Rules
* Keep `\documentclass[preprint,12pt]{elsarticle}`, `\journal{...}`, preamble packages, `\IfFileExists` guards, fallbacks, `\bibliographystyle{elsarticle-num}`, and `\bibliography{references}` unchanged. Do not add `natbib`, `cite`, `geometry`, `hyperref`, `cleveref`, font packages, or duplicate `mhchem`.
* Store all figures under `figures/` and always include the `figures/` prefix in `\includegraphics` (e.g., `figures/figure_1.png`).
* Keep the exact `A. Researcher` author/affiliation/`\corref{cor1}`/`\ead{researcher@example.edu}` block; no extra authors or ORCID iDs.
* Keep `highlights` (3–5 `\item`, <= 85 chars each), `graphicalabstract`, `abstract` (<= 250 words, no citations), `keyword` (1–7 `\sep`), exact back-matter order, and no Related Work section. Escape `%`, `&`, `_`, `#`.
