import { FileImage } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ProjectFigure } from "../types";
import { useImagePreview } from "./useImagePreview";

/** Load only nearby attachments. Editing a caption or adding a sibling keeps the existing preview. */
export function FigureThumbnail({ figure }: { figure: ProjectFigure }) {
  const host = useRef<HTMLDivElement>(null);
  const [nearby, setNearby] = useState(false);
  const pdf = figure.fileName.toLowerCase().endsWith(".pdf");
  useEffect(() => {
    if (!host.current || pdf) return;
    if (typeof IntersectionObserver === "undefined") {
      setNearby(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setNearby(entry.isIntersecting), {
      rootMargin: "240px 0px",
    });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, [pdf]);
  const image = useImagePreview(nearby && !pdf ? figure.sourcePath : undefined);

  return (
    <div className="figure-preview" ref={host}>
      {image.url ? (
        <img src={image.url} alt={figure.caption || figure.fileName} decoding="async" onError={image.decodeFailed} />
      ) : (
        <div className="ws-fig-placeholder">
          <FileImage size={24} strokeWidth={1.5} aria-hidden="true" />
          {image.error ? <>
            <span title={image.error}>无法预览，请检查原图位置。</span>
            <button type="button" className="btn btn-sm" onClick={image.retry}>重试</button>
          </> : <span>{figure.fileName}</span>}
        </div>
      )}
    </div>
  );
}
