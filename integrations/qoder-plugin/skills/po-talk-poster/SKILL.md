---
name: po-talk-poster
description: >
  This skill should be used when the user asks to "make slides from my
  paper", "prepare a conference talk", "write a speaker script",
  "rehearse Q&A", "make a poster", or "write a plain-language summary"
  (论文转幻灯片、会议报告、演讲稿、答辩问答预演、学术海报、通俗摘要与宣传稿).
---

# PaperOrchestra Talk, Poster & Outreach

1. **Gather source & constraints**: Read `outline.json`, main `.tex`, and figure bundles via `po_inspect_run` and `po_figure_studio(action='list')`. Confirm talk slot length, audience, and venue format (talk/spotlight/poster size) before drafting.
2. **Slides**: Target ~1 slide/minute following the spine: title, problem & stakes, gap, key idea in one picture, method (2–3 slides), main result, supporting results, limitations, takeaway. Use one full-sentence claim title per slide and at most 4 short lines or one figure. Request simplified variants via `po_figure_studio` rather than shrinking dense paper plots; compile Beamer (`aspectratio=169`) or export Markdown.
3. **Speaker script**: 90–130 spoken words per slide, timed against the slot, marking two skippable slides if short on time.
4. **Q&A rehearsal**: 12 questions (clarifying, sceptical, hostile) answered strictly from the manuscript with section/figure citations; list unanswerable questions as open with an honest suggested reply.
5. **Poster**: Title band + 3 columns left-to-right (default A0 portrait or 48x36 in landscape), central main figure >= 1/3 area, under 600 words, QR placeholder; compile `tikzposter`/`beamerposter` plus plain-text sheet.
6. **Outreach**: 150-word plain-language summary, 3-post thread, and 1-paragraph lab blurb; never overstate claims beyond the abstract.

All numbers on slides/posters must match the manuscript verbatim; add no uncited baselines or results.
