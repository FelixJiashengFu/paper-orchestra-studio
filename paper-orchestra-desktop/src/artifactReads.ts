import type { RunArtifactsSummary } from "./types";

/** Only the visible pane needs its text. Figure counts come from the summary. */
export function artifactPaths(tab: string, summary: RunArtifactsSummary | null, tex: string, running: boolean) {
  if (!summary) return {};
  switch (tab) {
    case "latex":
      return { file: tex && summary.latexFiles.includes(tex) ? `latex_writeup/${tex}` : undefined };
    case "outline":
      return { file: summary.hasOutline ? "outline.json" : undefined };
    case "citations":
      return { file: summary.hasCitationMap ? "literature_agent_output/citation_map.json" : undefined };
    case "figures":
      return { file: summary.hasPlottingResults ? "plotting_results.json" : undefined };
    case "audit":
      return { file: summary.hasCitationAudit ? "citation_audit.json" : undefined };
    case "usage":
      return { file: summary.hasUsageReport || running ? "usage_report.json" : undefined };
    case "refinement":
      return {
        file: summary.hasContentWorklog ? "content_refinement_workdir/content_refinement_worklog.json" : undefined,
        second: summary.hasFormatWorklog ? "content_refinement_workdir/format_refinement_worklog.json" : undefined,
      };
    default:
      return {};
  }
}

export interface ArtifactRead {
  text?: string;
  error?: string;
}

/** Schedule the next live snapshot only after the current one has settled. */
export function watchArtifact(
  read: () => Promise<string>, publish: (result: ArtifactRead) => void, pollMs = 0,
) {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  async function refresh() {
    let result: ArtifactRead;
    try {
      result = { text: await read() };
    } catch (error) {
      result = { error: String(error) || "读取失败" };
    }
    if (cancelled) return;
    publish(result);
    if (pollMs && !cancelled) timer = setTimeout(refresh, pollMs);
  }
  void refresh();
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}
