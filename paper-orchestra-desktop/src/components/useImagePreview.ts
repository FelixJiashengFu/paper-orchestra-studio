import { useEffect, useState } from "react";
import { api, guessImageMime } from "../api";

/** One object URL per displayed file. Do not show an old bitmap under a new version label. */
export function useImagePreview(path?: string, version = "") {
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<{ key: string; url?: string; error?: string }>();
  const key = JSON.stringify([path, version, attempt]);
  useEffect(() => {
    setPreview(undefined);
    if (!path) return;
    let cancelled = false;
    let url: string | undefined;
    api.readFileBytes(path).then((bytes) => {
      if (cancelled) return;
      url = URL.createObjectURL(new Blob([bytes], { type: guessImageMime(path) }));
      setPreview({ key, url });
    }).catch((error) => {
      if (!cancelled) setPreview({ key, error: String(error) });
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, key]);

  const current = preview?.key === key ? preview : undefined;
  return {
    url: current?.url,
    error: current?.error,
    retry: () => setAttempt((n) => n + 1),
    decodeFailed: () => setPreview((old) => old?.key === key ? { key, error: "无法解码图片。" } : old),
  };
}
