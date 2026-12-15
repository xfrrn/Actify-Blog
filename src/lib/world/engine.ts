// Shared by the local simulator and the published reader.
// No CMS calls, clock, wall-time ordering, random global state or Markdown parsing.
import type { ContentRecord, ProjectData, Translation } from "../cms-types.ts";
import type { Legend } from "../lake-ai/contract.ts";

type Edition = Pick<Translation, "title" | "tags" | "category" | "note" | "series" | "chapter" | "project">;
type Work = Pick<ProjectData, "name" | "technologies" | "status">;
type Source<K extends "posts" | "projects", T> = Pick<ContentRecord<K>, "id" | "kind" | "slug"> & {
  deletedAt?: string | null;
  published: T | null;
};
export type Snapshot = Source<"posts", { zh?: Edition; en?: Edition }> | Source<"projects", Work>;

export const regions = {
  home: {
    name: "湖畔小屋",
    category: "起点",
    x: 510,
    y: 431,
    angle: 0,
    color: "#ffd697",
    detail: "小屋的窗户总亮着。每一条新航线，都从门前的木栈桥出发。",
  },
  seo: {
    name: "远灯港",
    category: "出海 SEO",
    x: 167,
    y: 315,
    angle: 210,
    color: "#ffb478",
    detail: "来自海外的消息沿着光束抵达港口，航海日志记下每一次搜索实验。",
  },
  indie: {
    name: "晶石工坊",
    category: "独立开发",
    x: 832,
    y: 300,
    angle: 330,
    color: "#bdb2ff",
    detail: "新工具在这里开工。作品投入使用后，门前的风车开始转动。",
  },
  ai: {
    name: "观星台",
    category: "AI 技术",
    x: 509,
    y: 210,
    angle: 270,
    color: "#9fdafe",
    detail: "穹顶下的星图记录模型和实验，夜空替每次探索保留一个坐标。",
  },
  startup: {
    name: "风帆集市",
    category: "创业记录",
    x: 912,
    y: 483,
    angle: 30,
    color: "#f8c084",
    detail: "创业的起落留在商队的手账里，偶尔也有远方的旅人带来新线索。",
  },
  study: {
    name: "藏书林",
    category: "学习笔记",
    x: 273,
    y: 587,
    angle: 150,
    color: "#95e4c7",
    detail: "林间的小书屋收藏笔记。同一系列的章节依次排在书架上。",
  },
  life: {
    name: "花信屿",
    category: "生活随笔",
    x: 715,
    y: 609,
    angle: 90,
    color: "#ffaec5",
    detail: "写下的日常随风落在小岛上，短记在树下开成一簇簇小花。",
  },
} as const;
export type Zone = keyof typeof regions;
export const districts = Object.keys(regions).filter((k) => k !== "home") as Exclude<Zone, "home">[];
const aliases = new Map<string, Zone>([
  ["global seo", "seo"],
  ["seo 实验", "seo"],
  ["seo lab", "seo"],
  ["indie development", "indie"],
  ["ai technology", "ai"],
  ["startup journal", "startup"],
  ["study notes", "study"],
  ["life", "life"],
]);
for (const z of districts) {
  aliases.set(z, z);
  aliases.set(regions[z].category.toLowerCase(), z);
}
export const capacity = 32;
export const levels = [1, 3, 10, 20, 30];
export const phases = ["营地", "村落", "小镇", "繁镇", "城邦"];
export type Slot = { id: string; zone: Zone; index: number };
export type Ledger = { version: 1; seed: number; slots: Slot[] };
export type Entry = {
  workshop?: "shut" | "ivy" | "ruin" | "relit";
  peer?: string;
  legend?: Legend;
  district?: { key: string; name: string; order: number };
  imprint?: string;
  id: string;
  slug: string;
  kind: "post" | "note" | "project";
  title: string;
  tags: string[];
  languages: string[];
  zone: Zone;
  source: string;
  project: string;
  series: string;
  chapter: number;
  status: string;
  ability: string;
  island: string;
  object: string;
  index: number;
};
export type Island = {
  key: string;
  zone: Zone;
  page: number;
  name: string;
  x: number;
  y: number;
  tier: number;
  style: number;
  items: Entry[];
  abilities: string[];
};
export type Lane = {
  a: string;
  b: string;
  links: { type: "harbor" | "project" | "series"; via: string[] }[];
};
export type World = { ledger: Ledger; islands: Island[]; lanes: Lane[]; items: Entry[] };

