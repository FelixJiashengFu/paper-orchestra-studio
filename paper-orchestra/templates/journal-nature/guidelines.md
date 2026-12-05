# Nature Article Paper Writing Guidelines

## Venue Fit and Readership
* *Nature* requires a broad conceptual advance of interest across scientific disciplines. Keep title, summary paragraph, and Introduction accessible to non-specialists, defining abbreviations at first use in both the summary paragraph and main text.
* Single-anonymized review unless double-blind is explicitly requested.

## Length and Display Items
* **Title**: at most 75 characters (~15 words), declarative, sentence case, no punctuation/colons/puns, no citations or undefined acronyms.
* **Abstract (Summary Paragraph)**: one unreferenced paragraph <= **200 words** (no `\cite`, no displayed equations): 1–2 sentences basic intro, 2–3 sentences background, 1 sentence gap, 1 sentence main finding ("Here we show..."), 2–3 sentences quantitative results, 1–2 sentences broader context.
* **Main text**: typically 2,500–3,500 words (up to ~5,000) across Introduction, Results, and Discussion, with **4–6 main display items**. Extended details belong in Extended Data or SI (never invent nonexistent SI).

## Structure, Figures, and Back Matter
* Unnumbered `\section*` headings; refer to sections by name ("see Methods"), never `\ref`.
* **Introduction**: concise, no subheadings, includes literature context (no separate Related Work).
* **Results**: `\subsection*` headings stating findings (not experiment names), backed by quantitative evidence and figures/tables cited in numerical order.
* **Discussion**: concise (1–4 paragraphs), no subheadings, no separate Conclusions or Limitations section.
* **Methods**: bold `\subsection*` headings including `Statistics and reproducibility`.
* Cite figures as `Fig.~\ref{fig:x}` ("Figure" at sentence start) and panels as `Fig. 1a`. Open every figure/table legend with `\caption{\textbf{Title sentence.} ...}` (<= 350 words explaining panels, `n`, and error bars). Final figures must be real data plots or redrawn vector/code graphics, never unedited generative-AI illustrations.
* **Data availability**, **Code availability**, and **Competing interests** are mandatory. Disclose actual generative-AI prose assistance in two concise sentences in Methods only if confirmed by input materials.

## Important Rules
* Keep `\documentclass[12pt,a4paper]{article}` and the entire preamble unchanged; do not add `natbib`, `hyperref`, `cleveref`, `caption`, `subcaption`, `titlesec`, or switch to `nature.cls`.
* Store all figures under `figures/` and always use the `figures/` prefix in `\includegraphics`.
* Keep the author placeholder (`A. Researcher\textsuperscript{1,$\ast$}`, affiliation, e-mail) verbatim; never invent authors, grants, DOIs, or data.
* Keep exact section order (Introduction, Results, Discussion, Methods) and back-matter order (Data availability, Code availability, References, Acknowledgements, Author contributions, Competing interests, Additional information), preserving all `%%%%%%%%% ... %%%%%%%%%` markers.
* Do not add Related Work, Conclusions, TOC graphic, or graphical abstract.
