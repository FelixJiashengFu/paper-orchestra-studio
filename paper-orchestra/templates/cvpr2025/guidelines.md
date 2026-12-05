# CVPR 2025 Paper Writing Guidelines

## Language & Anonymity
* Manuscripts must be in English. CVPR is **double-blind**: omit real author names, affiliations, grant IDs, and identifying URLs (GitHub links must be anonymous).
* Treat your own prior work in the third person ("Smith et al. showed..." rather than "We showed..."). Cite anonymized concurrent submissions in supplementary material if needed.

## Paper Length
* Strict limit of **8 pages** excluding the references section (references are unlimited). Do not alter margins or formatting.

## Cross-References, Equations, and Plots
* Number displayed equations with `equation` and `\label{eq:...}`.
* Use `\cref{...}` (or `\Cref{...}` at sentence start) for figures, tables, equations, and sections.
* Use `\centering` (not `\begin{center}`) inside floats, keep fonts legible in print, and never rely solely on color (e.g. red vs. green lines) to distinguish series.

## Important Rules
* Keep `\usepackage[capitalize]{cleveref}` (do not misspell as `cleverref`) and all existing template packages unchanged.
* Store all figures in `figures/` and always include the `figures/` prefix in `\includegraphics` (e.g., `figures/figure_1.png`).
* Always use the exact author placeholder: `Ambitious AI Researcher, AI Research Institute, 123 AI Avenue, ML City, researcher@institute.ai`.
