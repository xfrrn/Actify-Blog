import { jobs, shiftPoint, work, shiftCount, signOn, markKey, type Job } from "@/lib/world/open/pilot";
import { servicesFor, type Service } from "@/lib/world/open/shipping";
import type { Lake } from "@/lib/world/open/simulation";
import type { Panel } from "./visits";
const kinds = Object.keys(jobs) as Job[];
const time = (ms: number) => (ms / 1000).toFixed(1) + " s";
export function orders(g: Lake, r: Service): Panel {
  const { t, s } = g,
    back = s.port === r.to;
  return {
    title: t(...r.name) + " → " + g.name(g.b.lookup.get(back ? r.from : r.to)!),
    body: t(
      "你来开船。按金标逐站互动，到终点栈桥外摇铃。没有时间限制，首次完成得邮戳和四枚铜币。按 L 随时交还。",
      "You steer. Interact at each mark and ring at the last pier. No time limit. Earn a stamp and four coins the first time. L to stand down.",
    ),
    options: kinds.map((k) => {
      const best = s.stats[markKey(r, back, k)];
      return {
        label: t(...jobs[k].name) + (best ? "  ✓  " + time(best) : ""),
        detail: t(...jobs[k].hint),
        do() {
          signOn(g, r, k);
        },
      };
    }),
  };
}
export function duty(g: Lake): Panel {
  const { t, s, b } = g;
  const a = shiftPoint(g);
  const title = t("班船值班簿", "Duty log");
  if (a)
    return {
      title,
      body: a.task.chapter + "\n" + a.task.hint + "\n" + time((s.mail.play - a.w.start) * 1000),
      options: [
        { label: t("继续驾驶", "Keep steering"), do: () => undefined },
        {
          label: t("交还值班，不计成绩", "Stand down without a score"),
          do() {
            s.mail.shift = null;
            g.stop();
          },
        },
      ],
    };
  return {
    title,
    body: t(
      "到已通航的栈桥按 Q 切换到班船，亲自替居民掌舵。往返各有三枚邮戳。",
      "At a pier cycle to the ferry and take a shift. Collect three stamps in each direction.",
    ),
    tags: [t("邮戳 ", "Stamps ") + shiftCount(s) + "/48"],
    options: servicesFor(s, b).flatMap((r) =>
      [false, true].map((back) => {
        const from = b.lookup.get(back ? r.to : r.from)!,
          to = b.lookup.get(back ? r.from : r.to)!;
        return {
          label: g.name(from) + " → " + g.name(to),
          detail: kinds
            .map(
              (k) =>
                t(...jobs[k].name) +
                " " +
                (s.stats[markKey(r, back, k)] ? time(s.stats[markKey(r, back, k)]) : "—"),
            )
            .join(" · "),
          do() {
            s.goal = from.key;
          },
        };
      }),
    ),
  };
}
export function checkIn(g: Lake): Panel | void {
  const r = work(g);
  if (!r) return;
  const { t } = g;
  return {
    title: t("交班了", "Shift complete"),
    body: r.badge
      ? t("船长盖下了新邮戳。你可以靠岸了。", "The captain adds a new stamp. You can now land.")
      : r.ms < r.best
        ? t("新的个人纪录！", "A new personal best!")
        : t("船靠稳了。", "Safely moored."),
    tags: [
      time(r.ms),
      r.badge ? t("铜币 +4", "Coins +4") : t("最佳 ", "Best ") + time(Math.min(r.best, r.ms)),
      t("邮戳 ", "Stamps ") + shiftCount(g.s) + "/48",
    ],
    options: [{ label: t("收好值班簿", "Close the log"), do: () => undefined }],
  };
}
