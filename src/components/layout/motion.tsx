"use client";

import { useLinkStatus } from "next/link";
import { useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";

const ease = "cubic-bezier(.2,.78,.22,1)";
function reduced() {
  return document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Leave navigation and async work to Next. Only the committed page moves.
// Keeping the same element preserves editor selection and local state.
export function useRouteMotion<T extends HTMLElement>(path: string, paused = false) {
  const content = useRef<T>(null);
  const lastPath = useRef(path);
  const marker = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const el = content.current;
    if (!el) return;
    const active =
      el
        .closest(".lake, .cabin-studio")
        ?.querySelector<HTMLElement>(
          ".lake-nav a.here .nav-signal, .studio-nav nav a[aria-current] .nav-signal",
        ) ?? null;
    const previous = marker.current;
    marker.current = active;
    const changed = lastPath.current !== path;
    lastPath.current = path;
    if (!changed || paused || reduced() || !el.animate) return;

    const hiddenNav = active?.closest(".lake-nav") && matchMedia("(max-width: 800px)").matches;
    if (!hiddenNav && previous?.isConnected && active && active !== previous) {
      const from = previous.getBoundingClientRect();
      const to = active.getBoundingClientRect();
      if (from.width && to.width) {
        active.animate(
          [{ translate: `${from.left - to.left}px ${from.top - to.top}px` }, { translate: "0 0" }],
          { id: "nav-glide", duration: 245, easing: ease },
        );
      }
    }
    // A transformed parent would move fixed reading progress bars with the document.
    const enter = el.animate([{ opacity: 0.46 }, { opacity: 1 }], {
      id: "page-arrival",
      duration: 205,
      easing: ease,
    });
    return () => enter.cancel();
  }, [path, paused]);
  return content;
}

export function NavSignal() {
  const { pending } = useLinkStatus();
  return <i aria-hidden="true" className="nav-signal" data-pending={pending || undefined} />;
}

// Animate a replacement only when its content changes, never on each keystroke.
export function usePaneMotion<T extends HTMLElement>(value: unknown, selector?: string) {
  const ref = useRef<T>(null);
  const previous = useRef(value);
  useLayoutEffect(() => {
    const changed = previous.current !== value;
    previous.current = value;
    const el = ref.current;
    if (!changed || !el?.animate || reduced()) return;
    // Never transform the scrolling fieldset itself. It would become a new
    // containing block for the absolutely positioned studio toolbar.
    const nodes = selector ? Array.from(el.querySelectorAll(selector)) : [el];
    const arrivals = nodes.map((node) =>
      node.animate(
        [
          { opacity: 0.55, translate: "0 5px" },
          { opacity: 1, translate: "0 0" },
        ],
        { id: "pane-arrival", duration: 185, easing: ease },
      ),
    );
    return () => arrivals.forEach((arrival) => arrival.cancel());
  }, [value, selector]);
  return ref;
}

// A library toggle changes one grid. Capture only nearby covers and animate
// their real elements, leaving the rest of the page live and interactive.
export function swapLibrary(grid: HTMLElement | null, change: () => void) {
  if (!grid || reduced() || !grid.animate) return change();
  const covers = Array.from(grid.querySelectorAll<HTMLElement>(".shelf-art")).slice(0, 9);
  const before = covers.map((el) => el.getBoundingClientRect());
  // Read all starting positions before cancelling in-flight moves so a
  // second click can continue from the current visual position.
  for (const el of [grid, ...covers]) {
    el.getAnimations().forEach((a) => {
      if (a.id === "library" || a.id === "pane-arrival") a.cancel();
    });
  }
  flushSync(change);
  const after = covers.map((el) => el.getBoundingClientRect());
  const visible = (r: DOMRect) => r.bottom > 0 && r.top < innerHeight;
  grid.animate([{ opacity: 0.6 }, { opacity: 1 }], { id: "library", duration: 180, easing: ease });
  covers.forEach((el, i) => {
    const a = before[i], b = after[i];
    if (!a.width || !b.width || !visible(a) || !visible(b)) return;
    const transform = `translate(${a.left-b.left}px,${a.top-b.top}px) scale(${a.width/b.width},${a.height/b.height})`;
    el.animate(
      [{ transformOrigin: "0 0", transform }, { transformOrigin: "0 0", transform: "none" }],
      { id: "library", duration: 225, easing: ease },
    );
  });
}

type Swap = "theme" | "editor" | "preview" | "settings" | "panel";
let running: ViewTransition | undefined;

// Snapshot only explicit synchronous layout changes. Never await network requests,
// autosave, or route loading while the browser holds the old frame.
export function swapLayout(kind: Swap, change: () => void, paused = false) {
  running?.skipTransition();
  if (paused || reduced() || !document.startViewTransition) {
    change();
    return;
  }
  const root = document.documentElement;
  root.dataset.actifySwap = kind;
  const transition = document.startViewTransition(() => flushSync(change));
  running = transition;
  // Interrupted transitions can reject ready while still committing the action.
  void transition.ready.catch(() => {});
  const finish = () => {
    if (running !== transition) return;
    running = undefined;
    delete root.dataset.actifySwap;
  };
  void transition.finished.then(finish, finish);
}

// Native close immediately restores keyboard focus and removes modality. Retain
// the outgoing content just for its discrete display transition, if supported.
export function afterDialogClose(dialog: HTMLDialogElement, release: () => void) {
  if (dialog.open) return;
  const fades = dialog
    .getAnimations?.()
    .filter(
      (animation) => "transitionProperty" in animation && animation.transitionProperty === "opacity",
    );
  if (!fades?.length) return release();
  void Promise.allSettled(fades.map((a) => a.finished)).then(() => {
    if (dialog.isConnected && !dialog.open) release();
  });
}
