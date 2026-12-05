# ACS Computational Chemistry Journals: Paper Writing Guidelines

Target venues: **JCTC** (default), **JPC A/B/C**, and **JCIM** using `achemso`.

## Scope & Length
* **JCTC**: favors new theories, methods, statistical mechanics, and computational packages benchmarked against reference data (rejects routine DFT/MD on a single class).
* **JPC A/B/C**: physical chemistry with physical insight (A: molecules/spectroscopy/dynamics; B: biophysics/soft matter/liquids; C: energy/materials/surfaces).
* **JCIM**: new chemical informatics/ML/docking/QSAR/simulation methods benchmarked on multiple tasks (rejects single-target docking without experimental validation).
* **Target length (Article)**: ~8–12 journal pages (~5,000–8,000 main-text words, 6–10 display items; ~30–45 double-spaced PDF pages). Keep extended data/coordinates in Supporting Information.
* **Title**: specific, <= 12 words (JCTC/JCIM), Title Case (JPC); avoid "Investigation", "Study", "Novel", "First", "Facile", "One Pot", and non-universal acronyms.
* **Abstract**: one `abstract` paragraph (3–4 sentences JCTC/JCIM; 100–200 words JPC; <= 200 words total), informative with key quantitative result + units. No citations, figure/table/section references, or equations. Define abbreviations at first use.

## Structure & Reproducibility
* **Section order**: Introduction (includes literature context; no Related Work) -> Computational Methods (e.g., Theory + Computational Details) -> Results and Discussion -> Conclusions -> Data and Software Availability -> Supporting Information (`suppinfo`) -> Acknowledgement (`acknowledgement`) -> References (`\bibliography{references}`) -> TOC graphic (`tocentry`).
* Never number headings by hand, never create a single orphan `\subsection`, and never use a subsection for one paragraph.
* **Electronic-structure**: report program & exact version, functional/method, basis sets (+ auxiliary/ECPs), dispersion correction, integration grid, SCF/geometry convergence thresholds, spin state/open-shell treatment, relativistic treatment, frequency checks (imaginary counts, IRC), thermochemistry (T, P, standard state, quasi-harmonic treatment), solvation model & solvent, and wave-function CBS/PNO/counterpoise details when present in inputs.
* **Molecular simulations**: program & version, force field/water model, ligand parameterization, box/boundary conditions, ensemble/thermostat/barostat/time step/constraints, cutoffs/PME, equilibration/production length, replicas, enhanced-sampling CVs, QM/MM boundary, and uncertainty estimation (block averaging/bootstrapping).
* **Cheminformatics/ML (JCIM)**: data sources/versions/curation section, splits (random/scaffold/time), descriptors/architecture, hyperparameters, baselines, OECD applicability domain, and multi-task benchmarks.
* **Benchmarks & errors**: cite reference data and report error stats (MAE, RMSE, max error, mean signed error) with units and sample size `n`.

## Units, Notation, Figures & TOC Graphic
* Pick **one energy unit** consistently across text, tables, and figures (state conversion once if both appear). Use SI/chemistry units via `\SI`/`\qty`/`\si`/`\unit`/`\num` (no `\sisetup`, `\DeclareSIUnit`, or `S` columns) and `\ce{...}` for formulas/ions/reactions (never `\ce` inside `\mathrm`).
* Refer to equations as "eq~\ref{eq:...}" / "eqs~\ref{...}" (not `\cref`, `\autoref`, or `\eqref`), figures as `Figure~\ref{fig:...}`, tables as `Table~\ref{tab:...}`, and `Scheme` / `chart` as `Scheme~\ref{...}`.
* Single-column figures use `width=3.3in`; double-column use `width=\linewidth`. Sans-serif labels >= 4.5 pt (>= 300 dpi color, colorblind-safe, axis quantity + unit, no panel titles). Tables use `booktabs`, units in column headers, no vertical rules. Place floats after first mention and before Conclusions.
* **TOC Graphic (`tocentry`)**: 3.25 in x 1.75 in landscape. Keep `figures/toc_graphic.png` if present; otherwise replace both `figures/toc_graphic.png` paths in `template.tex` with the most representative figure in `figures/` (keep `\IfFileExists` and size options; no caption/label/citation), or leave the placeholder untouched if none fits.

## Citations, Back Matter & SI
* Superscript citations `\cite{key}` directly after word/before punctuation; use `ref~\citenum{key}` in running text (no `\citet`/`\citep`). Cite software/force fields.
* **Data and Software Availability** (mandatory JCIM / ACS Level 2): repository, software versions, availability. **`suppinfo`**: brief non-sentence file descriptions + file types. **`acknowledgement`**: funding, compute, AI-tool disclosure only if stated in inputs. No separate COI or Author Contributions sections. Refer to SI as "Table S2 in the Supporting Information" (no `\ref`).

## Important Rules
* Keep `\documentclass[journal=jctcce,manuscript=article]{achemso}`, preamble packages, `\IfFileExists` guards, fallbacks, `\bibliography{references}` (no `\bibliographystyle`), and `%%%%%%%%% ... %%%%%%%%%` markers unchanged. Do not add `hyperref`, `cleveref`, `natbib`, `cite`, `geometry`, `setspace`, `times`, or `fontenc`.
* Keep the exact author placeholder (`\author{A. Researcher}`, `\email{researcher@example.edu}`, `\affiliation{Department of Chemistry, Example University, City, Country}`); never add ORCID iDs, `\maketitle`, `\thanks`, `\and`, or extra authors.
* Store all figures in `figures/` and always include the `figures/` prefix in `\includegraphics` (e.g., `figures/figure_1.png`).
* Do not add a Related Work section or sections absent from `template.tex`. Escape `%`, `&`, `_`, `#` in text/tables.
