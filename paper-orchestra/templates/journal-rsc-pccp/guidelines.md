# PCCP (Royal Society of Chemistry) Paper Writing Guidelines

Target venue: **Physical Chemistry Chemical Physics (PCCP)** (RSC), using `pccp-approx.sty` and `rsc.bst` (submitted with both LaTeX source and compiled PDF).

## Scope, Title & Length
* Full papers must show significant new physical-chemistry insight or methodological advance across experiment and theory (avoid routine single-system runs without insight). Use consistent UK or US English.
* **Target length (Full paper)**: no hard limit; aim for ~8–10 two-column pages (~5,000–7,500 main words, 6–10 display items). Move extended data to ESI.
* **Title**: as short as possible, sentence case, general compound terms, `\ce{...}` for formulas, avoid non-standard abbreviations.
* **Abstract**: one paragraph (50–250 words, aim 150–200) inside ABSTRACT markers; key findings + quantitative result + units; no citations, float refs, or equations.

## Structure & Reproducibility
* **Order**: Title/Author/Abstract -> `\esinote{...}` -> `tocentry` -> `\section{Introduction}` (literature context; no Related Work) -> `\section{Computational details}` -> `\section{Results and discussion}` -> `\section{Conclusions}` (1–2 paragraphs on significance/limitations/outlook without repeating abstract) -> Author contributions -> Conflicts of interest -> Data availability -> Acknowledgements -> Notes and references.
* Sentence-case headings, auto-numbered (never number by hand).
* Report only settings present in inputs: software + exact versions + citations; functional/wavefunction method, basis/ECPs/RI, dispersion, solvation, integration grid, SCF/geometry thresholds, periodic k-points/cutoff/PAW; stationary-point imaginary frequency count + value, IRC, thermochemistry T/P/standard state; MD force field/water model/ensemble/thermostat/barostat/time step/cutoffs/PME/replicas/CVs; ML architecture/splits/theory level/held-out errors; benchmarks with consistent error metrics + uncertainties; QM coordinates/energies/frequencies archived in ESI or repository.

## Units, Figures, TOC Entry & ESI
* Pick **one energy unit** (`kJ mol^{-1}` or `kcal mol^{-1}`, or `eV` for band gaps/surfaces) consistently; state conversion once if needed. Use `\SI`/`\qty`/`\si`/`\unit`/`\num`/`\SIrange` (no `S` columns or `\sisetup`), `\ce{...}` v4, and `eqn~(\ref{...})` for equations.
* Single-column figures (`figure`, `width=\linewidth`, 8.3 cm print) or double-column (`figure*`, `width=\textwidth`, 17.1 cm print): 6–8 pt sans-serif labels, >= 0.5 pt lines, >= 600 dpi TIFF target, colorblind-safe, axis quantity + unit, no panel titles. Tables use `booktabs` with `\caption` **above** `tabular` and units in headers.
* **TOC entry (`tocentry`)**: 8 cm x 4 cm graphic + 1–2 sentence `TOC TEXT` (**<= 250 chars incl. spaces**, no citations/figure refs). Keep `figures/toc_graphic.png` if present, else replace both occurrences in `template.tex` with the best representative figure in `figures/` (keep `\IfFileExists` and `width=8cm,height=4cm,keepaspectratio`), or leave the placeholder unchanged if none fits.
* **ESI footnote (`\esinote{...}`)**: one sentence listing actual deferred items (or `"To be completed by the authors."` if none); cite in text as `(Table S1, ESI†)` (no `\ref`).

## Citations & Back Matter
* Keep `\bibliographystyle{rsc}` and `\bibliography{references}`. Put `\cite{key}` directly after word/punctuation; use `ref.~\citenum{key}` in text (no `\citet`/`\citep`).
* **Conflicts of interest**: mandatory (`"There are no conflicts to declare."` if stated). **Data availability**: mandatory (give persistent repository URL or ESI, and code URL/release; `"upon request"` is discouraged). **Author contributions** & **Acknowledgements** (brief; AI disclosure if used): state only input facts, else `"To be completed by the authors."`.

## Important Rules
* Keep `\documentclass[10pt,a4paper,twoside,twocolumn]{article}`, `\usepackage{pccp-approx}`, `\IfFileExists` guards, fallbacks, `\bibliographystyle{rsc}`, and `\bibliography{references}` unchanged. Never add `hyperref`, `cleveref`, `cite`, `natbib`, `geometry`, `fontenc`, `times`, `caption`, `titlesec`, `sectsty`, `fancyhdr`, or `multicol`, and do not edit `pccp-approx.sty` or `rsc.bst`.
* Store all figures under `figures/` and always include the `figures/` prefix in `\includegraphics` (e.g., `figures/figure_1.png`).
* Keep the exact `A. Researcher` author/affiliation/email block; never add `\thanks`, `\and`, ORCID iDs, or invented authors/DOIs/grants.
* Keep all `%%%%%%%%% ... %%%%%%%%%` markers, `\maketitle`, `abstract`, `\esinote`, `tocentry`, four back-matter sections, and no Related Work section. Escape `%`, `&`, `_`, `#`.
