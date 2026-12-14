import { highlight } from "./highlight";
self.onmessage = async ({
  data,
}: MessageEvent<{ id: number; code: string; language: string }>) => {
  const { id, code, language } = data;
  try {
    self.postMessage({ id, html: await highlight(code, language) });
  } catch {
    self.postMessage({ id, html: "" });
  }
};
