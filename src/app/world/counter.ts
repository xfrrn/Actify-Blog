import {
  collectRun,
  current,
  deliverRun,
  manifest,
  parcelName,
  receipt,
  takeRun,
} from "@/lib/world/open/postoffice";
import type { Entry } from "@/lib/world/engine";
import type { Lake } from "@/lib/world/open/simulation";
import type { Panel, Option } from "./visits";
import { atSea } from "@/lib/world/open/shipping";
export function issued(g: Lake, e: Entry, panel: Panel) {
  const { s, t } = g;
  if (!s.mail.pages.office || atSea(s)) return;
  const r = manifest(g.b).get(receipt(e))!;
  if (s.flags[r.ref]) {
    panel.tags = [t("已送达 · ", "Delivered · ") + g.name(r.to)];
    return;
  }
  if (collectRun(g, e)) {
    panel.tags = [parcelName(g, e)];
    panel.body +=
      "\n" +
      t("已取件。请送到", "Collected. Post at ") +
      g.name(r.to) +
      t("门前的红邮筒。", "’s red postbox.");
    panel.options?.unshift({ label: t("出发", "Set sail"), do: () => undefined });
  } else if (!s.mail.packet) {
    panel.options?.push({
      label: t("帮忙送一份到", "Take a copy to ") + g.name(r.to),
      do() {
        if (takeRun(g, r) && collectRun(g, e))
          g.say(t("已取件，沿金标投递。", "Collected. Follow the gold arrow."));
      },
    });
  }
}
export function postOffice(g: Lake, here = false, page = 0): Panel {
  const { s, t } = g,
    run = current(g),
    p = s.mail.packet;
  const opts: Option[] = [];
  const title = t("湖畔邮局", "Lake post");
  const queue = Array.from(manifest(g.b).values()).filter((r) => !s.flags[r.ref]);
  let body = t(
    "每本新书、花笺和新版图纸都有人等。去岛上领一份，送进收件岛的红邮筒。",
    "Collect a new book, flower or blueprint in person. Carry it to the red postbox on the next island.",
  );
  if (!queue.length)
    body = t(
      "邮袋空了。下次有新书、短记或作品更新时再来。",
      "The bag is empty. Come back for new books, notes or project updates.",
    );
  if (run && p) {
    const { e, to, origin } = run;
    body =
      e.title +
      "\n" +
      (p.packed
        ? t("投递到红邮筒 · ", "Red postbox · ") + g.name(to)
        : t("到岛上取件 · ", "Collect at ") + g.name(origin));
    if (here && p.packed && g.land === to)
      opts.push({
        label: t("投递", "Deliver"),
        do() {
          if (!deliverRun(g)) return;
          g.cue("post");
          const note =
            e.kind === "project"
              ? t(
                  "师傅摊开新图纸，把上次卡住的零件装了进去。随信退回一块余料。",
                  "The new plans fit. The builder returns the spare metal.",
                )
              : e.kind === "note"
                ? t(
                    "窗台上的花瓶多了一枝花。一片花瓣夹在回执里。",
                    "A new stem on the sill. A petal is tucked into your receipt.",
                  )
                : e.series
                  ? t(
                      "已有读者等在桌边，他们把续卷挨着上一本排好。",
                      "Readers make space beside the previous volume.",
                    )
                  : t(
                      "有人等着给孩子们念新书，信封还没拆就被围住了。",
                      "The children gather for a story before the envelope is even open.",
                    );
          return {
            title: t("收件回执", "Signed receipt"),
            body: e.title + "\n" + note,
            tags: [
              g.name(to),
              t("铜币 +3", "Coins +3"),
              t("好感 +1", "Bond +1"),
              ...(e.kind === "project"
                ? [t("铜矿 +1", "Ore +1")]
                : e.kind === "note"
                  ? [t("花瓣 +1", "Petal +1")]
                  : []),
            ],
            options: [{ label: t("查看待投递", "Check next mail"), do: () => postOffice(g) }],
          };
        },
      });
    opts.push(
      {
        label:
          p.guide && !s.goal
            ? t("暂停指引，保留邮包", "Keep parcel, hide guide")
            : t("继续送件", "Resume delivery"),
        do() {
          p.guide = !!s.goal || !p.guide;
          s.goal = "";
        },
      },
      {
        label: t("退回邮局，换一封", "Return to counter"),
        do() {
          s.mail.packet = null;
          return postOffice(g);
        },
      },
    );
  } else {
    for (const r of queue.slice(page * 10, page * 10 + 10)) {
      opts.push({
        label: r.e.title,
        detail: parcelName(g, r.e) + " · " + g.name(r.origin) + " → " + g.name(r.to),
        do() {
          if (takeRun(g, r)) g.say(t("沿着金标去取件。", "Follow the gold arrow to collect."));
        },
      });
    }
    if (page > 0) opts.push({ label: t("上一页", "Previous"), do: () => postOffice(g, here, page - 1) });
    if ((page + 1) * 10 < queue.length)
      opts.push({ label: t("下一页", "Next"), do: () => postOffice(g, here, page + 1) });
  }
  return {
    title,
    body,
    options: opts,
    tags: [t("待投 ", "Waiting ") + queue.length, t("累计送达 ", "Delivered ") + (s.stats.delivered || 0)],
  };
}
