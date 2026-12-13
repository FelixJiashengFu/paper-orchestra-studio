---
name: po-revision-comparison
description: >
  Check manuscript revisions for changed numerical values, units, citations and unresolved reviewer IDs. Use for 修改稿对比、审稿意见核对、数字一致性.
---

# Compare revisions

1. Confirm which passage is the baseline. Use `po_revision_diff` and `po_numeric_changes` on exactly the same two passages. Split long text by named sections, retaining the starting line offsets.
2. Trace changed values, precision and units back to figures, tables or quoted evidence. Number frequencies alone cannot detect a swap or establish equivalence.
3. Pass manuscript text and BibTeX to `po_citation_crosscheck`. Confirm missing keys and duplicate candidates against the source. No online verification is implied.
4. Use `po_review_matrix` with one `ID | text` pair per line in each list. Keep IDs stable, including unanswered points. Review location cues against the revised draft before marking a response complete.
