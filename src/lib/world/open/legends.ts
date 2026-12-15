import type { Legend } from "../../lake-ai/contract.ts";
import type { Entry } from "../engine.ts";
import { add, distance, dock, launch, point, type Basin } from "./geography.ts";
import type { Lake } from "./simulation.ts";
import { count, type Save } from "./save.ts";
import { exchange, goods } from "./supplies.ts";
import type { T } from "./climate.ts";

export type Tale = { entry: Entry; story: Legend };
export const sites = { lens: "ruin", compass: "reef", lantern: "mist" } as const;
export const gifts = {
  lens: ["译读 · 新读普通文章多得一枚铜币", "Read · An extra coin for each new article"],
  compass: ["寻路 · 初次登岸多得一枚彩贝", "Navigate · A shell on each new shore"],
  lantern: ["照夜 · 天黑后照亮身边的水面", "Illuminate · Light up the water at night"],
} satisfies Record<string, [string, string]>;
export const actions = {
  lens: ["读出碑文", "Read the stone"],
  compass: ["找回沉箱", "Locate the sunken chest"],
  lantern: ["点亮信标", "Light the beacon"],
} satisfies Record<string, [string, string]>;
export function tales(b: Basin) {
  const map = new Map<string, Tale>();
  for (const entry of b.world.items)
    if (entry.legend) map.set(entry.legend.ref, { entry, story: entry.legend });
  return map;
}
export function progress(s: Save, story: Legend) {
  return Math.min(s.flags["legend." + story.ref] || 0, 3);
}
export function lines(g: Lake, a: Tale) {
  return a.story[g.english ? "en" : "zh"];
}
export function waypoint(g: Lake, a: Tale) {
  const { entry, story } = a,
    n = progress(g.s, story);
  const l = g.b.lookup.get(n === 1 ? story.destination : n === 2 ? sites[story.tool] : entry.island)!;
  const place = n === 1 || n === 2 ? point(-20, 56) : l.spots.find((o) => o.entry === entry)!;
  return { l, pos: add(l, place), n };
}
export function locate(g: Lake, a: Tale) {
  const { l, n } = waypoint(g, a),
    t = g.t;
  return (
    g.name(l) +
    " · " +
    (n === 1
      ? t("蓝色工台，带上", "Blue bench, bring ") + t(...goods[a.story.material]) + " × 1"
      : n === 2
        ? t(...actions[a.story.tool])
        : lines(g, a).npc)
  );
}
export function focus(g: Lake, a?: Tale) {
  delete g.s.mail.find;
  g.s.mail.errand = a?.story.ref;
  g.s.goal = a ? waypoint(g, a).l.key : "";
}
export function focused(g: Lake) {
  const a = g.legends.get(g.s.mail.errand || "");
  if (!a || g.s.mail.shift || g.s.mail.night !== null || g.s.mail.packet?.guide) return;
  const { l } = waypoint(g, a);
  if (g.s.goal && g.s.goal !== l.key) return;
  return a;
}
export function guide(g: Lake) {
  const a = focused(g);
  if (!a) return;
  const { l, pos } = waypoint(g, a);
  return g.s.room ? point(0, 61) : g.s.sailing ? launch(l) : g.s.port === l.key ? pos : dock(g.land);
}
export function taleTask(g: Lake, t: T) {
  const a = focused(g);
  if (!a) return;
  const n = progress(g.s, a.story);
  return {
    id: "legend",
    chapter: t("湖上奇遇", "Lake tales") + " · " + (n + 1) + "/3",
    title: lines(g, a).title,
    hint: locate(g, a),
  };
}
export function atMarker(g: Lake, a: Tale) {
  const { l, pos } = waypoint(g, a),
    s = g.s;
  return (
    !s.room &&
    !s.sailing &&
    !s.mail.shift &&
    s.mail.night === null &&
    l.key === s.port &&
    distance(s.at, pos) <= 21
  );
}

// No action in a journal or remote link can advance a tale. Recheck physical
// location and stage on every choice, including after a save was reloaded.
export function advanceTale(g: Lake, a: Tale, expected: number) {
  const { story } = a,
    s = g.s;
  if (
    g.legends.get(story.ref) !== a ||
    !atMarker(g, a) ||
    expected !== progress(s, story) ||
    expected >= 3 ||
    (expected === 2 && !s.flags["gift." + story.tool])
  )
    return false;
  if (expected === 1) {
    if (!exchange(s, { [story.material]: 1 }, {})) return false;
    s.flags["gift." + story.tool] = 1;
  }
  s.flags["legend." + story.ref] = expected + 1;
  if (expected === 2) {
    count(s.bag, "coin", 3);
    const prev = story.previous ? g.legends.get(story.previous) : undefined;
    if (prev && progress(s, prev.story) === 3) count(s.bag, "shell");
    count(s.bonds, a.entry.zone);
    focus(g);
  } else focus(g, a);
  g.cue("tone.bell");
  return true;
}
