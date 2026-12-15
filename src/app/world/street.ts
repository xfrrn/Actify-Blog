import { answer, ask, deal, cardById, deliveries } from "@/lib/world/open/director";
import type { Lake } from "@/lib/world/open/simulation";
import { line } from "@/lib/world/open/script";
import { puzzles, solves } from "@/lib/world/open/puzzles";
import { goods, enough, list } from "@/lib/world/open/supplies";
import type { Option, Panel } from "./visits";
const verbs = {
  gift: "看看里面|Take a look",
  help: "伸手帮忙|Help out",
  trade: "交换|Exchange",
  sort: "试一试|Try it",
  send: "带上它|Take it along",
  listen: "安静听一会儿|Stay a while",
};
export function vignette(g: Lake, seq: number[] = []): Panel | void {
  const { s, c, t, land } = g;
  const a = deal(s, c, land.key);
  if (!a) return;
  const pay = ask(a);
  const arriving = !!s.mail.later[a.id];
  const title = t(...a.title);
  const p = a.kind === "sort" ? puzzles[a.item] : null;
  function finish(): Panel | void {
    if (!a || !answer(g, a, seq)) return;
    if (a.kind === "send" && !arriving) {
      g.say(t("送到 ", "Take it to ") + g.name(g.b.lookup.get(a.item)!));
      return;
    }
    return {
      title,
      kind: "tale",
      speaker: "voice",
      body: t(...a.outcome),
      tags: [t(...goods[a.good]) + " + " + (a.good === "coin" ? 4 : 1), t("好感 +1", "Friendship +1")],
      options: [{ label: t("记在旅志里", "In my journal"), do() {} }],
    };
  }
  const opts: Option[] = [];
  if (!p || solves(a.item, seq)) {
    opts.push({
      label: arriving ? t("当面交给对方", "Hand it over") : t(...line(verbs[a.kind])),
      detail: list(pay, t),
      disabled: !enough(s, pay),
      do: finish,
    });
  } else if (seq.length === p.solution.length)
    opts.push({ label: t("重试", "Retry"), detail: t(...p.hint), do: () => vignette(g) });
  else
    for (const [i, k] of p.keys.entries())
      opts.push({
        label: t(...k),
        do() {
          g.cue("tone." + i);
          return vignette(g, [...seq, i]);
        },
      });
  if (!arriving)
    opts.push({
      label: t("今天先不管", "Leave it for today"),
      do() {
        answer(g, a, [], true);
      },
    });
  return {
    kind: "tale",
    speaker: "notice",
    overline: g.name(land) + " · " + t("岛上偶遇", "By chance"),
    title,
    body:
      t(...a.body) +
      (p ? "\n" + t(...p.prompt) : a.kind === "send" ? "\n→ " + g.name(g.b.lookup.get(a.item)!) : ""),
    options: opts,
    tags: p ? seq.map((i) => t(...p.keys[i])) : [],
  };
}
export function scrapbook(g: Lake): Panel {
  const { s, t } = g;
  const m = s.mail.memories;
  return {
    title: t("岛上偶遇", "Island stories") + " · " + m.length + "/" + cardById.size,
    body: t(
      "到岸后，留意小路旁的蓝信袋。每座岛每天都有机会碰到新鲜事。接下的送件没有时限。",
      "Look for blue bags by the paths. Each day brings another chance. Accepted deliveries have no deadlines.",
    ),
    options: [
      ...deliveries(s).map((a) => ({
        label: t("送件 · ", "Deliver · ") + t(...a.title),
        detail: g.name(g.b.lookup.get(a.item)!),
        do() {
          s.goal = a.item;
        },
      })),
      ...[...m].reverse().flatMap((id) => {
        const a = cardById.get(id);
        return a
          ? [
              {
                label: g.name(g.b.lookup.get(a.port)!) + " · " + t(...a.title),
                detail: t(...a.outcome),
                disabled: true,
              },
            ]
          : [];
      }),
    ],
  };
}
