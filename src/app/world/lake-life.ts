import type { Lake } from "@/lib/world/open/simulation";
import type { Entry } from "@/lib/world/engine";
import { people } from "@/lib/world/open/climate";
import { goods } from "@/lib/world/open/supplies";
import { appearance, favor, hallName, other, reason } from "@/lib/world/open/growth";
import {
  stamp,
  aided,
  atHall,
  beginRelay,
  carrying,
  cancelRelay,
  collect,
  deliver,
  help,
  pinEntry,
  supply,
} from "@/lib/world/open/neighbors";
import type { Panel, Option } from "./visits";

const resident = (g: Lake, e: Entry) => g.t(...people[e.zone]);
const where = (g: Lake, e: Entry) => g.name(g.b.lookup.get(e.island)!);
const item = (g: Lake, e: Entry) => where(g, e) + " · " + appearance(e, g.t);

function pin(g: Lake, e: Entry): Option {
  return {
    label: g.t("标记方向", "Set bearing"),
    detail: item(g, e),
    do() {
      pinEntry(g, e);
      g.say(
        g.s.mail.packet?.guide
          ? g.t("邮包优先，送达后继续指引。", "Finish the guided parcel first.")
          : item(g, e),
      );
    },
  };
}
function detail(g: Lake, e: Entry) {
  const { t } = g,
    c = g.growth.chapters.get(e.id);
  const lines = [item(g, e)];
  if (c) lines.push(c.name + " · " + c.size + t(" 卷 · ", " volumes · ") + hallName(c, t));
  const f = favor(e);
  if (f)
    lines.push(
      resident(g, e) +
        "  ·  " +
        (aided(g.s, e) ? t(f.result[0], f.result[1]) : t(f.request[0], f.request[1])),
    );
  if (e.workshop === "relit")
    lines.push(t("门上的锁已经取下，炉火又亮了。", "The lock is off. The forge is glowing again."));
  if (e.status === "Archived")
    lines.push(t("炉火已熄，旧址不再出产物资。", "The fire is out. Production has stopped."));
  if ((e.kind === "project" && !e.status) || e.status === "Building")
    lines.push(
      t("工台还在搭建，等开工后再来看看。", "The bench is under construction. Return when it opens."),
    );
  return lines.join("\n");
}
function ties(g: Lake, e: Entry, page = 0): Panel {
  const { t, s } = g,
    links = g.growth.links.get(e.id) ?? [];
  const options: Option[] = links.slice(page * 6, page * 6 + 6).map((r) => {
    const to = other(r, e),
      done = s.flags[stamp(r)];
    return {
      label: (done ? "✓ " : "") + resident(g, to) + " · " + to.title,
      detail: reason(r, t) + " · " + where(g, to),
      do: () => ({
        overline: reason(r, t),
        title: resident(g, e) + " → " + resident(g, to),
        body: done
          ? t(
              "两家已互通书信，门前挂起了同色小旗。",
              "They now exchange letters under matching pennants.",
            )
          : t("请到", "Visit ") +
            where(g, to) +
            t("的《", " and find “") +
            to.title +
            t("》旁，替我把这句话带给", "”. Pass this on to ") +
            resident(g, to) +
            (r.via === "project" && e.kind === "project"
              ? t(
                  "：「你寄来的用法我看过了，下回带着图纸一起试试吧。」",
                  ": “I read your notes. Bring the plans and we’ll try them together.”",
                )
              : r.via === "project"
                ? t(
                    "：「你的工具派上用场了，我把用法写在了这卷书里。」",
                    ": “Your tool works! I recorded the method in my book.”",
                  )
                : r.via === "series"
                  ? t(
                      "：「两卷终于能合在一起读了，来换书吧。」",
                      ": “The two volumes belong together. Let’s exchange books.”",
                    )
                  : t(
                      "：「我们在研究同一件事。下次一起试试吧！」",
                      ": “We’ve been working on the same thing. Let’s team up.”",
                    )),
        options: done
          ? [pin(g, to)]
          : [
              {
                label: s.mail.relay
                  ? t("先送完手里的口信", "Finish your current message")
                  : t("接下口信", "Carry the message"),
                disabled: !!s.mail.relay,
                detail: t("送到后两地好感各 +1，铜币 +4", "Both friendships +1, coins +4"),
                do() {
                  if (beginRelay(g, r, e))
                    g.say(t("沿金色路标去找", "Follow the guide to ") + resident(g, to));
                },
              },
            ],
      }),
    };
  });
  if (page > 0) options.push({ label: t("上一页", "Previous"), do: () => ties(g, e, page - 1) });
  if ((page + 1) * 6 < links.length)
    options.push({ label: t("下一页", "Next"), do: () => ties(g, e, page + 1) });
  return { title: t("两岛之间", "Across the lake"), body: e.title, options };
}

