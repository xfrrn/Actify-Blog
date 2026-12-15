import { type Save, count } from "./save.ts";
import { type Sky } from "./climate.ts";
import { type Cost, exchange } from "./supplies.ts";
import { line } from "./script.ts";
import { solves } from "./puzzles.ts";
import { add, point, distance, type Land } from "./geography.ts";
import type { Lake } from "./simulation.ts";

export type Fair = {
  id: string;
  key: string;
  name: string;
  prompt: string;
  end: string;
  colour: string;
  pay?: Cost;
  gift: Cost;
  puzzle?: string;
  catch?: boolean;
  night?: boolean;
};
export const calendar: Fair[] = [
  {
    id: "seed",
    key: "life",
    name: "春种日|Seed day",
    colour: "#f6a2ba",
    prompt:
      "把野莓种在花信屿，给下一位旅人留一棵树。|Put a berry in the ground at Bloom Isle for the next traveller.",
    pay: { berry: 1 },
    gift: { herb: 3, coin: 3 },
    end: "名字写在小木牌上。明年春天，再看它开花。|A name on a little sign. Watch the orchard bloom next spring.",
  },
  {
    id: "kite",
    key: "study",
    name: "纸鸢会|Kite fair",
    colour: "#f7dc88",
    prompt: "选好红蓝线的先后顺序，把孩子们的风筝放上天。|Weave the kite string for the children.",
    puzzle: "weaving",
    gift: { shell: 3 },
    end: "风筝的影子从书屋的窗子上一掠而过。|A kite slips past the bookshop window.",
  },
  {
    id: "net",
    key: "marsh",
    name: "开渔节|First catch",
    colour: "#80f1c4",
    prompt: "带一尾银鲈、花鲤或其他湖鱼，参加放生仪式。|Bring any fish for the ceremonial release.",
    catch: true,
    gift: { coin: 10 },
    end: "水花落下，涟漪一圈圈远去。|The ripples spread all the way across the bay.",
  },
  {
    id: "stars",
    key: "ai",
    name: "夏夜观星|Summer skies",
    colour: "#bdbbff",
    night: true,
    prompt: "夜里登上观星台，跟随小星指出的星座。|At night follow Star’s directions across the sky.",
    puzzle: "stars",
    gift: { glow: 3 },
    end: "一颗流星落进了你伸开的掌心。|A streak of starlight lands in your palm.",
  },
  {
    id: "oven",
    key: "orchard",
    name: "秋收长桌|Harvest supper",
    colour: "#ffb762",
    prompt: "每人捎两颗野莓。等梨烤得焦黄，大家坐下来分。|Two berries from each guest for the baked pears.",
    pay: { berry: 2 },
    gift: { pie: 2 },
    end: "空盘子还在冒热气。|Steam curls off the empty dishes.",
  },
  {
    id: "boats",
    key: "startup",
    name: "百舟灯市|Lantern market",
    colour: "#ff9674",
    night: true,
    prompt: "送一朵月光花给船上的摊主。灯市夜里开。|Bring a moonflower to the floating market after dark.",
    pay: { glow: 1 },
    gift: { coin: 12 },
    end: "今晚每一条回家的船，都有花香。|Each boat carries the scent of flowers tonight.",
  },
  {
    id: "ice",
    key: "snow",
    name: "冰上合奏|Ice choir",
    colour: "#a0e2ff",
    prompt: "一起来给冰桥另一头的人奏一段小曲。|Play a tune across the ice.",
    puzzle: "bells",
    gift: { frost: 4, tea: 2 },
    end: "一串铃声从南岸传回来。|A string of bells answers from the south.",
  },
  {
    id: "new",
    key: "home",
    name: "围炉守岁|Hearth night",
    colour: "#ff8262",
    night: true,
    prompt: "在小屋门外添一根松枝，和邻居们一起守岁。|Bring pine to the cabin bonfire after dark.",
    pay: { wood: 1 },
    gift: { pie: 1, coin: 12 },
    end: "火炉烧得很旺，屋里的椅子全搬出来了。|The hearth roars and every chair comes out.",
  },
];
export const fairPoint = (l: Land) => add(l, point(22, 63));
export function today(c: Sky) {
  const day = (c.day - 1) % 3;
  return calendar.filter((_, i) => i >> 1 === c.season && Math.abs(day - (i % 2) * 2) < 2);
}
export function ticket(s: Save, f: Fair, c: Sky) {
  return s.flags["festival." + f.id] === 1 + Math.floor((c.day - 1) / 12);
}
export function admission(s: Save, f: Fair): Cost {
  if (!f.catch) return f.pay || {};
  const k = (["koi", "eel", "ray", "perch", "trout"] as const).find((id) => !!s.bag[id]) || "perch";
  return { [k]: 1 };
}
export function joinFair(g: Lake, f: Fair, seq: number[]) {
  const { s, c } = g;
  if (
    s.mail.night !== null ||
    s.sailing ||
    s.room ||
    s.port !== f.key ||
    distance(s.at, fairPoint(g.land)) > 24 ||
    !today(c).includes(f) ||
    ticket(s, f, c) ||
    (f.night && !c.night) ||
    (f.puzzle && !solves(f.puzzle, seq)) ||
    !exchange(s, admission(s, f), f.gift)
  )
    return false;
  s.flags["festival." + f.id] = 1 + Math.floor((c.day - 1) / 12);
  count(s.stats, "fairs");
  count(s.bonds, g.land.zone);
  g.cue("fair");
  g.say(g.t(...line(f.end)));
  return true;
}
