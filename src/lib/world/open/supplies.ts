import { hash, type Entry } from "../engine.ts";
import { type Land, type Basin } from "./geography.ts";
import { type T, type Sky } from "./climate.ts";
import { count, remember, type Save } from "./save.ts";

export const goods = {
  coin: ["铜币", "Coin"],
  wood: ["松枝", "Pine"],
  ore: ["铜矿", "Ore"],
  shell: ["彩贝", "Shell"],
  berry: ["野莓", "Berry"],
  bloom: ["花瓣", "Petal"],
  glow: ["月光花", "Moonflower"],
  mushroom: ["雨菇", "Raincap"],
  herb: ["薄荷", "Mint"],
  frost: ["冰晶", "Frost"],
  perch: ["银鲈", "Perch"],
  koi: ["花鲤", "Koi"],
  eel: ["雾鳗", "Mist eel"],
  ray: ["星鳐", "Star ray"],
  trout: ["雪鳟", "Snow trout"],
  tea: ["热果茶", "Berry tea"],
  pie: ["蘑菇派", "Mushroom pie"],
  lamp: ["萤灯", "Glow lamp"],
  sail: ["轻帆", "Silk sail"],
  rod: ["铜鱼竿", "Copper rod"],
  bell: ["风铃", "Wind chime"],
} satisfies Record<string, [string, string]>;
export type Good = keyof typeof goods;
export type Cost = Partial<Record<Good, number>>;
export function list(cost: Cost, t: T) {
  return Object.entries(cost)
    .map(([k, n]) => t(...goods[k as Good]) + " × " + n)
    .join(" · ");
}
export function enough(s: Save, cost: Cost) {
  return Object.entries(cost).every(([k, n]) => (s.bag[k] || 0) >= n);
}
export function exchange(s: Save, cost: Cost, gain: Cost) {
  if (!enough(s, cost)) return false;
  for (const [k, n] of Object.entries(cost)) count(s.bag, k, -n);
  for (const [k, n] of Object.entries(gain)) count(s.bag, k, n);
  return true;
}
export const recipes: {
  item: Good;
  cost: Cost;
  once?: boolean;
  kitchen?: boolean;
  desc: [string, string];
}[] = [
  {
    item: "tea",
    cost: { berry: 2, herb: 1 },
    kitchen: true,
    desc: ["两分钟内走得更快", "Walk faster for two minutes"],
  },
  {
    item: "pie",
    cost: { mushroom: 1, berry: 1 },
    kitchen: true,
    desc: ["四分钟内走得更快", "Walk faster for four minutes"],
  },
  {
    item: "lamp",
    cost: { glow: 2, shell: 1 },
    once: true,
    desc: ["夜里照亮水面，也能引来萤火虫", "Light the lake and attract fireflies"],
  },
  { item: "sail", cost: { wood: 4, bloom: 2 }, once: true, desc: ["航速提高四分之一", "Sail 25% faster"] },
  {
    item: "rod",
    cost: { ore: 3, wood: 1 },
    once: true,
    desc: ["更容易抓准收线时机", "Wider fishing window"],
  },
  {
    item: "bell",
    cost: { shell: 4, ore: 2 },
    once: true,
    desc: ["小屋门口会挂起风铃", "Hang a chime at the cabin"],
  },
];
export function craft(s: Save, item: Good) {
  const r = recipes.find((a) => a.item === item);
  if (!r || (r.once && s.bag[item]) || !exchange(s, r.cost, { [item]: 1 })) return false;
  count(s.stats, "made");
  return true;
}
export function consume(s: Save, k: "tea" | "pie") {
  if (!exchange(s, { [k]: 1 }, {})) return false;
  s.buff = Math.max(s.buff, s.age) + (k === "tea" ? 120 : 240);
  return true;
}
export const prices: Partial<Record<Good, number>> = {
  perch: 3,
  koi: 6,
  eel: 8,
  ray: 12,
  trout: 8,
  shell: 2,
  mushroom: 5,
  glow: 4,
  ore: 3,
  berry: 1,
  wood: 1,
  herb: 2,
  bloom: 2,
  frost: 3,
};
export function tradePrice(s: Save, l: Land, b: Basin, id: Good, sell: boolean) {
  const n = prices[id] || 1;
  const route = b.routes.some((a) => l.key === a.from || l.key === a.to);
  const bonus = (s.bonds[l.zone] || 0) >= 3 || !!s.flags.fair;
  return sell
    ? n +
        (bonus ? 1 : 0) +
        (route && n > 2 ? 1 : 0) +
        (s.mail.pages.fishery &&
        s.mail.pages.buyer === 1 &&
        ["perch", "koi", "trout", "eel", "ray"].includes(id)
          ? 2
          : 0)
    : n +
        4 -
        (bonus ? 1 : 0) -
        (l.tier >= 2 || route ? 1 : 0) -
        (s.mail.pages.fishery && s.mail.pages.buyer === 2 ? 1 : 0);
}
export function trade(s: Save, l: Land, b: Basin, id: Good, sell: boolean) {
  const coin = tradePrice(s, l, b, id, sell);
  if (!prices[id] || !exchange(s, sell ? { [id]: 1 } : { coin }, sell ? { coin } : { [id]: 1 }))
    return false;
  count(s.stats, "trades");
  return true;
}
export type Fishing = { time: number; center: number; width: number; speed: number; catch: Good };
export const cursor = (f: Fishing) => (1 - Math.cos(f.time * f.speed)) * 0.5;
export function cast(s: Save, l: Land, c: Sky): Fishing {
  const roll = hash(s.seed + "/" + l.key + "/" + c.slot + "/" + count(s.stats, "casts"));
  const fish =
    c.winter && roll % 2
      ? "trout"
      : c.night && roll % 3 === 0
        ? "ray"
        : c.sky === "fog" || c.sky === "rain"
          ? "eel"
          : roll % 4 === 0 || l.wild === "reef"
            ? "koi"
            : "perch";
  return {
    time: 0,
    center: 0.26 + (roll % 45) / 100,
    width: s.bag.rod ? 0.34 : 0.23,
    speed: 2.25 + (roll % 8) * 0.15,
    catch: fish,
  };
}
export function reel(s: Save, f: Fishing) {
  if (f.time > 12 || Math.abs(cursor(f) - f.center) > f.width / 2) return false;
  count(s.stats, "caught");
  count(s.bag, f.catch);
  remember(s.species, f.catch);
  return true;
}
export const ability = {
  scope: ["星图镜 · 探索半径扩大", "Telescope · Wider chart"],
  lens: ["留影镜 · 野外印记奖励翻倍", "Camera · Double relic rewards"],
  gloss: ["译文镜 · 读懂雾中石碑", "Translator · Read the mist stone"],
  motor: ["叶轮 · 航速提高", "Impeller · Sail faster"],
} satisfies Record<string, [string, string]>;
export function power(e: Entry) {
  return e.ability === "译文"
    ? "gloss"
    : e.ability === "天文"
      ? "scope"
      : e.ability === "留影"
        ? "lens"
        : "motor";
}
export const edition = (e: Entry) =>
  e.id + "/" + e.status + "/" + e.island + "/" + e.index + "/" + e.kind + "/" + power(e);
