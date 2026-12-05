# Nature Methods Paper Writing Guidelines

## Venue Fit and Readership
* *Nature Methods* prioritizes **enabling power**: a new assay, computational method, algorithm, platform, or community resource solving a real bottleneck for biologists/researchers.
* Write for broad method adopters; make five pillars clear in Results: (1) technical advance, (2) systematic fair benchmarking, (3) protocol/software reproducibility, (4) general utility beyond one showcase, and (5) compelling application.

## Length and Display Items
* **Title**: at most 15 words, declarative, no punctuation/colons/puns, no "novel" or "first".
* **Abstract**: one unreferenced paragraph <= **150 words** (no `\cite`, no displayed equations) covering gap, method principle, quantitative benchmark gains with units/bounds, and scientific utility.
* **Main text**: typically ~3,000–4,500 words across Introduction, Results, and Discussion, with **4–6 main display items** (~60–70 references). Keep all core methods in `Methods` (no Supplementary Methods).

## Structure, Figures, and Back Matter
* Unnumbered `\section*` headings; refer to sections by name ("see Methods"), never `\ref`.
* **Introduction**: concise, no subheadings, embeds literature and baseline context (no Related Work section).
* **Results**: `\subsection*` headings stating findings (design -> benchmarks -> robustness -> real-world application).
* **Discussion**: concise, no subheadings, no separate Conclusions or Limitations section; covers scope, failure modes, and trade-offs.
* **Methods**: step-by-step reproducible details under bold `\subsection*` headings (versions, hyperparameters, leakage-safe splits, baseline settings, `Statistics and reproducibility`).
* Cite as `Fig.~\ref{fig:x}` / `Fig. 1a`. Open every caption with `\caption{\textbf{Brief title sentence.} ...}` (<= 350 words, defining `n` and error bars). Never use unedited generative-AI artwork for final figures.
* **Code availability** and **Data availability** are critical.

## Important Rules
* Keep `\documentclass[12pt,a4paper]{article}` and the entire preamble unchanged; do not add `natbib`, `hyperref`, `cleveref`, `caption`, `subcaption`, `titlesec`, or switch to `nature.cls`.
* Store all figures under `figures/` and always use the `figures/` prefix in `\includegraphics`.
* Keep the author placeholder (`A. Researcher\textsuperscript{1,$\ast$}`, affiliation, e-mail) verbatim; never fabricate names, grants, DOIs, versions, or numbers.
* Keep exact section order (Introduction, Results, Discussion, Methods) and back-matter order (Data availability, Code availability, References, Acknowledgements, Author contributions, Competing interests, Additional information), keeping all `%%%%%%%%% ... %%%%%%%%%` markers.
* Do not add Related Work, Conclusions, TOC graphic, or graphical abstract.