export function enrich(g: Lake, e: Entry, p: Panel) {
  const { t, s } = g,
    options = p.options!,
    f = favor(e),
    parcel = carrying(g);
  if (s.mail.find === e.id) pinEntry(g);
  p.body += "\n" + detail(g, e);
  if (parcel?.to === e)
    options.unshift({
      label: t("转达", "Deliver a message from ") + resident(g, parcel.from) + t("的口信", ""),
      detail: parcel.from.title,
      do() {
        if (!deliver(g, e)) return;
        return {
          title: resident(g, e),
          body:
            t("收到啦！我会给", "Thank you! I will write back to ") +
            resident(g, parcel.from) +
            t("回信。以后认准两面蓝旗，就能找到我们。", ". Look for our two blue pennants."),
          tags: [t("两地好感 +1", "Both friendships +1"), t("铜币 +4", "Coins +4")],
        };
      },
    });
  if (f && !aided(s, e))
    options.push({
      label: t("帮一把", "Lend a hand") + " · " + t(goods[f.need][0], goods[f.need][1]) + " × 1",
      detail: t("铜币 +2 · 好感 +1", "Coins +2 · Friendship +1"),
      disabled: !s.bag[f.need],
      do() {
        if (help(g, e))
          return {
            title: resident(g, e),
            body: t(f.result[0], f.result[1]),
            tags: [t("铜币 +2", "Coins +2"), t("好感 +1", "Friendship +1")],
          };
      },
    });
  for (const series of [false, true]) {
    const option = pickup(g, e, series);
    if (option) options.push(option);
  }
  if (g.growth.links.has(e.id))
    options.push({ label: t("两岛之间 · 捎口信", "Across the lake · Messages"), do: () => ties(g, e) });
}
function pickup(g: Lake, e: Entry, series: boolean): Option | undefined {
  const { s, t } = g,
    c = g.growth.chapters.get(e.id);
  const v = supply(g, e, series);
  if (!v) return;
  const done = s.taken[v.key] === g.c.day,
    name = t(goods[v.item][0], goods[v.item][1]) + " × " + v.amount;
  return {
    label: (series ? hallName(c!, t) : t("工坊出品", "Workshop")) + " · " + name,
    disabled: done,
    detail: done
      ? t("今天已领，明早再来", "Collected. Come back at dawn.")
      : series
        ? t("本地同系列共用，每个湖日一次", "Shared by this series here, once a lake day")
        : t("领取今日出品", "Collect today’s goods"),
    do() {
      if (collect(g, e, series)) g.say("+ " + name);
    },
  };
}

export function seriesHall(g: Lake, page = 0): Panel | undefined {
  const c = atHall(g);
  if (!c) return;
  const { t } = g;
  const volumes = g.b.world.items
    .filter((e) => g.growth.chapters.get(e.id) === c)
    .sort((a, b) => a.chapter - b.chapter || a.index - b.index);
  const options: Option[] = [];
  const stock = pickup(g, volumes[0], true);
  if (stock) options.push(stock);
  for (const e of volumes.slice(page * 6, page * 6 + 6)) {
    options.push({
      label: e.title,
      detail: where(g, e) + " · " + t("标记原件位置", "Mark the original"),
      do: pin(g, e).do,
    });
  }
  if (page) options.push({ label: t("上一页", "Previous"), do: () => seriesHall(g, page - 1) });
  if ((page + 1) * 6 < volumes.length)
    options.push({ label: t("下一页", "Next"), do: () => seriesHall(g, page + 1) });
  return {
    overline: hallName(c, t),
    title: c.name,
    body:
      c.size +
      t(" 卷 · ", " volumes · ") +
      (c.level === 1
        ? t("再有一卷，居民就能开铺。", "One more volume and we can open a shop.")
        : c.level === 2
          ? t("集齐五卷，就能挂起节灯，出品翻倍。", "At five volumes the fair doubles our daily goods.")
          : t("灯会开幕。今天为你准备了双份出品。", "The fair is open. Daily goods are doubled.")),
    options,
  };
}
export function neighborhoodBook(g: Lake, page = 0, local?: string): Panel {
  const { t, s } = g,
    parcel = carrying(g),
    options: Option[] = [];
  if (parcel) {
    options.push({
      label: t("在途 · ", "En route · ") + parcel.to.title,
      detail: resident(g, parcel.from) + " → " + resident(g, parcel.to) + " · " + where(g, parcel.to),
      do: pin(g, parcel.to).do,
    });
    options.push({
      label: t("退回口信", "Return message"),
      do() {
        cancelRelay(g);
        g.say(t("已退回，随时可以再接。", "Returned. Pick it up again any time."));
      },
    });
  }
  const entries = g.b.world.items.filter((e) => !local || e.island === local);
  const first = page * 7;
  for (const e of entries.slice(first, first + 7)) {
    const n = g.growth.links.get(e.id)?.length || 0;
    const c = g.growth.chapters.get(e.id);
    options.push({
      label: e.title,
      detail:
        item(g, e) + (c ? " · " + hallName(c, t) : "") + (n ? t(" · 口信 ", " · Messages ") + n : ""),
      do: () => {
        const extras = [false, true].flatMap((series) => {
          const v = supply(g, e, series);
          return v
            ? [t("每日 · ", "Daily · ") + t(goods[v.item][0], goods[v.item][1]) + " × " + v.amount]
            : [];
        });
        return {
          overline: resident(g, e),
          title: e.title,
          body: detail(g, e),
          tags: extras,
          options: [pin(g, e)],
        };
      },
    });
  }
  if (page > 0)
    options.push({ label: t("上一页", "Previous"), do: () => neighborhoodBook(g, page - 1, local) });
  if (first + 7 < entries.length)
    options.push({ label: t("下一页", "Next"), do: () => neighborhoodBook(g, page + 1, local) });
  return {
    title: t("湖畔新事", "Lake life"),
    body: t(
      "选一处标记方向，亲自靠近发光的书卷、花笺或工坊。按互动键帮忙、领物资或捎口信。",
      "Set a bearing, then walk to the marked book, note or workshop. Interact to help, collect supplies or carry a message.",
    ),
    options,
  };
}
