import { hash, type Entry, type World, type Zone } from "../engine.ts";
import { type Good, power } from "./supplies.ts";
import type { T } from "./climate.ts";

type Words = [string, string];
type Tradition = {
  hall: Words;
  supply: Good;
  need: Good;
  request: Words;
  result: Words;
};
// Permanent, hand-authored activities remain playable with the model switched off.
export const customs: Record<Zone, Tradition> = {
  home: {
    hall: ["湖畔客厅", "Lakeside lounge"],
    supply: "tea",
    need: "wood",
    request: ["帮我修好窗框。", "Please mend the window."],
    result: ["窗户不再漏风。", "The draft is gone."],
  },
  study: {
    hall: ["装订铺", "Bindery"],
    supply: "tea",
    need: "wood",
    request: [
      "纸页总被风翻乱，能带根松枝给我做书签吗？",
      "The wind keeps turning the pages. Bring me pine for a bookmark?",
    ],
    result: ["松枝夹住了最喜欢的一页。", "The bookmark holds a favourite page."],
  },
  seo: {
    hall: ["海图室", "Chart house"],
    supply: "shell",
    need: "shell",
    request: [
      "海图卷起了边，能找枚彩贝压住它吗？",
      "The chart curls up. Can you weigh it down with a shell?",
    ],
    result: ["船长终于看清了航道的尽头。", "The skipper can see the end of the channel."],
  },
  indie: {
    hall: ["铸造间", "Foundry"],
    supply: "ore",
    need: "ore",
    request: [
      "图纸还缺个铜夹，能捎来一块铜矿吗？",
      "Could you bring ore for a brass clip to hold the plans?",
    ],
    result: ["新铜夹把图纸固定在了工作台上。", "A new clip holds the plans firmly to the bench."],
  },
  startup: {
    hall: ["商旅驿站", "Traders’ lodge"],
    supply: "pie",
    need: "berry",
    request: [
      "商队明早出发，能留颗野莓给赶路人吗？",
      "The caravan leaves at dawn. A berry for the road?",
    ],
    result: ["一包干粮已绑在行囊旁。", "Provisions are packed for the journey."],
  },
  ai: {
    hall: ["星历馆", "Star archive"],
    supply: "glow",
    need: "ore",
    request: [
      "星盘少了一颗配重，能找块铜矿吗？",
      "The astrolabe needs a counterweight. Bring some ore?",
    ],
    result: ["星盘又能平稳地转动了。", "The astrolabe turns smoothly again."],
  },
  life: {
    hall: ["花信茶寮", "Petal teahouse"],
    supply: "herb",
    need: "herb",
    request: [
      "这页想留一点夏天的气味。能找片薄荷吗？",
      "Could you bring mint to keep a little summer on this page?",
    ],
    result: ["翻开纸页就闻到了薄荷香。", "The page smells of fresh mint."],
  },
};
export const noteFavor = {
  need: "berry" as const,
  request: ["我想给这张花笺染色，可以借一颗野莓吗？", "May I use a berry to tint this little note?"],
  result: ["花笺染上了淡淡的霞色。", "The note is the colour of sunset."],
} satisfies Pick<Tradition, "need" | "request" | "result">;
export const stages: Record<NonNullable<Entry["workshop"]>, Words> = {
  shut: ["工坊歇业", "Shuttered workshop"],
  ivy: ["藤蔓爬窗", "Overgrown workshop"],
  ruin: ["工坊遗迹", "Workshop ruins"],
  relit: ["工坊复燃", "Reopened workshop"],
};
export function appearance(e: Entry, t: T) {
  if (e.kind === "note") return t("花笺", "Flower note");
  if (e.kind === "post") return e.series ? t("系列书卷", "Volume") : t("书卷", "Book");
  if (e.workshop) return t(...stages[e.workshop]);
  return e.status === "Live"
    ? t("运转的工坊", "Working workshop")
    : e.status === "Archived"
      ? t(...stages.shut)
      : t("施工台", "Workbench");
}
const output = { gloss: "tea", scope: "glow", lens: "shell", motor: "ore" } as const;
export const product = (e: Entry) =>
  e.status === "Live" && e.kind === "project" ? output[power(e)] : undefined;
