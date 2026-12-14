// A single worker serves the visible blocks in an article. Closing the last
// block also releases the syntax grammars and the WASM heap.
let worker: Worker | undefined;
let serial = 0,
  users = 0;
let unsupported = false;
const pending = new Map<
  number,
  { done: (html: string) => void; fallback: () => void }
>();

function getWorker() {
  if (unsupported) return;
  if (worker) return worker;
  try {
    const instance = new Worker(
      new URL("./highlight.worker.ts", import.meta.url),
      { type: "module" },
    );
    instance.onmessage = ({ data }: { data: { id: number; html: string } }) => {
      const job = pending.get(data.id);
      pending.delete(data.id);
      job?.done(data.html);
    };
    instance.onerror = () => {
      if (worker !== instance) return;
      unsupported = true;
      instance.terminate();
      worker = undefined;
      pending.forEach((job) => job.fallback());
      pending.clear();
    };
    worker = instance;
    return worker;
  } catch {
    unsupported = true;
  }
}

export function requestHighlight(
  code: string,
  language: string,
  done: (html: string) => void,
) {
  const id = ++serial;
  let active = true;
  users++;
  const fallback = () =>
    void import("./highlight")
      .then((module) => (active ? module.highlight(code, language) : ""))
      .then((html) => {
        if (active) done(html);
      })
      .catch(() => {
        /* Keep the accessible plain text. */
      });
  const service = getWorker();
  if (service) {
    pending.set(id, { done, fallback });
    service.postMessage({ id, code, language });
  } else fallback();
  return () => {
    active = false;
    pending.delete(id);
    if (--users === 0) {
      worker?.terminate();
      worker = undefined;
    }
  };
}
