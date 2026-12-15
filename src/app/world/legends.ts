import type { Lake } from "@/lib/world/open/simulation";
import { hash } from "@/lib/world/engine";
import { goods } from "@/lib/world/open/supplies";
import {
  advanceTale,
  atMarker,
  actions,
  focus,
  gifts,
  lines,
  locate,
  progress,
  waypoint,
  type Tale,
} from "@/lib/world/open/legends";
import type { Option, Panel } from "./visits";

function pin(g: Lake, a: Tale): Option {
  return {
    label: g.t("标记方向", "Set bearing"),
    detail: locate(g, a),
    do() {
      focus(g, a);
      g.say(locate(g, a));
    },
  };
}
export function talePanel(g: Lake, a: Tale): Panel {
  const { t, s } = g,
    { story, entry } = a,
    words = lines(g, a),
    { n } = waypoint(g, a);
  const opts: Option[] = [];
  const prior = story.previous ? g.legends.get(story.previous) : undefined;
  const bonus = !!prior && progress(s, prior.story) === 3;
  const tags = [entry.title];
  const material = t(...goods[story.material]);
  const node: Panel = {
    kind: "tale",
    overline: words.npc + " · " + (n === 3 ? t("已完成", "Complete") : n + 1 + "/3"),
    title: words.title,
    tags,
    options: opts,
    body:
      n === 0
        ? words.request
        : n === 1
          ? words.request + "\n\n" + locate(g, a)
          : n === 2
            ? words.discovery
            : words.ending + "\n\n" + words.thread,
  };
  if (n === 0 && prior) {
    const pre = lines(g, prior);
    node.body =
      t("前篇 · ", "Previously · ") + pre.title + (bonus ? "\n" + pre.thread : "") + "\n\n" + node.body;
  }
  if (n >= 2) tags.push(words.item, t(...gifts[story.tool]));
  if (n === 1) tags.push(material + " × " + (s.bag[story.material] || 0));
  function puzzle(hint: boolean): Panel {
    const cards = [words.answer, words.other];
    if (hash(story.ref + "/" + s.seed) % 2) cards.reverse();
    return {
      kind: "tale",
      overline: words.item,
      title: words.question,
      body: hint
        ? t("再看看路上找到的线索。", "Take another look at the clue.") + "\n" + words.discovery
        : words.discovery,
      options: cards.map((label) => ({
        label,
        do() {
          if (label !== words.answer) return puzzle(true);
          if (!advanceTale(g, a, 2)) return talePanel(g, a);
          const result = talePanel(g, a);
          result.tags?.push(
            t("铜币 × 3", "Coins × 3") + (bonus ? t(" · 续篇彩贝 × 1", " · Sequel shell × 1") : ""),
          );
          return result;
        },
      })),
    };
  }
  if (n !== 3) {
    if (atMarker(g, a)) {
      const missing = n === 1 && !s.bag[story.material];
      opts.push({
        label:
          n === 0
            ? t("接下委托", "Accept request")
            : n === 1
              ? t("制作", "Craft ") + words.item
              : t(...actions[story.tool]),
        detail:
          n === 0
            ? g.name(g.b.lookup.get(story.destination)!) + " · " + material + " × 1"
            : n === 1
              ? missing
                ? t("先在岸上采集一份材料", "Gather the material on shore")
                : t("消耗", "Use ") + material + " × 1"
              : words.item,
        disabled: missing,
        do() {
          if (n === 2) return puzzle(false);
          if (!advanceTale(g, a, n)) return talePanel(g, a);
          return {
            title: n === 0 ? words.title : words.item,
            overline: n === 0 ? words.npc : t("获得新工具", "Tool acquired"),
            body:
              (n === 0
                ? t("带一份", "Bring one ") +
                  material +
                  t("，寻找岸边的蓝色工台。", " to the blue bench on shore.")
                : words.discovery) +
              "\n\n" +
              locate(g, a),
            tags: n === 1 ? [t(...gifts[story.tool])] : [],
            options: [
              {
                label: t("沿金色方向标出发", "Follow the gold arrow"),
                do() {
                  g.say(locate(g, a));
                },
              },
            ],
          };
        },
      });
    } else opts.push(pin(g, a));
    if (s.mail.errand === story.ref)
      opts.push({
        label: t("暂时取消引导", "Stop tracking"),
        do() {
          focus(g);
        },
      });
  }
  if (n === 3) {
    for (const next of g.legends.values())
      if (next.story.previous === story.ref)
        opts.push({
          label: t("续篇 · ", "Next · ") + lines(g, next).title,
          do: () => talePanel(g, next),
        });
  }
  opts.push({ label: t("查看所有奇遇", "All lake tales"), do: () => taleBook(g) });
  return node;
}
export function taleBook(g: Lake, page = 0): Panel {
  const { t, s } = g;
  const list = [...g.legends.values()];
  const rank = (a: Tale) => (s.mail.errand === a.story.ref ? 0 : [2, 1, 1, 3][progress(s, a.story)]);
  list.sort((a, b) => rank(a) - rank(b));
  const opts: Option[] = list.slice(page * 10, page * 10 + 10).map((a) => {
    const n = progress(s, a.story);
    return {
      label: (n === 3 ? "✓ " : s.mail.errand === a.story.ref ? "✦ " : "") + lines(g, a).title,
      detail: (n === 3 ? t("已完成", "Complete") : locate(g, a)) + " · " + a.entry.title,
      do: () => talePanel(g, a),
    };
  });
  if (page) opts.push({ label: t("上一页", "Previous"), do: () => taleBook(g, page - 1) });
  if ((page + 1) * 10 < list.length)
    opts.push({ label: t("下一页", "Next"), do: () => taleBook(g, page + 1) });
  return {
    title: t("湖上奇遇", "Lake tales"),
    options: opts,
    body: t(
      "每段奇遇来自一篇公开内容。标记方向，亲自前往岛上的蓝衣居民身边。",
      "Each tale begins with a publication. Mark a bearing and find the visitor in blue on the island.",
    ),
  };
}
