---
name: po-research-bundle
description: >
  Prepare a local BagIt 1.0 ZIP of explicitly selected research files, pin their
  SHA-256 manifest, or verify a Studio research ZIP (科研数据包、复现材料、
  交付前校验、文件完整性、归档清单).
---

# Review a research handoff

Use `po_research_bundle` for a local integrity-checked archive. It never submits,
publishes, runs code or downloads dependencies. Use a venue-specific submission
tool if a publisher requests its own ZIP layout.

1. Select only the files in scope, e.g. a README, analysis script, source table,
   and figure. Use paths relative to one `run_dir`, with forward slashes. Never
   sweep the whole run. Omit private logs, credentials and restricted datasets.
2. Call `action="preview"` with `run_dir` and `files`. Summarize selected files,
   total bytes and any missing context for reproduction. Flag human review of
   content, metadata, consent and licenses before sharing. No ZIP is created.
3. When asked to package, call `action="create"` using the same selections,
   a new `bundle_path` ending in .zip, and the preview's `manifestSha256` as
   `expected_manifest_sha256`. If the pin does not match, review changes and
   preview again. Do not silently discard the pin or overwrite an old archive.
4. For a received archive use `action="verify"` with `bundle_path`. If available,
   supply the pin received via a trusted separate channel. Verification streams
   the ZIP and checks both manifests without extracting or executing any file.
   Report `valid`, `issues`, file count, payload bytes and the manifest digest.
   A pass does not establish authorship, anonymity or scientific reproducibility.
