import type { Lake } from "@/lib/world/open/simulation";
import { builds, upgrade, houseLevel, decor, placeDecor, spots, breakfast } from "@/lib/world/open/house";
import { calendar, joinFair, admission, ticket, today, type Fair } from "@/lib/world/open/calendar";
import { line } from "@/lib/world/open/script";
import { enough, list } from "@/lib/world/open/supplies";
import { puzzles, solves } from "@/lib/world/open/puzzles";
import { seasons } from "@/lib/world/open/climate";
import type { Option, Panel } from "./visits";
export function cabin(g: Lake): Panel {
  const { t, s } = g,
    level = houseLevel(s),
    next = builds[level],
    opts: Option[] = [];
  if (next)
    opts.push({
      label: t(...line(next.name)),
      detail: t(...line(next.desc)) + "\n" + list(next.pay, t),
      disabled: !enough(s, next.pay),
      do() {
        if (upgrade(s, level)) g.cue("build");
        return cabin(g);
      },
    });
  if (level === 3 && s.flags.breakfast !== g.c.day)
    opts.push({
      label: t("取门边的早点", "Collect breakfast"),
      do() {
        if (breakfast(s, g.c.day)) g.say(t("邻居送来了早点", "Breakfast from a neighbour"));
      },
    });
  spots.slice(0, level * 2).forEach((a, i) => {
    const old = decor[s.mail.furnishings[i] - 1];
    opts.push({
      label: t(...a),
      detail: old ? t(...line(old[0])) : t("空位", "Empty"),
      do: () => ({
        title: t(...a),
        body: t(
          "挑一件藏品。选中已摆出的物品会交换两个位置。",
          "Choose a keepsake. A displayed item swaps places.",
        ),
        options: [
          {
            label: t("收起来", "Put away"),
            do() {
              placeDecor(s, i, 0);
              return cabin(g);
            },
          },
          ...decor.map(([name, help, ready], j) => ({
            label: t(...line(name)),
            detail: t(...line(help)),
            disabled: !ready(s),
            do() {
              placeDecor(s, i, j + 1);
              return cabin(g);
            },
          })),
        ],
      }),
    });
  });
  return {
    title: t("小屋布置 · ", "Furnishings · ") + level + "/3",
    body: t(
      "窗下有老余留下的木料单。屋子修好后，可以陈列背包里的纪念品。",
      "Yu left building plans here. Improve the cabin to display your keepsakes.",
    ),
    tags: decor.filter((d) => d[2](s)).map((d) => t(...line(d[0]))),
    options: opts,
  };
}
export function almanac(g: Lake): Panel {
  const { s, t, c } = g;
  return {
    title: t("湖区节历", "Lake calendar"),
    body: t(
      "每季三天，两场庆典在第二天重叠。去岛上的彩旗旁参加，每年都可以再来。",
      "Each season lasts three days. Both festivals run on the second day. Find the flags and return next year.",
    ),
    options: calendar.map((f, i) => ({
      label: (ticket(s, f, c) ? "✓ " : today(c).includes(f) ? "✦ " : "") + t(...line(f.name)),
      detail:
        t(...(seasons[i >> 1] as [string, string])) +
        (i % 2 ? " 2–3" : " 1–2") +
        " · " +
        g.name(g.b.lookup.get(f.key)!) +
        (f.night ? t(" · 夜间", " · Night") : "") +
        "\n" +
        t(...line(f.prompt)),
      do() {
        s.goal = f.key;
      },
    })),
  };
}
export function fairGame(g: Lake, f: Fair, seq: number[] = []): Panel {
  const { s, t, c } = g;
  const fee = admission(s, f);
  const wait = !!(f.night && !c.night);
  const p = f.puzzle ? puzzles[f.puzzle] : null,
    ok = !p || solves(f.puzzle!, seq);
  const done = ticket(s, f, c),
    reason = t(...line(f.prompt));
  const opts: Option[] = [];
  if (!done && !wait && enough(s, fee)) {
    if (ok)
      opts.push({
        label: t("参加庆典", "Join in"),
        do() {
          if (joinFair(g, f, seq)) return fairGame(g, f);
        },
      });
    else if (p && seq.length < p.solution.length)
      opts.push(
        ...p.keys.map((v, i) => ({
          label: t(...v),
          do() {
            g.cue("tone." + i);
            return fairGame(g, f, [...seq, i]);
          },
        })),
      );
    else opts.push({ label: t("再来一次", "Try again"), do: () => fairGame(g, f) });
  }
  return {
    title: t(...line(f.name)),
    body: done
      ? t(...line(f.end))
      : reason +
        "\n" +
        list(fee, t) +
        (wait
          ? t("\n入夜再来。", "\nCome back at night.")
          : p
            ? "\n" + t(...(seq.length === p.solution.length && !ok ? p.hint : p.prompt))
            : ""),
    tags: done ? ["+ " + list(f.gift, t)] : p ? seq.map((i) => t(...p.keys[i])) : [],
    options: opts,
  };
}
