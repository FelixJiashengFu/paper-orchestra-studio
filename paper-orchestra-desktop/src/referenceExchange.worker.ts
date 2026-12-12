import { exportReferences, previewReferences, type ExchangeRequest } from "./referenceExchange";

// Parse in an isolated, short-lived worker. File input never enters the URL resolver.
self.onmessage = async ({ data }: MessageEvent<ExchangeRequest>) => {
  try {
    if (data.action === "export") {
      self.postMessage({ result: exportReferences(data.items, data.format) });
      return;
    }
    const { file, existing } = data;
    if (file.size > 2 * 1024 * 1024) throw new Error("每批最多 2 MiB，请分批导入。");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    self.postMessage({ result: previewReferences(text, extension, existing) });
  } catch (error) {
    self.postMessage({ error: String(error).slice(0, 240) });
  }
};
