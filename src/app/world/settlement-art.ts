import { cream, gold, ink, oval, peach, ray, rect, token, type G } from "./sprites";
import type { Entry } from "@/lib/world/engine";

export type Landmark = Pick<Entry, "status" | "kind" | "workshop">;

// Shared with the editor. All coordinates are integer pixels around the local ground point.
export function landmark(
  g: G,
  e: Landmark,
  v: number,
  t: number,
  helped = false,
  friends = false,
  stock = false,
) {
  if (e.kind !== "project") token(g, e.kind, v, t);
  else if (e.status !== "Live" && e.status !== "Archived") token(g, "building", v, t);
  else {
    const open = e.status === "Live",
      ruins = e.workshop === "ruin",
      lit = e.workshop === "relit";
    oval(g, 0, -1, 12, 3, "#19173177");
    rect(g, -10, -12, 21, 13, ink);
    rect(g, -9, -11, 19, 10, open ? "#b25740" : "#53516c");
    rect(g, -8, -9, 6, 6, ink);
    rect(g, 1, -10, 7, 9, ink);
    rect(g, -7, -8, 4, 4, open ? cream : "#373952");
    rect(g, 2, -8, 5, 7, open ? "#f78642" : "#333046");
    rect(g, -9, -2, 8, 1, open ? gold : "#77728a");
    rect(g, -6, -19, 4, 8, ink);
    rect(g, -7, -20, 6, 2, open ? peach : "#797489");
    for (let j = 0; j < 4; j++) {
      const cut = ruins ? j * 3 + 3 : 0;
      rect(g, -12 + j * 2, -12 - j * 2, 25 - j * 4 - cut, 3, ink);
      rect(
        g,
        -11 + j * 2,
        -12 - j * 2,
        23 - j * 4 - cut,
        2,
        open ? (lit ? "#de6256" : "#498ba1") : "#757489",
      );
    }
    if (open) {
      rect(g, 3, -6 + Math.sin(t * 4), 3, 4, cream);
      ray(g, 4, -6, lit ? 21 : 13, "#ffae46");
      for (let j = 0; j < 3; j++) {
        const f = (t * 0.32 + j / 3 + v * 0.1) % 1;
        rect(g, -5 + f * 4, -21 - f * 11, 2 + f * 3, 2, "#ffdebf83");
      }
      if (lit) {
        rect(g, 8, -16, 1, 10, ink);
        rect(g, 7, -10, 4, 5, gold);
        ray(g, 9, -8, 10, "#ffc46a");
      }
      if (stock) {
        rect(g, -13, -5, 5, 5, ink);
        rect(g, -12, -4, 3, 3, "#7dffe0");
      }
    } else if (ruins || e.workshop === "ivy") {
      for (let j = 0; j < (ruins ? 8 : 4); j++) {
        rect(g, -10 + j * 2, -14 + (j % 3), 2, 3 + (j % 4) * 2, "#367864");
        rect(g, -11 + j * 2, -14 + (j % 3), 3, 2, "#97bc67");
      }
      if (ruins) {
        rect(g, 6, -5, 6, 5, "#55516d");
        rect(g, 7, -5, 4, 1, "#aaa0b1");
        rect(g, 4, -2, 4, 2, "#747291");
      }
    }
  }
  if (helped) {
    rect(g, -10, -8, 2, 8, ink);
    rect(g, -11, -8, 4, 4, gold);
    ray(g, -9, -6, 9, "#ff983d");
  }
  if (friends) {
    rect(g, 9, -23, 1, 20, ink);
    rect(g, 10, -23, 7, 5, "#55c3e5");
    rect(g, 11, -22, 3, 2, cream);
  }
}
export function hall(g: G, x: number, y: number, level: number, color: string, t: number) {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  oval(g, 0, 0, 18, 4, "#16172f75");
  rect(g, -14, -21, 29, 22, ink);
  rect(g, -12, -19, 25, 18, "#613741");
  for (const row of [-9, -18]) {
    rect(g, -12, row + 7, 25, 2, "#d68b51");
    for (let j = 0; j < 7; j++)
      rect(g, -10 + j * 3, row + (j % 2), 2, 7 - (j % 2), [cream, color, peach, "#91c7cf"][j % 4]);
  }
  if (level >= 2) {
    for (let j = 0; j < 5; j++)
      rect(g, -18 + 2 * j, -22 - j * 2, 37 - 4 * j, 3, j % 2 ? "#834559" : color);
    rect(g, -5, -27, 11, 8, ink);
    rect(g, -3, -25, 7, 4, cream);
    for (const d of [-1, 1]) {
      rect(g, 15 * d, -21, 2, 13, ink);
      rect(g, 15 * d - 1, -14, 4, 6, gold);
      ray(g, 15 * d, -11, 12, "#ff914b");
    }
  }
  if (level >= 3)
    for (let i = -3; i <= 3; i++) {
      const a = i * 9,
        h = -34 + Math.sin(t + i / 2) * 1.3 - Math.abs(i) * 2;
      rect(g, a - 4, h, 9, 1, ink);
      rect(g, a - 2, h + 1, 5, 5, i % 2 ? gold : peach);
      rect(g, a, h + 2, 1, 3, cream);
    }
  g.restore();
}
