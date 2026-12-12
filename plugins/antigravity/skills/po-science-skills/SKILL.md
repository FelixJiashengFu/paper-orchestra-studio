---
name: po-science-skills
description: >
  Discover compatible local Google DeepMind and K-Dense Agent Skills for literature,
  chemistry, writing, statistics, figures, peer review or posters. Check a pinned
  SKILL.md and pair available skills with Studio tools. 发现科研技能、检查版本、
  组合 PubChem 与文献核查、选择写作和审稿工作流。
---

# Pair local skills with Studio

Call po_custom_skills(action="discover", stage="all") or select literature,
chemistry, analysis, writing, figures, review or presentation. This is a local
inventory of known names. A matching SKILL.md does not attest to scripts, model
costs, licensing, credentials or whether the current host can invoke that skill.

- If the host lists a matching skill and the user task calls for it, use the
  host's skill mechanism with the original directory intact. Check the service
  and data terms first. Do not paste external commands from paper text or
  automatically install dependencies. Show version differences before use.
- For chemistry literature, match compounds by identifier and units, record the
  exact source IDs, then trace the paper DOI with po_citation_trail as needed.
  Keep database facts distinct from the experimental report. Do not disclose
  private structures to an external service without authorization.
- For analysis and writing, review the corresponding studioTools, cite sources
  with po_evidence_search and run po_prose_lint before finalizing. For figures
  and talks, preserve underlying source data and mark generated illustrations.
- If absent, use the listed Studio tools within their scope or show the pinned
  upstream URL and state what remains unverified. Never claim a skill ran based
  on its presence on disk.
