import { script, clues, chapters, evidence, census, routes, line, type Beat } from "./script.ts";
import { friendships, visitor } from "./friends.ts";
import { taleTask } from "./legends.ts";
import { destination as selectedEntry } from "./neighbors.ts";
import { atSea, calls, ring, personal } from "./shipping.ts";
import { solves } from "./puzzles.ts";
import { type Save, count } from "./save.ts";
import { type Good, type Cost, enough, exchange } from "./supplies.ts";
import { resident, restTime } from "./climate.ts";
import { add, point, dock, door, distance, launch, roomSpots, type Point } from "./geography.ts";
import type { Lake } from "./simulation.ts";
import { deliveryGuide } from "./postoffice.ts";
import { shiftPoint } from "./pilot.ts";

const all = [...script, ...friendships];
export const byId = new Map(all.map((q) => [q.id, q]));
export const fish: Good[] = ["perch", "koi", "ray", "eel", "trout"];
export const water = (slot: string) => slot === "water" || slot === "adrift";
const inside = new Set(["bench", "exit", "window", "stove", "shelf"]);
export const destination = (item: Beat) => item.where.split(":")[0];
export function chapter(s: Save) {
  const p = s.mail.pages;
  return p.dawn ? 6 : p.last ? 5 : p.rota ? 4 : p.open ? 3 : p.moored ? 2 : p.deliver ? 1 : 0;
}
export function visible(s: Save, q: Beat) {
  const p = s.mail.pages;
  if (p[q.id] || !q.after.every((id) => p[id])) return false;
  if (atSea(s) && q.id !== "home") return false;
  if (q.gate === "districts" && census(p) < 3) return false;
  if (q.gate === "notes" && evidence(p) < 4) return false;
  return true;
}
export function available(s: Save) {
  return all.filter((q) => visible(s, q));
}
export function cost(g: Lake, q: Beat): Cost {
  if (q.gate === "fish") {
    const id = fish.find((k) => g.s.bag[k]) || "perch";
    return { [id]: 1 };
  }
  return q.pay || {};
}
export function constraint(g: Lake, q: Beat) {
  const { s, t, c } = g;
  if (q.gate === "fish" && !fish.some((k) => s.bag[k]))
    return t("在船上或栈桥钓一尾鱼，任何鱼都行。", "Catch any fish at a pier or on your boat.");
  if (q.gate === "stars" && !c.night) return t("在床上睡到夜晚再来。", "Rest at the bed until night.");
  if (q.gate === "winter" && !c.winter)
    return t(
      "在观星台的床边等到冬天，从屋后向北走过冰桥。",
      "Wait for winter at Star Point’s bed. Cross the ice north behind the dome.",
    );
  if (q.gate === "glow" && !hasPass(s))
    return t(
      "解救小鸭、读两座石碑，再做一盏萤灯。旅志里有提示。",
      "Rescue the duck, read two stones and craft a lamp. See your journal.",
    );
  if (!enough(s, cost(g, q)))
    return t("材料不够。看看岛上或向居民买。", "Gather the missing materials or trade with a resident.");
  return "";
}
export function hasPass(s: Save) {
  return !!(s.flags.duck && s.flags.mist && s.flags.ruin && s.bag.lamp);
}
export function location(g: Lake, where: string) {
  const [key, slot] = where.split(":");
  const l = g.b.lookup.get(key)!;
  const npc = slot === "host" ? resident(l, g.c) : undefined;
  const room = inside.has(slot) || !!npc?.inside;
  let pos: Point;
  if (npc) pos = npc.pos;
  else if (slot === "guest") pos = visitor(l, g.c, g.s)!.pos;
  else if (slot === "pier") pos = dock(l);
  else if (slot === "water") pos = launch(l);
  else if (slot === "adrift") pos = add(launch(l), point(-244, 168));
  else if (slot === "window") pos = point(0, -38);
  else if (room) pos = roomSpots(key).find((a) => a.kind === slot)!;
  else if (slot === "seat") pos = add(l, point(40, 86));
  else if (slot === "desk") pos = add(l, point(l.wild ? -20 : 20, 18));
  else pos = add(l, point(l.wild ? -15 : -41, 61));
  return { key, l, pos, slot, room, sailing: water(slot) };
}
export function closeBy(g: Lake, where: string) {
  const { s } = g;
  const a = location(g, where);
  if (a.sailing !== s.sailing || s.room !== a.room || (!s.sailing && a.key !== s.port)) return false;
  return (
    distance(s.at, a.pos) <= (a.sailing ? (a.slot === "adrift" ? 72 : 98) : a.slot === "exit" ? 31 : 26)
  );
}
function callBeat(s: Save): Beat | undefined {
  const p = s.mail.pages;
  if (!atSea(s) || p.return) return;
  const k = s.mail.lights.length,
    c = calls[k];
  return (
    c && {
      ch: 5,
      id: "call." + k,
      where: c.port + ":water",
      who: "voice",
      title: c.title,
      body: personal(s, c.condition) ? c.personal : c.normal,
      answers: [line("摇响船铃|Ring the ship’s bell")],
      after: ["launch"],
    }
  );
}
export function tracked(g: Lake, active = available(g.s)) {
  const { s, c } = g,
    p = s.mail.pages;
  const night = callBeat(s);
  if (night) return night;
  const found = active.find((q) => q.id === s.mail.track);
  if (found) return found;
  const ch = chapter(s);
  const first = active.filter((q) => q.ch === ch);
  if (!first.length) return;
  const preferred = first.find(
    (q) =>
      q.gate === "districts" ||
      q.gate === "notes" ||
      q.id === "sight" ||
      q.id === "yu" ||
      q.id === "share" ||
      q.id === "last",
  );
  if (preferred) return preferred;
  const possible = first.filter(
    (q) => (q.gate !== "glow" || hasPass(s)) && (destination(q) !== "snow" || c.winter),
  );
  return possible.find((q) => q.thread && p[q.thread]) || possible[0] || first[0];
}
export const locations: Record<string, [string, string]> = {
  exit: ["小屋门口", "Cabin door"],
  bench: ["屋内右上工作台", "Indoor workbench"],
  pier: ["栈桥尽头", "Pier"],
  desk: ["门前的红邮筒", "Red postbox"],
  field: ["草地上的包裹", "Parcel on grass"],
  water: ["栈桥南侧水面", "Water by the pier"],
  adrift: ["西南方遇险船", "Boat to the southwest"],
  shelf: ["屋内左上书架", "Indoor bookshelf"],
  window: ["屋内窗下", "Cabin window"],
  guest: ["岛上的访客", "Island visitor"],
  host: ["找居民", "Find resident"],
  stove: ["屋内炉灶", "Stove"],
  seat: ["小屋前的长椅", "Garden bench"],
};
export function summary(g: Lake, q: Beat) {
  const { t } = g;
  const a = location(g, q.where);
  return g.name(a.l) + " · " + t(...locations[a.slot]);
}
export function breadcrumb(g: Lake, q: Beat) {
  const a = location(g, q.where),
    { s, t } = g;
  let hint = summary(g, q),
    pos = a.pos,
    go = a.l;
  const out = s.room && (!a.room || a.key !== s.port);
  if (out) pos = point(0, 61);
  else if (q.id === "plank" && !s.bag.wood && s.port === "home" && !s.sailing) {
    const log = g.land.spots.find((o) => o.kind === "wood" && s.taken[o.key] !== g.c.day);
    hint = log
      ? t("屋外拾一捆松枝", "Gather pine outside")
      : t("向居民买松枝，或睡到明早", "Buy pine or rest until morning");
    pos = s.room ? point(0, 61) : log ? add(g.land, log) : door(g.land);
  } else if (a.key === "snow" && s.port !== "snow") {
    go = g.b.lookup.get("ai")!;
    hint = t("观星台 · 冬天从屋后过冰桥", "Star Point · Cross the winter bridge");
    pos = s.sailing ? launch(go) : s.port === "ai" ? (g.c.winter ? a.pos : door(go)) : dock(g.land);
  } else if (!s.sailing && !s.room && (s.port !== a.key || a.sailing)) {
    pos = s.port === "snow" ? g.b.lookup.get("ai")! : dock(g.land);
  } else if (!s.sailing && !s.room && a.room) pos = door(a.l);
  else if (s.sailing && !a.sailing) pos = launch(go);
  return { hint, pos, go, out };
}
export function hudTask(g: Lake) {
  const { s, t } = g;
  const duty = shiftPoint(g);
  if (duty) return duty.task;
  const run = deliveryGuide(g);
  if (run) return run.task;
  const tale = taleTask(g,t);
  if (tale) return tale;
  const pin=selectedEntry(g);
  if(pin)return {id:"visitor",chapter:s.mail.relay?.to===pin.id?t("捎口信","Carry a message"):t("湖畔新事","Lake life"),title:pin.title,hint:g.name(g.b.lookup.get(pin.island)!)+t(" · 走近亮点互动"," · Examine the marked spot")};
  if (s.mail.quiet && !atSea(s)) return;
  const q = tracked(g);
  if (!q) return;
  const c = chapter(s),
    status =
      c === 3
        ? " · " + census(s.mail.pages) + "/3"
        : c === 4 && !s.mail.pages.chart
          ? " · " + evidence(s.mail.pages) + "/4"
          : atSea(s)
            ? " · " + s.mail.lights.length + "/6"
            : "";
  const ep = q.ch === 7 ? line("居民故事|Neighbour") : chapters[q.ch];
  return { id: q.id, chapter: t(...ep) + status, title: t(...q.title), hint: breadcrumb(g, q).hint };
}
export function nearby(g: Lake) {
  const { s, t } = g;
  if (g.line || s.mail.ride) return [];
  const a = available(s),
    chosen = tracked(g, a),
    night = callBeat(s);
  if (night) a.unshift(night);
  return a
    .filter((q) => closeBy(g, q.where))
    .map((q) => ({
      id: "mail." + q.id,
      pos: location(g, q.where).pos,
      label: q.id.startsWith("call.") ? t("摇响船铃", "Ring bell") : t(...q.title),
      priority: (q.id === chosen?.id && !s.mail.quiet) || q.ch === 5,
    }));
}
export function apply(g: Lake, id: string, choice = 0, sequence: number[] = []) {
  const { s, b } = g,
    m = s.mail,
    p = m.pages;
  if (s.mail.ride || s.mail.shift || g.line) return false;
  const q = byId.get(id) ?? callBeat(s);
  if (!q || q.id !== id || !Number.isInteger(choice) || !q.answers[choice] || !closeBy(g, q.where))
    return false;
  if (id.startsWith("call.")) return ring(g);
  if (!visible(s, q) || constraint(g, q) || (q.puzzle && !solves(q.puzzle, sequence))) return false;
  if (!exchange(s, cost(g, q), q.gift || {})) return false;
  p[id] = choice + 1;
  if (q.bond) count(s.bonds, q.bond, 2);
  if (id === "patch" || id === "launch") s.boat = launch(g.land);
  if (id === "beam") s.flags.beacon = 1;
  if (id === "works") s.flags.motor = 1;
  if (id === "open") s.flags.bookshop = 1;
  if (id === "garden") s.flags.fair = 1;
  if (id === "launch") {
    if (m.packet) m.packet.guide = false;
    if (!g.c.night) g.elapse(restTime(s, true));
    m.night = s.age;
    m.quiet = false;
    g.board();
  }
  if (id === "home") {
    m.night = null;
    g.elapse(restTime(s, false));
  }
  if (id === "dawn") g.enter(true);
  if (id === "sunday") {
    s.flags.sitting = 1;
    s.at = add(g.land, point(35, 84));
  }
  if (id === "launch" || id === "dawn" || id === "sight") g.flash = 1;
  if (m.track === id || q.ch <= 6) {
    m.track = q.thread ? available(s).find((z) => z.thread === q.thread)?.id || "" : "";
    s.goal = "";
  }
  if (q.ch <= 6 && (q.ch === chapter(s) || id === "launch")) m.quiet = false;
  if (id === "rescue") g.nearest = b.lookup.get("seo")!;
  g.stop();
  return true;
}
export function chooseBearing(g: Lake, q: Beat) {
  if (available(g.s).includes(q) || callBeat(g.s)?.id === q.id) {
    g.s.mail.quiet = false;
    g.s.mail.track = q.id;
    delete g.s.mail.find;
    if (g.s.mail.packet) g.s.mail.packet.guide = false;
    g.s.goal = "";
    return true;
  }
  return false;
}
export function milestones(s: Save) {
  const p = s.mail.pages;
  return {
    ch: chapter(s),
    district: census(p),
    notes: evidence(p),
    completed: routes.filter((id) => p[id]),
    clues: clues.filter((q) => p[q.id]),
    sunday: !!p.sunday,
  };
}
