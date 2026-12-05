# npj Computational Materials Paper Writing Guidelines

Target venue: **npj Computational Materials** (Springer Nature, npj Series; single-column referee PDF approximating initial submission).

## Scope & Length
* Covers computational materials design/understanding, experimental+computational studies, high-throughput screening, ML/AI for materials, and modeling theory/methods. Explain why results matter for materials (molecular quantum chemistry fits only when tied to materials properties/catalysis/batteries/porous frameworks/2D/polymers).
* **Article**: title <= **15 words** (sentence case, no punctuation/colons/puns/citations/"novel"/"first"); abstract <= **150 words** (one paragraph, no citations/equations); <= ~60 references; figure legends <= 350 words. Target ~4,000–6,000 main words and 4–6 display items (~12–20 PDF pages); put convergence tests and extra tables/structures in SI.

## Structure & Reproducibility
* Unnumbered `\section*` headings; refer to sections by name ("see Methods"), never `\ref`.
* **Order**: Introduction (no subheadings, embeds literature context; no Related Work and no outline paragraph) -> Results (`\subsection*` finding headings, numeric figure/table order) -> Discussion (1–4 paragraphs, no subheadings, no separate Conclusions or Limitations) -> Methods (bold `\subsection*` headings; **no Supplementary Methods permitted**) -> Data availability -> Code availability -> References -> Acknowledgements -> Author contributions -> Competing interests -> Additional information.
* Report only settings present in provided materials: software + exact versions; DFT functional/Hubbard U/hybrid fraction/basis/cutoff/PAW/dispersion/spin/SOC; periodic k-points/smearing/supercell/slab vacuum/dipole/defect corrections; molecular CBS/frequencies/IRC; solvation/CHE electrode; thermodynamics (ZPE/harmonic/reference states); MD force field/ensemble/barostat/time step/replicas/enhanced sampling; ML (dataset level/size, leakage-free split by composition or family, architecture/cutoff/hyperparameters, held-out E/F/stress errors); benchmarks + `n` + error-bar definitions.

## Equations, Units, Figures & Back Matter
* Equations: `Eq.~(\ref{eq:...})`, bold vectors `\mathbf{r}`, upright subscripts (`E_{\mathrm{f}}`).
* Choose one energy unit consistently; write quantities with `\SI`/`\qty`/`\si`/`\unit` and formulas with `\ce{...}`. Separate thousands with commas in prose (`1,200`, not `\num{1200}`).
* Figures (`[htbp]`, `width=0.8\linewidth` single / `width=\linewidth` multi-panel; sans-serif ~8 pt, >= 1 pt lines, >= 300 dpi RGB, colorblind-safe, no `subcaption`): cite as `Fig.~\ref{fig:x}` / `Fig. 2a`; open every caption with `\caption{\textbf{Brief title sentence.} ...}` (<= 350 words, defining symbols and keeping caption inside `figure`). Tables use `booktabs`, caption above, units in headers, `n`/error definitions in legend.
* **No TOC graphic, graphical abstract, or highlights**: cite the most representative existing figure as Fig. 1.
* Keep `\bibliographystyle{naturemag}` and `\bibliography{references}` (`\cite{key}` directly after word/punctuation; never use superscripts as nouns or footnotes).
* Refer to SI as "Supplementary Fig. 1" / "Supplementary Table 1"; if no SI exists in inputs, remove the SI sentence in "Additional information".
* **Back matter**: **Data availability**, **Code availability**, **Author contributions** (by initials, e.g., `"A.R. conceived..."`), and **Competing interests** are mandatory; write `"To be completed by the authors."` wherever inputs omit facts.

## Important Rules
* Keep `\documentclass[12pt,a4paper]{article}` and the whole preamble/fallbacks unchanged. Never add `natbib`, `hyperref`, `cleveref`, `caption`, `subcaption`, `titlesec`, `geometry`, font packages, or `nature.cls`.
* Store all figures under `figures/` and always include the `figures/` prefix in `\includegraphics` (e.g., `figures/fig1.png`).
* Keep the exact author placeholder (`\author{A. Researcher\textsuperscript{1,$\ast$}}`, affiliation, `researcher@example.edu`, and correspondence line); no extra authors or ORCID IDs.
* Keep title <= 15 words (no punctuation), abstract <= 150 words (no citations), no Related Work/Conclusions/Limitations/TOC/graphical abstract, exact section/back-matter order, and all `%%%%%%%%% ... %%%%%%%%%` markers.
