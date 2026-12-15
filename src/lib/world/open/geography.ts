import { districts, hash, place, rng, type Entry, type Island, type World, type Zone } from "../engine.ts";
import { distance, type Point } from "../navigation.ts";

export { distance, type Point };
export type Wild =
  "marsh" | "mist" | "ruin" | "reef" | "snow" | "moon" | "orchard" | "spring" | "haven" | "ink" | "tern";
export type SpotKind =
  | "door"
  | "board"
  | "pier"
  | "fish"
  | "pine"
  | "shrub"
  | "stone"
  | "wood"
  | "berry"
  | "bloom"
  | "herb"
  | "ore"
  | "relic"
  | "article"
  | "nest"
  | "star"
  | "shell"
  | "well"
  | "pot"
  | "bed"
  | "shelf"
  | "bench"
  | "exit"
  | "stove";
export type Spot = Point & { key: string; kind: SpotKind; variant: number; size: number; entry?: Entry };
export type Land = Island & {
  district?: string;
  rx: number;
  ry: number;
  wild?: Wild;
  doorX: number;
  pierY: number;
  spots: Spot[];
};
export type Lane = {
  a: Point;
  b: Point;
  from: string;
  to: string;
  via: string[];
  path: Point[];
  length: number;
};
export type Basin = {
  world: World;
  lands: Land[];
  lookup: Map<string, Land>;
  bounds: number;
  routes: Lane[];
  seed: number;
  grid: Map<string, Land[]>;
};
export const point = (x = 0, y = 0): Point => ({ x, y });
export const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
export const add = (a: Point, b: Point) => point(a.x + b.x, a.y + b.y);
export const local = (p: Point, i: Land) => point(p.x - i.x, p.y - i.y);
export const lerp = (x: number, y: number, a: number) => x + (y - x) * a;
export const tau = Math.PI * 2;
export const pixel = (p: Point) => point(Math.round(p.x), Math.round(p.y));
export const dock = (l: Land) => point(l.x, l.y + l.pierY);
export const bottleSpot = (l: Land) => point(l.x - 21, l.y + l.pierY - 26);
export const launch = (l: Land) => point(l.x, l.y + l.pierY + 18);
export const door = (l: Land) => point(l.x + l.doorX, l.y - 6);
export const spawn = () => point(0, 50);
export const special: Record<Wild, [string, string, Zone, number, number]> = {
  mist: ["雾中信标", "Mist Beacon", "seo", -590, -515],
  reef: ["月牙浅滩", "Shell Shoals", "indie", 564, -520],
  marsh: ["芦苇湾", "Reedwater", "study", -735, 32],
  ruin: ["沉钟遗迹", "Sunken Bells", "ai", 870, -58],
  spring: ["苔泉", "Moss Spring", "study", -514, 602],
  orchard: ["蜜梨圃", "Honey Orchard", "life", 202, 733],
  snow: ["白鹿岬", "Whitehart Cape", "ai", 0, -1360],
  moon: ["流萤洲", "Firefly Haven", "life", 0, 1350],
  ink: ["墨水滩", "Ink Beach", "study", -1530, 110],
  tern: ["燕鸥岩", "Tern Rock", "indie", 890, -1190],
  haven: ["晚霞岛", "Afterglow", "home", -1340, -1280],
};
export const building: Record<Zone, [string, string]> = {
  home: ["湖畔小屋", "Lake Cabin"],
  seo: ["灯塔", "Lighthouse"],
  study: ["林间书屋", "Bookshop"],
  indie: ["工坊", "Workshop"],
  startup: ["集市货栈", "Market"],
  ai: ["观星台", "Observatory"],
  life: ["花房", "Glasshouse"],
};
// Local coordinates, identical for rendering, grounding, shore clearance and beaching.
export function edge(l: Land, a: number) {
  const k = l.style % 29;
  return (
    1 +
    0.046 * Math.sin(3 * a + k) +
    0.031 * Math.cos(5 * a + k * 0.64) +
    0.019 * Math.sin(9 * a + k * 0.32) +
    0.012 * Math.sin(17 * a + k * 0.72)
  );
}
export function shore(l: Land, p: Point) {
  const u = (p.x - l.x) / l.rx,
    v = (p.y - l.y) / l.ry;
  if (Math.abs(u) > 1.8 || Math.abs(v) > 1.8) return (Math.hypot(u, v) - 1) * l.ry;
  return (Math.hypot(u, v) - edge(l, Math.atan2(v, u))) * l.ry;
}
export function outline(l: Land, a: number, k = 1) {
  const radius = edge(l, a) * k;
  return point(Math.cos(a) * l.rx * radius, Math.sin(a) * l.ry * radius);
}
export function onPier(l: Land, p: Point, pad = 0) {
  return Math.abs(p.x - l.x) <= 13 + pad && p.y >= l.y + l.pierY - 69 - pad && p.y <= l.y + l.pierY + pad;
}
export function footprint(l: Land, p: Point) {
  if (l.wild) return false;
  const dx = p.x - l.x;
  const y = p.y - l.y;
  return y <= -18 && y >= -74 && Math.abs(dx) < (l.zone === "home" ? 58 : l.zone === "seo" ? 26 : 48);
}
function spotList(l: Land) {
  const rand = rng(l.style),
    spots: Spot[] = [];
  function put(kind: SpotKind, x: number, y: number, size = 0, entry?: Entry) {
    const key = entry
      ? "page-" + entry.id
      : l.key + "." + kind + "." + spots.filter((o) => o.kind === kind).length;
    // Publishing an object must not consume a random draw meant for a tree.
    spots.push({
      kind,
      key,
      x: Math.round(x),
      y: Math.round(y),
      size,
      variant: entry ? hash(key) % 999 : Math.floor(rand() * 999),
      entry,
    });
  }
  put("pier", 0, l.pierY - 7);
  put("fish", 30, l.pierY - 54);
  if (!l.wild) {
    put("door", l.doorX, -8);
    put("board", 60, 31);
    if (l.key === "home") {
      put("wood", -85, 58);
      put("berry", 94, -13);
      put("shell", -70, 99);
      put("pot", -53, 24);
    }
  } else {
    if (!["haven", "tern", "ink"].includes(l.key)) put("relic", 0, -12);
    if (l.wild === "marsh") put("nest", -43, 20);
    if (l.wild === "mist" || l.wild === "ruin") put("star", 49, 21);
    if (l.wild === "spring") put("well", -44, -30);
  }
  // Eight fixed beds on either side of the road, two objects per row on each side.
  // They never renumber when a neighboring post moves or is unpublished.
  for (const e of l.items) {
    const col = e.index % 4,
      row = Math.floor(e.index / 4);
    put("article", (col < 2 ? -1 : 1) * (87 + (col % 2) * 36), (row - 3.5) * 21 + 9, 0, e);
  }
  const free = (x: number, y: number, r: number) => {
    if (
      (Math.abs(x) < 33 && (y > -70 || l.key === "ai" || l.key === "snow")) ||
      (!l.wild && Math.abs(x) < 73 && y < 13)
    )
      return false;
    // Reserve all 32 places, including the last row at y=83 plus trunk collision.
    if (!l.wild && Math.abs(x) > 68 && Math.abs(x) < 143 && y > -85 && y < 90) return false;
    if (!l.wild && Math.abs(Math.abs(Math.round(x)) - 123) < r + 4 && Math.abs(Math.round(y) - 83) < r + 2)
      return false;
    return spots.every((o) => o.entry || Math.hypot(o.x - x, o.y - y) > r + Math.max(o.size, 6) + 5);
  };
  function scatter(kind: SpotKind, n: number, k1: number, k2: number, size = 0) {
    for (let t = 0; n > 0 && t < 180; t++) {
      const a = rand() * tau;
      const { x, y } = outline(l, a, k1 + rand() * (k2 - k1));
      if (!free(x, y, size) || (kind === "pine" && y > 40 && Math.abs(x) < 105)) continue;
      put(kind, x, y, size);
      n--;
    }
  }
  scatter("wood", 2, 0.43, 0.76);
  scatter("ore", l.zone === "indie" ? 5 : 2, 0.48, 0.82);
  scatter("berry", l.wild === "orchard" ? 7 : 2, 0.5, 0.83);
  scatter("herb", 2, 0.53, 0.86);
  scatter("bloom", l.zone === "life" ? 5 : 2, 0.49, 0.87);
  scatter("shell", 3, 0.81, 0.94);
  scatter("pine", l.wild ? 10 : 23, 0.7, 0.93, 6);
  scatter("stone", 6, 0.69, 0.94, 4);
  scatter("shrub", l.wild ? 7 : 13, 0.54, 0.92);
  return spots;
}
function coast(i: Island, x: number, y: number, wild?: Wild): Land {
  const rx = wild ? 129 + (i.style % 29) : i.key === "home" ? 222 : 207 + (i.style % 16);
  const ry = rx * 0.67;
  const l: Land = {
    ...i,
    x: Math.round(x),
    y: Math.round(y),
    rx,
    ry,
    wild,
    doorX: i.key === "home" ? -21 : 0,
    pierY: 0,
    spots: [],
  };
  l.pierY = Math.round(edge(l, Math.PI / 2) * ry) + 42;
  l.spots = spotList(l);
  return l;
}
export const cell = (p: Point) => Math.floor(p.x / 480) + "/" + Math.floor(p.y / 480);
export function basin(world: World): Basin {
  const seed = world.ledger.seed;
  const slots = new Map(world.islands.map((i) => [i.key, i]));
  // Core coasts exist before their first publication. A book or a project
  // changes what can be found there, but never steals the reader's home.
  const lands: Land[] = [];
  for (const zone of ["home" as const, ...districts]) {
    const s = slots.get(zone) || place(zone, 0, seed);
    lands.push(coast(s, (s.x - 510) * 4.8, (s.y - 431) * 4.3));
  }
  for (const [key, [name, , zone, x, y]] of Object.entries(special)) {
    const source = place(zone, 0, seed);
    const kind = key as Wild;
    const p = kind === "snow" ? lands.find((i) => i.key === "ai")! : null;
    lands.push(
      coast({ ...source, key, name, style: hash(seed + key) }, p ? p.x : x, p ? p.y - 470 : y, kind),
    );
  }
  for (const i of world.islands) if (i.page > 0) lands.push(coast(i, (i.x - 510) * 4.8, (i.y - 431) * 4.3));
  // Category reading rooms occupy the gaps *between* the existing publishing
  // sectors. They never push the manuscript or its neighbours out of a berth.
  const offshoots = new Map<string, Land>();
  for (const e of world.items) {
    const d = e.district;
    if (!d) continue;
    if (!offshoots.has(d.key)) {
      const angle = ((d.order % 12) * Math.PI) / 6;
      const r = 850 + Math.floor(d.order / 12) * 277;
      const x = 96 + Math.cos(angle) * r * 4.8,
        y = -108 + Math.sin(angle) * r * 3.354;
      const station = coast(
        {
          ...place(e.zone, 0, seed),
          style: hash("district/" + d.key),
          key: "room-" + d.key,
          name: d.name,
          page: 1,
        },
        x,
        y,
      );
      station.district = d.key;
      offshoots.set(d.key, station);
      lands.push(station);
    }
    offshoots.get(d.key)!.items.push(e);
  }
  for (const l of offshoots.values()) l.tier = Math.min(5, Math.ceil(Math.sqrt(l.items.length)));
  const grid = new Map<string, Land[]>();
  for (const l of lands) {
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++) {
        const k = cell(point(l.x + 480 * x, l.y + 480 * y));
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k)!.push(l);
      }
  }
  const lookup = new Map(lands.map((i) => [i.key, i]));
  const routes = world.lanes.flatMap((l) => {
    const links = l.links.filter((k) => k.type !== "harbor");
    if (!links.length) return [];
    return [
      {
        a: launch(lookup.get(l.a)!),
        b: launch(lookup.get(l.b)!),
        from: l.a,
        to: l.b,
        via: links.flatMap((v) => v.via),
        path: [] as Point[],
        length: 0,
      },
    ];
  });
  const b = {
    seed,
    world,
    lands,
    lookup,
    grid,
    routes,
    bounds: Math.max(2260, ...lands.map((l) => Math.hypot(l.x, l.y) + 540)),
  };
  for (const lane of routes) plotCourse(b, lane);
  return b;
}
export function near(b: Basin, p: Point): Land[] {
  return b.grid.get(cell(p)) || [];
}
export function nearest(b: Basin, p: Point): Land {
  const short = near(b, p);
  let best = b.lands[0],
    d = Infinity;
  for (const l of short.length ? short : b.lands) {
    const r = distance(l, p);
    if (r < d) {
      d = r;
      best = l;
    }
  }
  return best;
}
export function onLand(b: Basin, p: Point) {
  return near(b, p).find((l) => shore(l, p) <= 0 || onPier(l, p));
}
export function iceBridge(b: Basin, p: Point) {
  const n = b.lookup.get("snow")!;
  return Math.abs(p.x - n.x) <= 20 && p.y >= n.y && p.y <= n.y + 470;
}
export function canWalk(l: Land, p: Point) {
  if (shore(l, p) > -2 && !onPier(l, p)) return false;
  if (footprint(l, p)) return false;
  const x = p.x - l.x,
    y = p.y - l.y;
  return !l.spots.some((o) => o.size && Math.abs(o.x - x) < o.size + 4 && Math.abs(o.y - y) < o.size + 2);
}
export function afloat(b: Basin, p: Point, winter = false) {
  return (
    Math.hypot(p.x, p.y) < b.bounds &&
    (!winter || !iceBridge(b, p)) &&
    near(b, p).every((l) => shore(l, p) > 8 && !onPier(l, p, 8))
  );
}
export function landing(b: Basin, p: Point, unlocked: boolean, signal = false) {
  for (const l of near(b, p)) {
    if (l.key === "haven" && !signal) continue;
    if ((l.wild === "moon" && !unlocked) || l.wild === "snow") continue;
    if (distance(dock(l), p) < 46) return { l, foot: point(l.x, l.y + l.pierY - 6) };
    if (shore(l, p) > 32) continue;
    for (let r = 10; r <= 44; r += 3)
      for (let j = 0; j < 24; j++) {
        const foot = point(p.x + r * Math.cos((tau * j) / 24), p.y + r * Math.sin((tau * j) / 24));
        if (canWalk(l, foot)) return { l, foot };
      }
  }
}
export function currentLane(b: Basin, p: Point) {
  for (const lane of b.routes) {
    for (let j = 1; j < lane.path.length; j++) {
      const a = lane.path[j - 1],
        d = lane.path[j],
        x = d.x - a.x,
        y = d.y - a.y;
      const t = clamp(((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1), 0, 1);
      if (Math.hypot(p.x - a.x - t * x, p.y - a.y - t * y) < 42) return lane;
    }
  }
}
// Find the first obstruction in the direction of travel, then consider
// headlands around that island. Routes are baked once per public snapshot.
export function plotCourse(b: Basin, lane: Lane) {
  const start = lane.a,
    goal = lane.b;
  const candidates = new Map<Land, Point[]>();
  const queue = new Set([start]),
    cost = new Map([[start, 0]]),
    prev = new Map<Point, Point>();
  function blocked(a: Point, d: Point) {
    const n = Math.ceil(distance(a, d) / 6);
    for (let j = 1; j <= n; j++) {
      const p = point(lerp(a.x, d.x, j / n), lerp(a.y, d.y, j / n));
      if (iceBridge(b, p)) return b.lookup.get("snow");
      const island = near(b, p).find((l) => shore(l, p) < 12 || onPier(l, p, 10));
      if (island) return island;
    }
  }
  while (queue.size) {
    let a = start,
      best = Infinity;
    for (const p of queue) {
      const f = cost.get(p)! + distance(p, goal);
      if (f < best) {
        best = f;
        a = p;
      }
    }
    if (a === goal) {
      lane.length = cost.get(goal)!;
      lane.path = [goal];
      while (a !== start) {
        a = prev.get(a)!;
        lane.path.unshift(a);
      }
      return;
    }
    queue.delete(a);
    const l = blocked(a, goal);
    if (l && !candidates.has(l)) {
      const points: Point[] = [];
      for (let j = 0; j < 16; j++) {
        const angle = (j * tau) / 16;
        const p = add(l, point(Math.cos(angle) * (l.rx + 74), Math.sin(angle) * (l.ry + 84)));
        if (afloat(b, p, true)) points.push(p);
      }
      candidates.set(l, points);
    }
    for (const p of l ? [...candidates.values()].flat() : [goal]) {
      const v = cost.get(a)! + distance(a, p);
      if (v >= (cost.get(p) ?? Infinity) || (p !== goal && blocked(a, p))) continue;
      cost.set(p, v);
      prev.set(p, a);
      queue.add(p);
    }
  }
}
export function ferry(l: Lane, age: number) {
  if (!l.length) return;
  const t = (age * 28) % (l.length * 2 + 260);
  const back = t > l.length + 130;
  let d = clamp(back ? 2 * l.length + 260 - t : t - 130, 0, l.length);
  for (let i = 1; i < l.path.length; i++) {
    const a = l.path[i - 1],
      p = l.path[i],
      n = distance(a, p);
    if (d <= n + 0.01)
      return { x: lerp(a.x, p.x, d / n), y: lerp(a.y, p.y, d / n), left: p.x < a.x !== back };
    d -= n;
  }
}
export function roomSpots(key: string): Spot[] {
  return (
    [
      ["shelf", -73, -36],
      ["bench", 73, -36],
      ["bed", -79, 17],
      ["stove", 74, 17],
      ["exit", 0, 61],
    ] as const
  ).map(([kind, x, y]) => ({ kind, key: key + "." + kind, x, y, size: 0, variant: 0 }));
}
export function roomFloor(p: Point) {
  return Math.abs(p.x) < 109 && p.y >= -46 && p.y <= 67 && !(Math.abs(p.x) > 61 && p.y < -42);
}
