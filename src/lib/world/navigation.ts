import type { Island, World } from "./engine.ts";
export type Point = { x: number; y: number };
export function berth(i: Island): Point {
  return { x: i.x - (i.key === "home" ? 91 : 71), y: i.y + (i.key === "home" ? 43 : 36) };
}
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// The rendered coastline lies inside this ellipse. The boat sails between berths
// rather than between island centers. Test the whole segment, not just its ends.
export function openWater(a: Point, b: Point, islands: Island[]) {
  for (const i of islands) {
    const rx = i.key === "home" ? 109 : 88,
      ry = i.key === "home" ? 53 : 45;
    if (
      i.x < Math.min(a.x, b.x) - rx ||
      i.x > Math.max(a.x, b.x) + rx ||
      i.y < Math.min(a.y, b.y) - ry ||
      i.y > Math.max(a.y, b.y) + ry
    )
      continue;
    const x = (a.x - i.x) / rx,
      y = (a.y - i.y) / ry,
      dx = (b.x - a.x) / rx,
      dy = (b.y - a.y) / ry;
    const t = Math.max(0, Math.min(1, -(dx * x + dy * y) / (dx * dx + dy * dy || 1)));
    if ((x + t * dx) ** 2 + (y + t * dy) ** 2 < 1) return false;
  }
  return true;
}
export function routeKey(a: string, b: string) {
  return [a, b].sort().join("/");
}
export function chart(world: World) {
  const points = world.islands.map(berth);
  const ports = new Map(world.islands.map((i, k) => [i.key, k]));
  for (const i of world.islands) {
    for (let j = 0; j < 8; j++) {
      const angle = (j * Math.PI) / 4;
      const p = {
        x: i.x + Math.cos(angle) * (i.key === "home" ? 126 : 102),
        y: i.y + Math.sin(angle) * (i.key === "home" ? 63 : 52),
      };
      if (openWater(p, p, world.islands)) points.push(p);
    }
  }
  const edges = new Map<number, { index: number; length: number }[]>();
  const wideEdges = new Map<number, { index: number; length: number }[]>();
  const routes = new Map<string, Point[]>();
  function neighbors(index: number, wide: boolean) {
    const cache = wide ? wideEdges : edges;
    if (!cache.has(index)) {
      const here = points[index];
      const near = [];
      for (let n = 0; n < points.length; n++) {
        if (n === index) continue;
        const length = distance(points[n], here);
        // For a crowded archipelago, adjacent headlands suffice.
        if ((wide || length < 650) && openWater(points[n], here, world.islands))
          near.push({ index: n, length });
      }
      cache.set(index, near);
    }
    return cache.get(index)!;
  }
  function trace(a: string, b: string, wide = false): Point[] {
    const start = ports.get(a)!,
      goal = ports.get(b)!;
    const target = points[goal];
    if (openWater(points[start], target, world.islands)) return [points[start], target];
    const active = new Set([start]),
      cost = new Map([[start, 0]]),
      prev = new Map<number, number>();
    while (active.size) {
      let here = -1,
        best = Infinity;
      for (const k of active) {
        const score = cost.get(k)! + distance(points[k], target);
        if (score < best) {
          here = k;
          best = score;
        }
      }
      if (here === goal) {
        const result = [target];
        while (here !== start) {
          here = prev.get(here)!;
          result.push(points[here]);
        }
        return result.reverse();
      }
      active.delete(here);
      const next = neighbors(here, wide);
      const direct = distance(points[here], target);
      const options =
        !wide && direct >= 650 && openWater(points[here], target, world.islands)
          ? next.concat({ index: goal, length: direct })
          : next;
      for (const edge of options) {
        const length = cost.get(here)! + edge.length;
        if (length < (cost.get(edge.index) ?? Infinity)) {
          prev.set(edge.index, here);
          cost.set(edge.index, length);
          active.add(edge.index);
        }
      }
    }
    // Removing every inner island may leave a large gap and an obstructed final approach.
    // Pay for the full visibility graph only when the local search cannot cross it.
    if (!wide) return trace(a, b, true);
    throw Error("无法在岛屿间找到安全航线");
  }
  for (const lane of world.lanes) routes.set(routeKey(lane.a, lane.b), trace(lane.a, lane.b));
  return routes;
}