export function hash(s: string) {
  let n = 2166136261;
  for (let i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  return (n ^ (n >>> 15)) >>> 0;
}
export function rng(seed: number) {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function normalize(row: Snapshot): Entry | null {
  if (row.deletedAt || !row.published) return null;
  let kind: Entry["kind"], title, tags, zone: Zone, source, languages;
  let project = "",
    series = "",
    chapter = 0,
    status = "";
  if (row.kind === "projects") {
    const p = row.published;
    kind = "project";
    title = p.name;
    tags = p.technologies || [];
    status = p.status || "";
    zone = "indie";
    source = "作品入驻工坊";
    languages = ["zh", "en"];
  } else {
    // One entity per content id, even if both translations are public.
    const p = row.published.zh || row.published.en;
    if (!p) return null;
    languages = Object.keys(row.published).filter((k) => row.published?.[k as "en" | "zh"]);
    title = p.title;
    tags = p.tags || [];
    const code = (p.category || "").replace(/^@/, "").trim().toLowerCase();
    const note = p.note || [code, ...tags].some((tag) => /^(短记|随笔|notes?|moments)$/i.test(tag.trim()));
    kind = note ? "note" : "post";
    project = p.project || "";
    series = (p.series || "").trim();
    chapter = p.chapter || 0;
    const category = aliases.get(code);
    zone = category || (note ? "life" : project ? "indie" : "study");
    source = category
      ? "分类「" + regions[zone].category + "」"
      : note
        ? "短记归入生活随笔"
        : project
          ? "随关联作品入驻"
          : "未识别分类，暂存藏书林";
  }
  if (!title?.trim()) return null;
  const hint = [title, ...tags].join(" ");
  const ability =
    status === "Archived"
      ? ""
      : /翻译|translat/i.test(hint)
        ? "译文"
        : /星空|天文|观星/.test(hint)
          ? "天文"
          : /摄影|照片/.test(hint)
            ? "留影"
            : "";
  const object =
    kind === "project"
      ? { Building: "施工台", Live: "运转的工坊", Archived: "旧址铭牌" }[status] || "工具台"
      : kind === "note"
        ? "花笺"
        : series
          ? "系列书卷"
          : {
              seo: "航海日志",
              indie: "设计图",
              startup: "商队手账",
              study: "藏书",
              life: "明信片",
              ai: "星图",
              home: "日记",
            }[zone];
  return {
    id: row.id,
    slug: row.slug,
    kind,
    title,
    tags: [...tags],
    source,
    zone,
    languages,
    project,
    series,
    chapter,
    status,
    ability,
    object,
    island: "",
    index: 0,
  };
}

export function place(zone: Zone, page: number, seed: number): Island {
  const config = regions[zone],
    key = page ? zone + "-" + page : zone;
  const style = hash(seed + "/" + key);
  const rand = rng(style);
  let x: number = config.x,
    y: number = config.y;
  if (page > 0) {
    // Two sites per sector in each new ring. The addresses of old sites never depend on total count.
    const ring = Math.floor((page - 1) / 2),
      radius = 711 + ring * 277;
    const a = ((config.angle + (page % 2 ? -15 : 15) + (rand() - 0.5) * 7) * Math.PI) / 180;
    x = 530 + radius * Math.cos(a);
    y = 406 + radius * 0.78 * Math.sin(a);
  }
  if (zone !== "home") {
    x += (rand() - 0.5) * 26;
    y += (rand() - 0.5) * 18;
  }
  const suffix = ["月湾", "北岬", "潮汐", "松风", "拾星", "晨雾", "晚舟"];
  const name = config.name + (page ? " · " + suffix[style % 7] + " " + page : "");
  return {
    key,
    name,
    x: Math.round(x),
    y: Math.round(y),
    zone,
    page,
    style,
    tier: 0,
    items: [],
    abilities: [],
  };
}

export function generate(
  records: Snapshot[],
  prior: Ledger = { version: 1, seed: 5129, slots: [] },
): World {
  return assemble(
    records.map(normalize).filter((e) => e !== null),
    prior,
  );
}

// Only the fields used by the player and occupied public berths cross to the browser.
export type PublicEntry = Pick<
  Entry,
  | "workshop"
  | "peer"
  | "legend"
  | "district"
  | "imprint"
  | "id"
  | "slug"
  | "kind"
  | "title"
  | "languages"
  | "zone"
  | "project"
  | "series"
  | "chapter"
  | "status"
  | "ability"
  | "index"
>;
export function fromPublished(entries: PublicEntry[]): World {
  return assemble(
    entries.map((e) => ({ ...e, tags: [], source: "", object: "", island: "" })),
    { version: 1, seed: 5129, slots: entries.map((e) => ({ id: e.id, index: e.index, zone: e.zone })) },
  );
}
function assemble(items: Entry[], prior: Ledger): World {
  if (prior.version !== 1 || !Number.isSafeInteger(prior.seed)) throw Error("无法读取这个版本的世界存档");
  const slots = prior.slots.map((row) => ({ ...row }));
  const reservations = new Map<string, Slot>(),
    occupied = new Set<string>(),
    next = new Map<Zone, number>();
  function reserve(slot: Slot) {
    const k = slot.zone + "/" + slot.id,
      addr = slot.zone + ":" + slot.index;
    if (
      reservations.has(k) ||
      occupied.has(addr) ||
      !districts.some((z) => z === slot.zone) ||
      !Number.isSafeInteger(slot.index) ||
      slot.index < 0 ||
      slot.index > 1000000 ||
      !slot.id
    )
      throw Error("地标地址重复或无效");
    reservations.set(k, slot);
    occupied.add(addr);
    next.set(slot.zone, Math.max(next.get(slot.zone) || 0, slot.index + 1));
  }
  slots.forEach(reserve);
  if (new Set(items.map((e) => e.id)).size !== items.length) throw Error("重复的内容编号");
  const sites = new Map<string, Island>();
  function site(z: Zone, page = 0) {
    const key = page ? z + "-" + page : z;
    if (!sites.has(key)) sites.set(key, place(z, page, prior.seed));
    return sites.get(key)!;
  }
  site("home");
  // A deterministic order when a batch arrives without a publication history.
  const additions = items
    .filter((e) => !reservations.has(e.zone + "/" + e.id))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const item of additions) {
    const slot = { zone: item.zone, id: item.id, index: next.get(item.zone) || 0 };
    reserve(slot);
    slots.push(slot);
  }
  for (const e of items) {
    const n = reservations.get(e.zone + "/" + e.id)!.index;
    const island = site(e.zone, Math.floor(n / capacity));
    e.island = island.key;
    e.index = n % capacity;
    island.items.push(e);
  }
  const islands = Array.from(sites.values()).sort(
    (a, b) => a.page - b.page || a.key.localeCompare(b.key, "en"),
  );
  for (const island of islands) {
    island.items.sort((a, b) => a.index - b.index);
    island.tier = levels.filter((n) => island.items.length >= n).length;
    island.abilities = [...new Set(island.items.map((e) => e.ability).filter(Boolean))];
  }
  const routes = new Map<string, Lane>();
  function connect(a: string, b: string, type: "harbor" | "project" | "series", via: string[] = []) {
    if (a === b) return;
    const [left, right] = [a, b].sort(),
      key = left + "/" + right;
    if (!routes.has(key)) routes.set(key, { a: left, b: right, links: [] });
    routes.get(key)!.links.push({ type, via });
  }
  // Reconnect across empty berths after withdrawals. No orphaned islands.
  for (const z of districts) {
    let hub = "home";
    for (const i of islands.filter((x) => x.zone === z)) {
      const inner = z + "-" + (i.page - 2);
      connect(i.page > 2 && sites.has(inner) ? inner : hub, i.key, "harbor");
      if (!i.page) hub = i.key;
    }
  }
  const workshops = new Map(
    items.filter((e) => e.kind === "project" && e.status !== "Archived").map((e) => [e.slug, e]),
  );
  const series = new Map<string, Entry[]>();
  for (const e of items) {
    const p = workshops.get(e.project);
    if (p) connect(e.island, p.island, "project", [e.id, p.id]);
    if (e.series) {
      if (!series.has(e.series)) series.set(e.series, []);
      series.get(e.series)!.push(e);
    }
  }
  for (const chapters of series.values()) {
    chapters.sort((a, b) => a.chapter - b.chapter || a.id.localeCompare(b.id, "en"));
    for (let j = 1; j < chapters.length; j++) {
      const a = chapters[j - 1],
        b = chapters[j];
      connect(a.island, b.island, "series", [a.id, b.id]);
    }
  }
  return { ledger: { version: 1, seed: prior.seed, slots }, islands, lanes: [...routes.values()], items };
}

export function itinerary(world: World, start: string, goal: string) {
  const queue = [start],
    prev = new Map([[start, ""]]);
  for (const at of queue) {
    if (at === goal) break;
    for (const { a, b } of world.lanes) {
      const next = a === at ? b : b === at ? a : "";
      if (next && !prev.has(next)) {
        prev.set(next, at);
        queue.push(next);
      }
    }
  }
  if (!prev.has(goal)) return [];
  const path: string[] = [];
  for (let k = goal; k; k = prev.get(k)!) path.push(k);
  return path.reverse();
}
