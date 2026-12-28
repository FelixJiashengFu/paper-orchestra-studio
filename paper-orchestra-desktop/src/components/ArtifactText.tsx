import { useEffect, useState } from "react";
import { api } from "../api";
import { watchArtifact, type ArtifactRead } from "../artifactReads";

/** Never render the old file under a new filename, even before effects run. */
export function useArtifactText(dir: string | undefined, file: string | undefined, revision: number, live = false) {
  const [retryId, setRetryId] = useState(0);
  const [result, setResult] = useState<ArtifactRead & { key: string }>();
  const key = JSON.stringify([dir, file, revision, retryId]);
  useEffect(() => {
    if (!dir || !file) {
      setResult(undefined);
      return;
    }
    return watchArtifact(
      () => api.readRunTextArtifact(dir, file),
      (next) => setResult({ ...next, key }),
      live ? 10_000 : 0,
    );
  }, [dir, file, key, live]);
  const current = result?.key === key ? result : undefined;
  return { ...current, file, loading: !!dir && !!file && !current, retry: () => setRetryId((id) => id + 1) };
}

export function ArtifactStatus({ source }: { source: ReturnType<typeof useArtifactText> }) {
  if (source.loading) return <div className="av-sub-empty" role="status">正在读取 {source.file}…</div>;
  if (!source.error) return null;
  return (
    <div className="callout callout-warn" role="alert">
      <div className="callout-title">未能读取 {source.file}</div>
      <details><summary>错误详情</summary>{source.error}</details>
      <button className="btn btn-sm" type="button" onClick={source.retry}>重试</button>
    </div>
  );
}
