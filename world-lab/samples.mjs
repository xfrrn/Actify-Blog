import { districts, regions, hash } from "../src/lib/world/engine.ts";

const first = [
  ["project", "Obsidian PDF 划词翻译", "indie", ["Obsidian", "翻译", "TypeScript"]],
  ["post", "我的网站，怎么才能被人找到？", "seo", ["独立站", "搜索"]],
  ["post", "把阅读留在一页 PDF 里", "indie", ["Obsidian", "翻译"], "p1"],
  ["post", "一个小工具的第一位海外用户", "seo", ["出海", "插件"], "p1"],
  ["post", "用星图理解向量检索", "ai", ["向量", "AI"]],
  ["note", "晚风吹过湖畔", "life", ["夏夜"]],
  ["post", "从零整理我的论文库", "study", ["论文", "笔记"]],
  ["post", "有了第一个想付费的人", "startup", ["创业"]],
  ["post", "怎样让翻译少等一秒", "indie", ["性能", "翻译"], "p1"],
  ["post", "凌晨三点的实验记录", "study", ["笔记"]],
];
const subjects = {
  indie: ["给插件换一个图标", "重写编辑器", "离线阅读", "开源组件", "给旧代码补测试"],
  seo: ["搜索词复盘", "站点地图实践", "从索引到点击", "关键词的长尾", "跨语言搜索"],
  study: ["读书笔记", "我的研究方法", "文献整理", "写作手记", "数字花园"],
  life: ["一场雨后的散步", "窗边的猫", "旅行手记", "春天的第一朵花", "日落以前"],
  startup: ["第一份账单", "用户访谈", "做一个小产品", "创业手记", "工作室周报"],
  ai: ["长文摘要实验", "模型评测", "从照片到星图", "向量检索", "提示词笔记"],
};
export function sample(index) {
  const [type, title, z, tags, project] = first[index] || [];
  const zone = z || districts[(index + Math.floor(index / 41)) % districts.length];
  const name = title || subjects[zone][hash("text/" + index) % 5] + " · " + (index + 1);
  const slug = "p" + (index + 1),
    id = "sample-" + String(index + 1).padStart(5, "0");
  if (type === "project")
    return { id, kind: "projects", slug, published: { name, technologies: tags, status: "Live" } };
  const chapter = index === 6 ? 1 : index === 9 ? 2 : 0;
  return {
    id,
    kind: "posts",
    slug,
    published: {
      zh: {
        title: name,
        tags: tags || [regions[zone].category],
        category: "@" + zone,
        note: type === "note" || (!type && zone === "life"),
        series: chapter ? "读研的第一年" : "",
        chapter,
        project: project || "",
      },
    },
  };
}
export const samples = (n) => Array.from({ length: n }, (_, i) => sample(i));

// Append only. Keep edits and reserved addresses even when a sample was withdrawn.
export function grow(records, count) {
  const ids = new Set(records.map((r) => r.id)),
    slugs = new Set(records.map((r) => r.slug));
  const added = [];
  for (let i = 0; added.length < count; i++) {
    const row = sample(i);
    if (!ids.has(row.id) && !slugs.has(row.slug)) added.push(row);
  }
  return [...records, ...added];
}