export function inspect(s: Save, e: Entry) {
  const fresh = remember(s.books, edition(e));
  if (!fresh) return false;
  if (e.kind === "project" && e.status === "Live") s.flags[power(e)] = 1;
  else if (e.kind === "note") count(s.bag, "bloom", 2);
  else count(s.bag, e.kind === "project" ? "ore" : "coin", e.series ? 3 : 1);
  if (e.kind === "post" && s.flags["gift.lens"]) count(s.bag, "coin");
  count(s.bonds, e.zone);
  return true;
}
export function achievements(s: Save) {
  return [
    ["向水面出发", "Cast off", !!s.stats.sailed],
    ["五岛旅人", "Island hopper", s.seen.length >= 5],
    ["鲸群之友", "Whale song", !!s.flags.whale],
    ["海上的援手", "Lending an oar", !!s.flags.rescue],
    ["拾潮人", "Tide collector", s.stats.finds >= 8],
    ["夜钓客", "Stargazer", s.species.includes("ray")],
    ["四季渔夫", "Master angler", s.species.length === 5],
    ["手作匠", "Artisan", s.stats.made >= 3],
    ["湖畔知己", "Old friend", Object.values(s.bonds).some((n) => n >= 5)],
    ["探访白鹿", "On thin ice", s.seen.includes("snow")],
    ["萤火引路", "Firefly trail", s.seen.includes("moon")],
    ["八枚古印", "All eight seals", s.relics.length >= 8],
    ["湖上书签", "Book scout", s.books.length >= 3],
    ["守夜人", "Night watch", !!s.flags.beacon],
    ["归航灯会", "Homecoming", !!s.story.book?.festival],
    ["最后一班夜邮", "The last night post", !!s.mail.pages.dawn],
    [
      "一个都不落下",
      "Every shore",
      ["fishery", "works", "garden", "winter", "coach"].every((id) => s.mail.pages[id]),
    ],
    ["今天当乘客", "Off duty", !!s.stats.rides],
    ["湖畔信差", "Lake courier", !!s.stats.delivered],
    ["第一次代班", "First shift", !!s.stats.shifts],
    ["全线船长", "Every crossing", s.stats.stamps >= 48],
    [
      "街坊四邻",
      "A good neighbour",
      Object.keys(s.mail.pages).filter((id) => id.endsWith(".done")).length === 16,
    ],
  ] as [string, string, boolean][];
}
