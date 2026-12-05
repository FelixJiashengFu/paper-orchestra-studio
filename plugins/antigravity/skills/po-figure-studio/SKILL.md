---
name: po-figure-studio
description: >
  This skill should be used when the user asks to "plot scientific figures",
  "create a schematic diagram SVG", "draw a concept illustration",
  "revise only part of a figure with a bounding box", or "restore an earlier
  figure version" (科研绘图生成、矢量结构图、概念图、框选局部精修、版本回退).
---

# PaperOrchestra Figure Studio

Use `po_figure_studio`:
- Inspect existing versioned bundles with `list` or wrap an existing plot/script with `ensure_bundle` before revising.
- Prefer `data_code` or `schematic_svg` for quantitative plots and technical schematics; use `concept_image` only for illustrative artwork.
- For partial edits (`revise`), pass normalized `[0, 1]` `bbox` coordinates (`{x,y,w,h}` or `'x,y,w,h'`) so uncircled regions remain intact, and use `restore` if a revision regresses.
