// A fling can pass many blocks before the first grammar has even loaded.
// Share one observer and start work only for blocks still near the viewport.
const waiting = new Map<Element, () => void>();
const nearby = new Set<Element>();
let observer: IntersectionObserver | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let previousY = 0;
let previousTime = 0;
let fastUntil = 0;

function scroll(event: Event) {
  const y = window.scrollY;
  const elapsed = event.timeStamp - previousTime;
  // Slow reading should still preheat the next block. A fast swipe should
  // leave the original server-rendered code alone until the view settles.
  if (previousTime && elapsed > 0 && Math.abs(y - previousY) > elapsed * 2) {
    fastUntil = performance.now() + 100;
  }
  previousY = y;
  previousTime = event.timeStamp;
}

function remove(node: Element) {
  nearby.delete(node);
  if (!waiting.delete(node)) return;
  observer?.unobserve(node);
  if (!waiting.size) {
    observer?.disconnect();
    observer = undefined;
    window.removeEventListener("scroll", scroll);
    clearTimeout(timer);
    timer = undefined;
    fastUntil = 0;
  }
}

function flush() {
  timer = undefined;
  if (!nearby.size) return;
  const delay = fastUntil - performance.now();
  if (delay > 0) {
    timer = setTimeout(flush, Math.ceil(delay));
    return;
  }
  for (const node of nearby) {
    const start = waiting.get(node);
    remove(node);
    start?.();
  }
}

export function whenNearCode(node: Element, start: () => void) {
  if (typeof IntersectionObserver === "undefined") {
    start();
    return;
  }
  if (!observer) {
    observer = new IntersectionObserver(
      (entries, source) => {
        if (source !== observer) return;
        for (const entry of entries) {
          if (!waiting.has(entry.target)) continue;
          if (entry.isIntersecting) nearby.add(entry.target);
          else nearby.delete(entry.target);
        }
        if (!timer) flush();
      },
      { rootMargin: "1100px 0px" },
    );
    previousTime = 0;
    window.addEventListener("scroll", scroll, { passive: true });
  }
  waiting.set(node, start);
  observer.observe(node);
  return () => remove(node);
}
