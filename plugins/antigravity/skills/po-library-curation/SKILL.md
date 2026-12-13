---
name: po-library-curation
description: >
  Find duplicate bibliography candidates, map recurring terms and prioritize unread papers with local evidence. Use for 文献去重、主题共现、阅读清单.
---

# Curate a local literature collection

1. Preserve the requested folder filter across `po_library_audit`, `po_library_network` and `po_reading_queue`. Report `scanned` and `truncated`.
2. Review DOI and title matches separately. Different editions, preprints and published records may be related without being interchangeable. Never merge or delete automatically.
3. Name the co-occurring terms and list their source IDs. Title/tag connections are not citation evidence. For actual citation links use `po_citation_trail` only when external DOI lookup is intended.
4. Build a reading queue tied to a clear question. Report the matched terms, recorded PDF path status and ranking rule. Use a separate source check for the actual text.
