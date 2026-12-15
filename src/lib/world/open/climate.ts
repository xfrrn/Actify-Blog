import { hash, type Zone } from "../engine.ts";
import { englishPlace } from "../voyages.ts";
import { add, lerp, point, special, type Land, type Spot } from "./geography.ts";
import type { Save } from "./save.ts";

export type T = (cn: string, en: string) => string;
export const text =
  (english: boolean): T =>
  (cn, en) =>
    english ? en : cn;
export const placeName = (l: Land, en: boolean) =>
  l.district
    ? l.name + (en ? " · Reading room" : " · 分馆")
    : !en
      ? l.name
      : l.wild
        ? special[l.wild][1]
        : englishPlace(l.name);
export const seasons = [
  ["春", "Spring"],
  ["夏", "Summer"],
  ["秋", "Autumn"],
  ["冬", "Winter"],
];
export const weather = {
  clear: ["晴朗", "Clear"],
  wind: ["顺风", "Wind"],
  rain: ["阵雨", "Rain"],
  fog: ["薄雾", "Fog"],
  snow: ["飘雪", "Snow"],
};
export const dayLength = 600;
export function climate(s: Pick<Save, "age" | "seed">) {
  // The lake's day begins at dawn, so an evening errand survives midnight.
  const day = 1 + Math.floor((s.age + 250) / dayLength);
  const hour = (16 + (s.age * 24) / dayLength) % 24;
  const season = Math.floor((day - 1) / 3) % 4;
  const slot = Math.floor(s.age / 120);
  const r = hash(s.seed + "/sky/" + slot) % 10;
  const sky: keyof typeof weather =
    slot === 0
      ? "clear"
      : r < 3
        ? "clear"
        : r < 5
          ? "wind"
          : r < 7
            ? "fog"
            : season === 3
              ? "snow"
              : "rain";
  const night = hour >= 19 || hour < 6;
  const light = Math.max(0, Math.min(1, 1.9 * Math.cos(((hour - 12.5) / 12) * Math.PI) + 0.55));
  const wind = (hash(s.seed + "/breeze/" + day) % 628) / 100;
  const time = [Math.floor(hour), (Math.floor(hour * 12) % 12) * 5]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return { day, hour, time, season, sky, night, light, slot, wind, winter: season === 3 };
}
export type Sky = ReturnType<typeof climate>;
export function restTime(s: Save, dusk: boolean) {
  const hours = ((dusk ? 20 : 7) - climate(s).hour + 24) % 24;
  return ((hours < 0.02 ? 24 : hours) * dayLength) / 24;
}
export const people: Record<Zone, [string, string]> = {
  home: ["米娅", "Mia"],
  seo: ["阿岚", "Lan"],
  indie: ["阿川", "Chuan"],
  ai: ["小星", "Star"],
  startup: ["阿帆", "Finn"],
  study: ["小禾", "He"],
  life: ["小满", "Man"],
};
export function resident(l: Land, c: Sky) {
  if (l.wild) return;
  const stops = [
    point(l.doorX, 4),
    point(-52, 35),
    point(-34, 72),
    point(0, 95),
    point(0, l.pierY - 14),
    point(0, 95),
    point(41, 54),
    point(34, 12),
    point(l.doorX, 4),
  ];
  const k = ((c.hour + 18) % 24) * 0.5;
  const inside = k >= 8;
  const i = Math.floor(k),
    p = stops[i],
    q = stops[i + 1],
    f = Math.min(1, (k - i) * 5);
  const pos = inside ? point(-34, -16) : add(l, point(lerp(p.x, q.x, f), lerp(p.y, q.y, f)));
  return {
    pos,
    inside,
    moving: !inside && f < 1,
    task: inside ? "rest" : i < 3 ? "garden" : i < 6 ? "pier" : "home",
  };
}
export function animal(l: Land, age: number) {
  const phase = age * 0.42 + (l.style % 90);
  if (l.wild === "snow") return add(l, point(-42 + Math.cos(phase) * 18, 25 + Math.sin(phase) * 9));
  if (l.wild === "marsh") return add(l, point(-31 + Math.cos(phase) * 16, 37 + Math.sin(phase) * 8));
  return add(l, point(39 + Math.sin(phase * 0.5) * 14, 11 + Math.sin(phase) * 10));
}
export function harvest(s: Save, l: Land, o: Spot, c: Sky) {
  if (s.taken[o.key] === c.day) return;
  switch (o.kind) {
    case "wood":
    case "shell":
    case "ore":
      return o.kind;
    case "herb":
      return c.sky === "rain" ? "mushroom" : c.winter ? "frost" : "herb";
    case "bloom":
      return c.night ? "glow" : c.winter ? "frost" : "bloom";
    case "berry":
      return c.winter && l.wild !== "orchard" ? "frost" : "berry";
  }
}
export function bloomAt(s: Save) {
  const planted = s.flags.planted;
  return !planted ? "empty" : s.age + 1 >= planted + 130 ? "ripe" : "growing";
}
