import type { Lake } from "@/lib/world/open/simulation";
import { postOffice } from "./counter";
import { orders } from "./duty";
import {
  chapter,
  tracked,
  available,
  nearby,
  summary,
  apply,
  cost,
  byId,
  constraint,
  chooseBearing,
  closeBy,
  milestones,
} from "@/lib/world/open/campaign";
import { chapters, line, names, script, type Beat } from "@/lib/world/open/script";
import { friendLine, arcs } from "@/lib/world/open/friends";
import { atSea, calls, embark, servicesFor, waitFor } from "@/lib/world/open/shipping";
import { puzzles, solves } from "@/lib/world/open/puzzles";
import { goods, list, type Good } from "@/lib/world/open/supplies";
import type { Option, Panel } from "./visits";
const voice = (g: Lake, q: Beat) => g.t(...line(names[q.who]));
function stepTitle(g: Lake, q: Beat) {
  return g.t(...(chapters[q.ch] || line("居民故事|Neighbours")));
}
function resources(g: Lake, q: Beat) {
  return Object.entries(cost(g, q)).map(
    ([k, n]) => g.t(...goods[k as Good]) + " " + (g.s.bag[k] || 0) + "/" + n,
  );
}
function words(g: Lake, q: Beat) {
  const { s, t } = g,
    p = s.mail.pages;
  if (q.id === "reunion")
    return (
      (p.pip === 2
        ? t("柚子跟你下了船。", "Pip steps ashore with you. ")
        : t("一封写对地址的信赶在你前面到了。", "A correctly addressed letter got here first. ")) +
      "\n" +
      t(...q.body)
    );
  if (q.id === "fishery")
    return (
      t(...q.body) +
      "\n" +
      (p.buyer === 1
        ? t("定期供货，每条鱼多得两枚铜币。", "Regular orders pay two extra coins for fish.")
        : t("自营鱼摊，购买材料少付一枚铜币。", "Buy materials for one less at the new stall."))
    );
  if (q.id === "sunday")
    return p.share === 1
      ? t(
          "“我带了两根鱼竿。今天的鱼，也许比我们更闲。”",
          "“Two rods, one for each of us. Even the fish can take today off.”",
        )
      : t(...q.body);
  return t(...(friendLine(s, q.id) || q.body));
}
function response(g: Lake, q: Beat, index: number, seq: number[] = []): Panel | void {
  const { t, s } = g;
  if (!apply(g, q.id, index, seq)) {
    g.say(t("请回到标记处再试", "Try again at the marked spot"));
    return;
  }
  g.cue(q.id);
  if (q.id.startsWith("call.") || ["home", "launch", "sunday"].includes(q.id)) return;
  const next = tracked(g);
  const echo = q.echo?.[index];
  if (echo || q.gift) {
    const more = next && closeBy(g, next.where) && next.ch !== 7 ? next : null;
    return {
      kind: "tale",
      speaker: q.who,
      overline: stepTitle(g, q),
      title: t(...q.title),
      body: echo
        ? t(...echo)
        : (q.id === "dawn" ? "" : t("已记入航海日志。", "Recorded in the logbook.")) +
          (q.id === "dawn"
            ? "\n\n" +
              t(
                "夜邮已经复航。你可以坐班船出门，或到小屋前的长椅见老余。",
                "The night post is back. Ride the ferry or join Yu on the garden bench.",
              )
            : ""),
      tags: q.gift ? ["+ " + list(q.gift, t)] : [],
      options: [
        {
          label: more ? t(...more.title) : t("收好，继续", "Continue"),
          do: () => (more ? scene(g, more.id) : undefined),
        },
      ],
    };
  }
  if (q.ch !== 7 && next && closeBy(g, next.where) && q.where === next.where) return scene(g, next.id);
  if (next && q.ch !== 7 && !s.mail.quiet) g.say(t("下一步 · ", "Next · ") + t(...next.title));
}
function puzzle(g: Lake, q: Beat, index: number, seq: number[] = [], failed = false): Panel {
  const { t } = g,
    p = puzzles[q.puzzle!];
  const result = seq.length === p.solution.length;
  const ok = result && solves(q.puzzle!, seq);
  const options: Option[] = result
    ? [
        ok
          ? {
              label: t("完成 · ", "Finish · ") + t(...q.answers[index]),
              do: () => response(g, q, index, seq),
            }
          : { label: t("重新试一次", "Try again"), do: () => puzzle(g, q, index, [], true) },
      ]
    : p.keys.map((k, i) => ({
        label: t(...k),
        do() {
          g.cue("tone." + i);
          return puzzle(g, q, index, [...seq, i], failed);
        },
      }));
  if (seq.length && !ok)
    options.push({
      label: t("撤回上一步", "Undo last"),
      do: () => puzzle(g, q, index, seq.slice(0, -1), failed),
    });
  const marks = p.solution.map((_, i) => (i >= seq.length ? "· · ·" : t(...p.keys[seq[i]])));
  return {
    title: t(...q.title),
    kind: "tale",
    speaker: q.who,
    overline: voice(g, q) + "   /   " + seq.length + " · " + p.solution.length,
    tags: marks,
    body:
      t(...p.prompt) +
      (ok ? t("\n✦ 正好吻合。", "\n✦ A perfect fit.") : result || failed ? "\n" + t(...p.hint) : ""),
    options,
  };
}
export function scene(g: Lake, id: string): Panel | void {
  const { t, s } = g;
  if (!nearby(g).some((x) => x.id === "mail." + id)) return;
  const q = byId.get(id) || tracked(g)!;
  if (id.startsWith("call.")) return response(g, q, 0);
  const reason = constraint(g, q);
  const options: Option[] = q.answers.map((a, i) => ({
    label: t(...a),
    disabled: !!reason,
    do: () => (q.puzzle ? puzzle(g, q, i) : response(g, q, i)),
  }));
  if (reason)
    options.push({
      label: t("我去准备", "I’ll get ready"),
      do() {
        chooseBearing(g, q);
      },
    });
  if (id === "will")
    options.push({
      label: t("先出门，稍后再读", "Explore first, read later"),
      do() {
        s.mail.quiet = true;
        g.enter(true);
      },
    });
  return {
    kind: "tale",
    speaker: q.who,
    title: t(...q.title),
    overline: stepTitle(g, q) + "  /  " + voice(g, q),
    body: words(g, q) + (reason ? "\n\n" + reason : ""),
    tags: resources(g, q),
    options,
  };
}
function mark(g: Lake, q: Beat): Option {
  const { t } = g;
  const wait = constraint(g, q);
  return {
    label: t(...q.title),
    detail: summary(g, q) + (wait ? "\n" + wait : ""),
    do() {
      chooseBearing(g, q);
      g.say(t("跟随金色箭头", "Follow the gold arrow"));
    },
  };
}
function memory(g: Lake, q: Beat): Panel {
  const { t, s } = g,
    i = s.mail.pages[q.id] - 1;
  return {
    kind: "tale",
    speaker: q.who,
    title: t(...q.title),
    overline: stepTitle(g, q) + "  /  " + voice(g, q),
    body: words(g, q) + "\n\n› " + t(...q.answers[i]) + (q.echo?.[i] ? "\n" + t(...q.echo[i]) : ""),
    options: [{ label: t("返回日志", "Back to log"), do: () => archive(g) }],
  };
}
export function archive(g: Lake): Panel {
  const { t, s } = g,
    stats = milestones(s);
  const done = Object.keys(s.mail.pages)
    .map((k) => byId.get(k))
    .filter((q): q is Beat => !!q && q.answers[s.mail.pages[q.id] - 1] !== undefined);
  return {
    title: t("老余的航海日志", "Yu’s logbook"),
    body: t("残页 ", "Traces ") + stats.notes + "/7",
    options: [
      ...calls.slice(0, s.mail.lights.length).map((c, i) => ({
        label: "✦ " + t(...c.title),
        detail: t("夜航回声 · ", "Night crossing · ") + (i + 1) + "/6",
        do(): Panel {
          g.cue("tone." + i);
          return {
            kind: "tale",
            speaker: "voice",
            title: t(...c.title),
            body: t(...(s.flags["echo." + c.port] === 2 ? c.personal : c.normal)),
            options: [{ label: t("返回日志", "Back to log"), do: () => archive(g) }],
          };
        },
      })),
      ...[...stats.clues, ...done.reverse().filter((q) => !q.clue)].map((q) => ({
        label: (q.clue ? "✧ " : "") + t(...q.title),
        detail: stepTitle(g, q) + " · " + voice(g, q),
        do: () => memory(g, q),
      })),
      { label: t("夜邮路线", "Night post"), do: () => ledger(g) },
    ],
  };
}
export function neighbours(g: Lake): Panel {
  const { t, s } = g,
    opts: Option[] = [];
  let completed = 0;
  for (const a of arcs) {
    const k = "friend." + a.id;
    const done = byId.get(k + ".done")!;
    const task = available(s).find((q) => q.thread === k);
    if (!task && !s.mail.pages[done.id]) continue;
    if (!task) completed++;
    const name = voice(g, done) + " · " + t(...done.title);
    opts.push(
      task
        ? { ...mark(g, task), label: name }
        : { label: "✓ " + name, detail: t(...friendLine(s, done.id)!), do: () => memory(g, done) },
    );
  }
  return {
    title: t("岛上的朋友", "Neighbours") + " · " + completed + "/" + arcs.length,
    body: t(
      "居民会在复航后遇到新的事情。点一条未完的故事，只在地图上指路。",
      "Residents have stories as routes return. Select an unfinished story for a bearing.",
    ),
    options: opts,
  };
}
export function ferryMenu(g: Lake): Panel {
  const { t, s } = g;
  return {
    title: t("班船时刻表", "Ferry timetable"),
    body: t(
      "候船会推进时间。登船后可以沿途接手，船票免费。",
      "Waiting advances lake time. Rides are free. Take over anywhere.",
    ),
    options: servicesFor(s, g.b)
      .filter((r) => r.from === s.port || r.to === s.port)
      .flatMap((r) => [
        {
          label: t(...r.name) + " → " + g.name(g.b.lookup.get(r.from === s.port ? r.to : r.from)!),
          detail: t("候船约 ", "Wait about ") + Math.ceil(waitFor(r, s)) + " s",
          do() {
            embark(g, r.id);
          },
        },
        ...(s.mail.pages.office
          ? [{ label: t("替班 · ", "Take a shift · ") + t(...r.name), do: () => orders(g, r) }]
          : []),
      ]),
  };
}
export function ledger(g: Lake): Panel {
  const { t, s } = g,
    p = s.mail.pages;
  const chaptersDone = chapter(s),
    active = available(s),
    q = tracked(g, active);
  const tags = [
    t("复航 ", "Routes ") + servicesFor(s, g.b).length + "/8",
    t("残页 ", "Traces ") + milestones(s).notes + "/7",
  ];
  const opts: Option[] = [];
  if (q) {
    opts.push({ ...mark(g, q), label: t("指路 · ", "Guide · ") + t(...q.title) });
  }
  if (!atSea(s)) {
    opts.push({
      label: s.mail.quiet ? t("继续追踪", "Show guide") : t("收起指引，自由探索", "Hide guide and wander"),
      do() {
        s.mail.quiet = !s.mail.quiet;
        if (s.mail.packet) s.mail.packet.guide = false;
      },
    });
  }
  opts.push(
    { label: t("重读信件与线索", "Letters & clues"), do: () => archive(g) },
    { label: t("居民故事", "Neighbour stories"), do: () => neighbours(g) },
  );
  if (p.office && !atSea(s)) opts.push({ label: t("湖畔邮局", "Lake post"), do: () => postOffice(g) });
  const intro = atSea(s)
    ? t("沿途靠近六座栈桥，在船上摇响铜铃。", "Ring the bell from the water at each of six piers.") +
      "\n" +
      calls
        .map((x, i) => (i < s.mail.lights.length ? "✓ " : "") + g.name(g.b.lookup.get(x.port)!))
        .join(" → ")
    : chaptersDone === 3
      ? t(
          "五条邮路任选三条恢复。剩下的可以随时回来。",
          "Reopen any three of five. Return for the others whenever you like.",
        )
      : chaptersDone === 4 && !p.chart
        ? t(
            "从七处旧迹中找齐任意四张残页，带回观星台。",
            "Find any four of the seven traces and take them to Star Point.",
          )
        : p.dawn
          ? t(
              "邮船每天照常开。回访居民、搭乘班船，或看看新来的手稿。",
              "The post sails daily. Check on neighbours, take a ride or find a new book.",
            )
          : t(
              "接过老余的船，重开夜邮，再找出他去了哪里。",
              "Take Yu’s boat, restore the post and find out where he went.",
            );
  const body = intro + (q ? "\n\n" + (q.hint ? t(...q.hint) : constraint(g, q) || summary(g, q)) : "");
  for (const z of active) if (z !== q && z.ch < 7) opts.push(mark(g, z));
  for (const [i, n] of chapters.entries())
    if (i <= chaptersDone)
      opts.push({
        label: (i === chaptersDone ? "✧ " : "✓ ") + t(...n),
        do() {
          return {
            title: t(...n),
            options: script
              .filter((z) => z.ch === i && p[z.id])
              .map((z) => ({ label: t(...z.title), do: () => memory(g, z) })),
          };
        },
      });
  return {
    title: t("最后一班夜邮", "Last Night Post"),
    overline: t(...chapters[chaptersDone]),
    tags,
    body,
    options: opts,
  };
}
