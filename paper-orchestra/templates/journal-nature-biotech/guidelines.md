# Nature Biotechnology Paper Writing Guidelines

## Venue Fit and Readership
* *Nature Biotechnology* emphasizes **biotechnology significance**: enabling capability, engineering depth, platform utility, translational relevance, or community-scale resource value.
* Clarify whether the manuscript is an **Article** (engineered platform + multi-claim biological validation) or **Resource** (reusable dataset/atlas/tool), and why it matters to biotechnology, bioengineering, or medicine.

## Length and Display Items
* **Title**: at most 15 words, declarative, no punctuation/colons/puns, no "novel" or "first".
* **Abstract**: one unreferenced paragraph <= **150 words** (no `\cite`, no displayed equations) summarizing bottleneck, engineered system/resource, quantitative validation metrics, and translational/community significance.
* **Main text**: typically ~3,000–4,500 words across Introduction, Results, and Discussion, with **4–6 main display items** (~60 references). Core methods belong in `Methods` (no Supplementary Methods).

## Structure, Figures, and Back Matter
* Unnumbered `\section*` headings; refer to sections by name ("see Methods"), never `\ref`.
* **Introduction**: concise, no subheadings, embeds literature and engineering context (no Related Work section).
* **Results**: `\subsection*` headings stating findings (system design -> orthogonal validation & benchmarks -> robustness/scalability -> translational/biological application).
* **Discussion**: concise, no subheadings, no separate Conclusions or Limitations section; covers translational path, scalability, constraints, and honest limitations.
* **Methods**: reproducible experimental, bioengineering, and computational details under bold `\subsection*` headings, including `Statistics and reproducibility`.
* Cite as `Fig.~\ref{fig:x}` / `Fig. 1a`. Open every caption with `\caption{\textbf{Brief title sentence.} ...}` (<= 350 words, defining `n` and error bars). Never submit unedited generative-AI artwork as final figures.
* **Competing interests** (especially patents/equity/commercial ties), **Data availability**, and **Code availability** are mandatory.

## Important Rules
* Keep `\documentclass[12pt,a4paper]{article}` and the entire preamble unchanged; do not add `natbib`, `hyperref`, `cleveref`, `caption`, `subcaption`, `titlesec`, or switch to `nature.cls`.
* Store all figures under `figures/` and always use the `figures/` prefix in `\includegraphics`.
* Keep the author placeholder (`A. Researcher\textsuperscript{1,$\ast$}`, affiliation, e-mail) verbatim; never fabricate names, patents, grants, DOIs, versions, or validation data.
* Keep exact section order (Introduction, Results, Discussion, Methods) and back-matter order (Data availability, Code availability, References, Acknowledgements, Author contributions, Competing interests, Additional information), keeping all `%%%%%%%%% ... %%%%%%%%%` markers.
* Do not add Related Work, Conclusions, TOC graphic, or graphical abstract.
