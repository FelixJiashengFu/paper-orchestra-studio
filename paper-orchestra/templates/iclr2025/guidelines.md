# ICLR 2025 Paper Writing Guidelines

## General Setup & Anonymity
* Use `\documentclass{article}` with `\usepackage{iclr2025_conference,times}`, `hyperref`, `url`, and optional `\input{math_commands.tex}` (`iclr2025_conference.sty` / `.bst`).
* ICLR is **double-blind**: omit real author names/affiliations, cite prior work in the third person, and do not reference any arXiv preprint version.

## Paper Length & Structure
* **Main Text:** strict upper limit of **10 pages**; references are unlimited. Optional **Ethics Statement** and **Reproducibility Statement** (max 1 page each, before references) and Acknowledgments do not count toward the limit.
* **Abstract:** single paragraph.
* **Captions:** lower case (except first word and proper nouns); place captions below figures and above tables.

## Citations & Math Notation
* Use `natbib` (`\citet{...}` for narrative, `\citep{...}` for parenthetical) with `\bibliographystyle{iclr2025_conference}` and `\bibliography{references}`.
* Follow `math_commands.tex` notation (italics for variables, Roman for random variables, blackboard bold for sets).

## Important Rules
* Do not alter text-area dimensions or font sizes, and do not reference line numbers in prose.
* Place appendices after references using `\appendix`.
* Store all figures in `figures/` and always include the `figures/` prefix in `\includegraphics` (e.g., `figures/figure_1.pdf`).
* Always use the author placeholder: `Ambitious AI Researcher, AI Research Institute, 123 AI Avenue, ML City, researcher@institute.ai`.
