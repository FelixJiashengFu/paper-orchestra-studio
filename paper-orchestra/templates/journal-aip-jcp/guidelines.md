# The Journal of Chemical Physics (JCP) Paper Writing Guidelines

Target venue: **The Journal of Chemical Physics** (AIP Publishing, REVTeX 4.2 `reprint`).

## Scope & Length
* Publishes chemical physics and physical chemistry with broad subfield significance (new methods, new physical insight, or decisive benchmarks—not numbers alone).
* **Article**: no hard limit; aim for ~8–12 two-column pages (move long derivations, coordinates, and convergence tests to supplementary material). Communication <= 3,500 words; Note <= 2 pages; Comment/Response <= 2 pages. No Perspectives/Reviews.
* **Title**: title case, specific (system + method/finding), no citations or undefined acronyms, avoid "novel"/"first".
* **Abstract**: one paragraph <= 250 words staying before `\maketitle`, stating problem, method/level of theory, quantitative results + units, and significance. No displayed equations, footnotes, or `\cite`.

## Structure & Reproducibility
* **Section order**: Introduction (includes literature context; no Related Work) -> Theory (optional; delete with markers if unused) -> Computational Methods -> Results and Discussion -> Conclusions -> Supplementary Material -> Acknowledgments -> Author Declarations (Conflict of Interest; Author Contributions) -> Data Availability -> optional Appendix -> References.
* Write `\section{...}` in normal Title Case (REVTeX formats Roman numerals/caps). If creating subsections, create at least two.
* Report only settings present in provided materials: software + exact versions + citations; electronic-structure level/basis/dispersion/grid/relativistic/local-correlation/CBS/counterpoise; SCF/opt convergence & imaginary frequency/IRC checks; thermochemistry T/P/scaling; implicit/explicit solvation; periodic cutoffs/k-points/PAW; MD force field/ensemble/thermostat/barostat/time step/replicas/enhanced sampling/WHAM/MBAR/TI; ML potentials (training data theory level, splits, architecture, cutoff, held-out E/F errors); benchmarks with error metrics + uncertainty; and **new PES archives** (`PES.tar`, compiler version, example I/O) only if really present in inputs.

## Math, Units, Figures & Tables
* Refer to equations as `Eq.~\eqref{eq:...}` / `Eqs.~(1) and (2)`; bold vectors `\bm{r}`; upright descriptive subscripts (`E_{\mathrm{TS}}`).
* Choose kcal/mol or kJ/mol consistently across text/tables/figures. Use `\SI`/`\qty`/`\si`/`\unit`/`\num` and `\ce{...}` (`\NoCaseChange{\ce{...}}` inside headings).
* Cite figures as `Fig.~\ref{fig:...}` / `Fig. 2(a)` and tables as `Table~\ref{tab:...}`. Place floats after first citing paragraph and before Conclusions. Sans-serif labels >= 8 pt, >= 0.5 pt lines, 300–600 dpi, colorblind-safe + grayscale-distinguishable. Do not load `subcaption`.
* Tables use `ruledtabular` or `booktabs` (never both, no vertical rules, no `S` columns), caption above body, units in headers.
* **No TOC graphic / graphical abstract / highlights**: Fig. 1 serves as AIP's optional highlight image—make Fig. 1 the most representative existing figure.

## References, SI & Back Matter
* Keep `\bibliography{references}` (`aipnum4-2.bst` auto-selected). Put `\cite{key}` right after word/punctuation; never use superscripts as nouns (use `Ref.~\onlinecite{key}` or name authors). Never use `\footnote`.
* **Supplementary Material**: list only materials actually present; delete the section (with markers) if none exist. Refer in text only as "see the supplementary material".
* **Conflict of Interest**: mandatory ("The author has no conflicts to disclose." if stated, else "To be completed by the authors.").
* **Author Contributions**: CRediT format for `A. Researcher` with degree in parentheses only for supported roles, else "To be completed by the authors.".
* **Data Availability**: use AIP's exact applicable sentence from materials/repository DOI/theoretical status, or "To be completed by the authors.".

## Important Rules
* Keep `\documentclass[aip,jcp,reprint,amsmath,amssymb]{revtex4-2}` (only `reprint` -> `preprint` if review copy requested) and all preamble lines/fallbacks unchanged. Never load `geometry`, `caption`, `subcaption`, `natbib`, `cite`, `hyperref`, `cleveref`, or font packages.
* Store all figures under `figures/` and always use the `figures/` prefix in `\includegraphics` (e.g., `figures/fig1.png`).
* Keep the exact author placeholder (`\author{A. Researcher}`, `\email[Author to whom correspondence should be addressed: ]{researcher@example.edu}`, `\affiliation{Department of Chemistry, Example University, City, Country}`); no extra authors or ORCID IDs.
* Keep the abstract (<= 250 words, no citations) before `\maketitle`, no Related Work section, no `\footnote`, no TOC/graphical abstract, and preserve all `%%%%%%%%% ... %%%%%%%%%` markers and AIP back-matter order.
