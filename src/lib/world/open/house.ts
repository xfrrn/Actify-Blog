import { type Save, count } from "./save.ts";
import { line } from "./script.ts";
import { type Cost, exchange } from "./supplies.ts";
import { point } from "./geography.ts";

export const tables = [point(-35, -32), point(35, -32), point(-42, 49), point(43, 49)];
export const spots = [
  "窗下左侧|West window",
  "窗下右侧|East window",
  "门边左侧|Left of door",
  "门边右侧|Right of door",
].map(line);
export const builds: { name: string; desc: string; pay: Cost }[] = [
  {
    name: "修好屋檐|Repair the eaves",
    desc: "补好漏雨的瓦片，添置两张窗边小桌。|Stop the leaks and build two window tables.",
    pay: { wood: 2, ore: 1 },
  },
  {
    name: "扩建廊台|Build a porch",
    desc: "在门口加两个陈列台，长椅旁添灯。|Two more stands by the door and a lamp by the bench.",
    pay: { wood: 3, shell: 2 },
  },
  {
    name: "挂牌湖畔邮局|Open a post office",
    desc: "挂出邮局招牌。每天第一位来信的邻居会送一份早点。|Mount the post office sign. A neighbour leaves breakfast each day.",
    pay: { wood: 4, ore: 2, coin: 8 },
  },
];
export const decor = [
  ["漂流瓶花瓶|Bottle vase", "捞到一只漂流瓶|Read a bottle", (s: Save) => !!s.stats["saw.bottle"]],
  ["掌心邮船|Model ferry", "送出第一封信|Deliver the first letter", (s: Save) => !!s.mail.pages.deliver],
  ["桌上灯塔|Table lighthouse", "夜航灯塔复航|Restore the lighthouse", (s: Save) => !!s.mail.pages.moored],
  ["三卷梨树书|Pear trilogy", "让书店重新开张|Reopen the bookshop", (s: Save) => !!s.mail.pages.open],
  ["蓝白鱼缸|Fish bowl", "钓到两种鱼|Catch two kinds of fish", (s: Save) => s.species.length >= 2],
  ["水晶星鲸|Crystal whale", "遇见星鲸|Befriend a whale", (s: Save) => !!s.flags.whale],
  ["小鸭木雕|Wooden duck", "救出小鸭|Free the duckling", (s: Save) => !!s.flags.duck],
  ["星灯|Star lamp", "登上流萤洲|Visit Firefly Haven", (s: Save) => s.seen.includes("moon")],
  ["白鹿雪景球|Snow globe", "见到白鹿岬|Explore Whitehart Cape", (s: Save) => s.seen.includes("snow")],
  ["黄铜邮戳|Brass stamp", "拓下八枚古印|Find eight seals", (s: Save) => s.relics.length >= 8],
  [
    "四季挂钟|Season clock",
    "参加四场不同庆典|Join four different festivals",
    (s: Save) => Object.keys(s.flags).filter((k) => k.startsWith("festival.")).length >= 4,
  ],
  ["最后的信|Last letter", "完成最后一班夜邮|Complete the night post", (s: Save) => !!s.mail.pages.dawn],
] as const;
export const houseLevel = (s: Save) => Math.min(3, s.flags.cabin || 0);
export function upgrade(s: Save, level: number) {
  if (
    s.port !== "home" ||
    !s.room ||
    s.sailing ||
    houseLevel(s) !== level ||
    !builds[level] ||
    !exchange(s, builds[level].pay, {})
  )
    return false;
  count(s.flags, "cabin");
  return true;
}
export function placeDecor(s: Save, index: number, id: number) {
  if (
    !s.room ||
    s.port !== "home" ||
    s.sailing ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= Math.min(4, houseLevel(s) * 2)
  )
    return false;
  if (id !== 0 && !decor[id - 1]?.[2](s)) return false;
  const slots = s.mail.furnishings;
  const old = slots.indexOf(id);
  if (id && old !== -1) slots[old] = slots[index];
  slots[index] = id;
  return true;
}
export function breakfast(s: Save, day: number) {
  if (!s.room || s.port !== "home" || houseLevel(s) < 3 || s.flags.breakfast === day) return false;
  s.flags.breakfast = day;
  count(s.bag, day % 2 ? "tea" : "pie");
  return true;
}
