---
name: po-table-quality
description: >
  Inspect delimited research data for missing entries, malformed rows, duplicates and descriptive summaries. Use for CSV 或 TSV 体检、缺失值、重复数据检查.
---

# Validate a data table before analysis

Use `po_table_profile` with a header and a bounded, non-sensitive CSV or TSV excerpt. If a dialect is known, specify `delimiter`. Check that parsed column names and row counts match the source.

Report excluded records and missing markers before interpreting a mean or median. Mixed numeric/text columns need separate handling. Confirm units, rounding, independence and whether repeated rows represent intentional replicates. Never drop records, impute values, or infer statistical significance from these summaries.

Recommend a next check tied to the research question. Leave the original table intact.