type Favor = Pick<Tradition, "need" | "request" | "result">;
const motifs: Record<string, Favor> = {
  译文: {
    need: "wood",
    request: [
      "这几行译文总和原文错开。能给我一根松枝，削把对行尺吗？",
      "The translation slips out of line. A pine twig for a reading guide?",
    ],
    result: [
      "对行尺沿着纸面滑动，终于读通了最后一句。",
      "The guide slid down the page. The last line finally made sense.",
    ],
  },
  天文: {
    need: "ore",
    request: [
      "星图上少了北边那颗星。能借块铜矿敲出个亮点吗？",
      "The northern star is missing. Could we hammer a dot from some ore?",
    ],
    result: [
      "新星在纸上闪光，夜航的人又有了方向。",
      "The new star glints on the chart. Sailors know their way again.",
    ],
  },
  留影: {
    need: "shell",
    request: [
      "照片上有片暗影。帮我捡枚彩贝，把窗外的光反到相纸上吧。",
      "A shadow fell on the print. Find a shell to reflect light onto it?",
    ],
    result: ["暗影里露出了一艘小船的轮廓。", "A small boat emerged from the shadow."],
  },
  sequel: {
    need: "berry",
    request: [
      "两卷封皮太像了，帮我用野莓汁给续卷印个记号吧。",
      "These covers look alike. Could we stamp the sequel with berry juice?",
    ],
    result: ["读者一眼就能找到下一卷了。", "Readers can now spot the next volume."],
  },
  fair: {
    need: "herb",
    request: [
      "今晚有人通宵读书，能给茶壶添一片薄荷吗？",
      "Readers will stay up all night. Some mint for the pot?",
    ],
    result: [
      "茶水冒起热气，长桌前又多了几盏灯。",
      "Steam rises as new lamps appear at the long table.",
    ],
  },
  note: {
    need: "shell",
    request: [
      "想把花笺挂在窗边，能找枚彩贝做坠子吗？",
      "A shell to weigh down this note by the window?",
    ],
    result: ["风一吹，贝壳便轻轻敲响窗框。", "The shell taps against the window in the breeze."],
  },
};
export function favor(e: Entry): Favor | undefined {
  if (e.kind === "project") return;
  if (e.kind === "note") return hash(e.id) % 2 ? noteFavor : motifs.note;
  if (Object.hasOwn(motifs, e.ability)) return motifs[e.ability];
  if (e.series && e.chapter > 1) return e.chapter % 2 === 0 ? motifs.sequel : motifs.fair;
  return customs[e.zone];
}
export const hallSite = { x: -65, y: -30 };
export const thresholds = [2, 3, 5];
export function stableKey(text: string) {
  return hash(text).toString(36) + "." + hash("lake/" + text).toString(36);
}
export type Colony = { id: string; zone: Zone; name: string; size: number; level: number };
export function hallName(c: Colony, t: T) {
  if (c.level === 0) return t("首卷", "First volume");
  if (c.level === 1) return t("共读书架", "Shared shelf");
  return t(...customs[c.zone].hall) + (c.level === 3 ? t(" · 灯会", " · Lantern fair") : "");
}
export type Bond = { id: string; a: Entry; b: Entry; via: "project" | "series" | "tag" };
export const reason = (r: Bond, t: T) =>
  r.via === "project"
    ? t("关联作品", "Linked project")
    : r.via === "series"
      ? t("同一系列", "Same series")
      : t("共同标签", "Shared tag");
export const other = (r: Bond, e: Entry) => (r.a === e ? r.b : r.a);
export function neighborhood(w: World) {
  const items = new Map(w.items.map((e) => [e.id, e]));
  const chapters = new Map<string, Colony>(),
    groups = new Map<string, Colony>(),
    halls = new Map<string, Colony>();
  for (const e of w.items) {
    if (!e.series) continue;
    const id = e.zone + "." + stableKey(e.series);
    const c = groups.get(id) ?? { id, zone: e.zone, name: e.series, size: 0, level: 0 };
    c.size++;
    c.level = thresholds.filter((n) => c.size >= n).length;
    groups.set(id, c);
    chapters.set(e.id, c);
  }
  for (const e of w.items) {
    const c = chapters.get(e.id),
      old = halls.get(e.island);
    if (c && c.level && (!old || c.size > old.size || (c.size === old.size && c.id < old.id)))
      halls.set(e.island, c);
  }
  const bonds = new Map<string, Bond>(),
    links = new Map<string, Bond[]>();
  function link(a: Entry | undefined, b: Entry | undefined, via: Bond["via"]) {
    if (!a || !b || a.zone === b.zone || a.status === "Archived" || b.status === "Archived") return;
    const id = stableKey([a.id, b.id].sort().join("/"));
    if (bonds.has(id)) return;
    const bond = { a, b, id, via };
    bonds.set(id, bond);
    for (const e of [a, b]) {
      const list = links.get(e.id) ?? [];
      list.push(bond);
      links.set(e.id, list);
    }
  }
  for (const lane of w.lanes)
    for (const l of lane.links)
      if (l.type !== "harbor") link(items.get(l.via[0]), items.get(l.via[1]), l.type);
  for (const e of w.items) if (e.peer) link(e, items.get(e.peer), "tag");
  return { items, chapters, groups, halls, bonds, links };
}
export type Neighborhood = ReturnType<typeof neighborhood>;
