import { clamp, point, type Land, type Point } from "../../lib/world/open/geography.ts";

export const levels = [1, 1.7, 2.8, 4.6, 7.5];

export function projection(
  lands: Land[],
  here: Point,
  width: number,
  height: number,
  level: number,
  center?: Point,
) {
  const xs = [here.x, ...lands.map((l) => l.x)];
  const ys = [here.y, ...lands.map((l) => l.y)];
  const west = Math.min(...xs),
    east = Math.max(...xs);
  const north = Math.min(...ys),
    south = Math.max(...ys);
  const padX = Math.min(68, width * 0.105);
  const padY = Math.min(77, height * 0.16);
  const base = Math.min(
    (width - padX * 2) / Math.max(1, east - west),
    (height - padY * 2) / Math.max(1, south - north),
  );
  // The final zoom always reaches pier scale, even on a phone or a large save.
  const scale = Math.max(levels[level] * base, level === levels.length - 1 ? 0.62 : 0);
  const origin =
    level && center
      ? point(clamp(center.x, west, east), clamp(center.y, north, south))
      : point((west + east) / 2, (north + south) / 2);
  const project = (p: Point) =>
    point(
      Math.round(width / 2 + (p.x - origin.x) * scale),
      Math.round(height / 2 + (p.y - origin.y) * scale),
    );
  return { origin, scale, project };
}

type Box = { x: number; y: number; w: number; h: number };
function intersects(a: Box, b: Box) {
  return Math.abs(a.x - b.x) * 2 < a.w + b.w + 4 && Math.abs(a.y - b.y) * 2 < a.h + b.h + 4;
}

// Keep text at screen size. Reserve symbols and the compass first, then place names
// in priority order. A crowded label can wait for zoom; its island stays interactive.
export function labels(
  lands: Land[],
  name: (l: Land) => string,
  here: Point,
  project: (p: Point) => Point,
  scale: number,
  width: number,
  height: number,
  boat?: Point,
) {
  const out = new Map<string, Box & { title: string }>();
  const busy: Box[] = [
    { x: 32, y: 33, w: 43, h: 53 },
    { x: 44, y: height - 14, w: 86, h: 26 },
    { ...project(here), w: 19, h: 23 },
    ...(boat ? [{ ...boat, w: 18, h: 16 }] : []),
    ...lands.map((l) => {
      const at = project(l);
      return { x: at.x, y: at.y - 9, w: 33, h: 34 };
    }),
  ];
  for (const l of lands) {
    const { x, y } = project(l);
    if (x < 0 || y < 0 || x > width || y > height) continue;
    const title = name(l);
    const text = [...title];
    const n = width < 450 ? 12 : 14;
    const ink = text.reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 1 : 0.54) * n, 0);
    const w = Math.ceil(Math.min(ink, Math.min(154, width * 0.34))) + 14;
    const h = n + 9;
    const tx = clamp(x, w / 2 + 4, width - w / 2 - 4);
    const dy = Math.max(21, l.ry * scale + 8);
    const below = y + Math.max(dy, l.pierY * scale + 4) + h / 2;
    const above = y - Math.max(30, dy) - h / 2;
    const spots = [
      point(tx, below),
      point(tx, above),
      point(x + w / 2 + 22, y),
      point(x - w / 2 - 22, y),
      point(tx, below + 14),
      point(tx, above - 14),
      point(tx - w * 0.36, above),
      point(tx + w * 0.36, above),
      point(tx - w * 0.62, below),
      point(tx + w * 0.62, below),
      point(tx, below + h + 5),
      point(tx, above - h - 5),
    ];
    const box = spots
      .map((p) => ({ ...p, w, h }))
      .find(
        (p) =>
          p.x >= w / 2 + 2 &&
          p.x <= width - w / 2 - 2 &&
          p.y >= h / 2 + 2 &&
          p.y <= height - h / 2 - 2 &&
          !busy.some((b) => intersects(p, b)),
      );
    if (box) {
      busy.push(box);
      out.set(l.key, {
        ...box,
        title:
          ink > w - 14
            ? text.slice(0, Math.max(2, Math.floor((text.length * (w - 14)) / ink) - 1)).join("") + "…"
            : title,
      });
    }
  }
  return out;
}
