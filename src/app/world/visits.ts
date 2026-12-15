import { type Lake, type Near, unlocked } from "@/lib/world/open/simulation";
import { type Entry } from "@/lib/world/engine";
import { count, remember, type Contract } from "@/lib/world/open/save";
import { type Land, distance } from "@/lib/world/open/geography";
import { claim, discoveries, type Find } from "@/lib/world/open/tides";
import { type T, bloomAt } from "@/lib/world/open/climate";
import { greet, who, requests, outcome, localJobs, settle, greeting } from "@/lib/world/open/errands";
import {
  achievements,
  ability,
  power,
  inspect,
  consume,
  craft,
  trade,
  tradePrice,
  prices,
  list,
  goods,
  exchange,
  enough,
  recipes,
  edition,
  type Good,
} from "@/lib/world/open/supplies";
import { actors, trophy } from "@/lib/world/language";
import { ferryMenu, scene, ledger, neighbours } from "./mail";
import { atSea } from "@/lib/world/open/shipping";
import { issued, postOffice } from "./counter";
import { checkIn, duty } from "./duty";
import { album, bench } from "./weekend";
import { type Speaker } from "@/lib/world/open/script";
import { dayLength } from "@/lib/world/open/climate";
import { cabin, almanac, fairGame } from "./local-life";
import { vignette, scrapbook } from "./street";
import { taleBook, talePanel } from "./legends";
import { focused, lines, progress } from "@/lib/world/open/legends";
import { today } from "@/lib/world/open/calendar";
import { direction, restriction } from "@/lib/world/open/bearing";
import { add, point } from "@/lib/world/open/geography";
import { enrich, neighborhoodBook, seriesHall } from "./lake-life";

export type Option = {
  landKey?: string;
  label: string;
  do?: () => Panel | void;
  href?: string;
  disabled?: boolean;
  detail?: string;
};
export type Panel = {
  card?: { land: Land; day: number };
  title: string;
  body?: string;
  options?: Option[];
  kind?: "chart" | "settings" | "save" | "tale" | "bottles";
  speaker?: Speaker;
  tags?: string[];
  overline?: string;
};
export function panel(title: string, body = "", options: Option[] = [], tags?: string[]): Panel {
  return { title, body, options, tags };
}
export function bookURL(e: Entry, en: boolean) {
  return (
    (e.kind === "project"
      ? "/projects/"
      : (en ? e.languages.includes("en") : !e.languages.includes("zh"))
        ? "/blog/"
        : "/zh/blog/") + encodeURIComponent(e.slug)
  );
}
function link(e: Entry, g: Lake): Option {
  return { label: e.title, href: bookURL(e, g.english) };
}
function manuscript(g: Lake, e: Entry) {
  const { t, s } = g;
  const fresh = inspect(s, e);
  const note =
    e.kind === "project"
      ? e.status === "Live"
        ? t(...ability[power(e)])
        : e.status === "Archived"
          ? t("旧工坊 · 留下了一块铜矿。", "Former workshop · Ore")
          : t("施工中 · 帮忙整理工具，获得铜矿。", "Under construction · Ore")
      : e.kind === "note"
        ? t("花笺 · 花瓣 × 2", "Flower note · Petal × 2")
        : e.series
          ? e.series + " · " + e.chapter + t(" 章 · 三枚铜币", " · Three coins")
          : t("航海手稿 · 铜币 × 1", "Field notes · One coin");
  const a = panel(
    e.title,
    (fresh ? t("已记入图鉴 · ", "Recorded · ") : t("已收藏 · ", "In journal · ")) + note,
    [{ ...link(e, g), label: t("在新标签页阅读", "Read in new tab") }],
  );
  a.overline = g.name(g.land);
  const tale = e.legend && g.legends.get(e.legend.ref);
  if (tale) {
    const w = lines(g,tale);
    a.options?.unshift({label: "✦ " + w.npc, detail:w.title, do:()=>talePanel(g,tale)});
  }
  if (fresh && e.kind === "post" && s.flags["gift.lens"])
    a.tags = [t("译读 · 额外获得一枚铜币", "Reading bonus · One coin")];
  issued(g, e, a);
  enrich(g,e,a);
  return a;
}
function market(g: Lake) {
  const { t, s, b, land: l } = g;
  const sell = Object.keys(prices).filter((k) => s.bag[k]) as Good[];
  const stock: Good[] = ["wood", "berry", "herb", "shell", "ore"];
  if (s.flags.crane || l.tier >= 3) stock.push("glow", "bloom", "mushroom");
  function deal(k: Good, selling: boolean) {
    const price = tradePrice(s, l, b, k, selling);
    return {
      label:
        (selling ? t("卖出 ", "Sell ") : t("买入 ", "Buy ")) +
        t(...goods[k]) +
        " · " +
        price +
        t(" 铜币", " coins"),
      detail: t("持有 ", "Owned ") + (s.bag[k] || 0),
      disabled: !selling && (s.bag.coin || 0) < price,
      do() {
        trade(s, l, b, k, selling);
        return market(g);
      },
    };
  }
  return panel(t("船商的货箱", "Trading post"), t("铜币 · ", "Coins · ") + (s.bag.coin || 0), [
    ...sell.map((k) => deal(k, true)),
    ...stock.map((k) => deal(k, false)),
  ]);
}
function workshop(g: Lake, kitchen: boolean) {
  const { t, s } = g;
  const opts = recipes
    .filter((r) => !!r.kitchen === kitchen)
    .map((r) => {
      const owned = !!(r.once && s.bag[r.item]);
      const need = Object.entries(r.cost)
        .map(([k, n]) => t(...goods[k as Good]) + " " + (s.bag[k] || 0) + "/" + n)
        .join(" · ");
      return {
        label: t(...goods[r.item]) + (owned ? t(" · 已装备", " · Equipped") : ""),
        disabled: owned || !enough(s, r.cost),
        detail: t(...r.desc) + "\n" + need,
        do() {
          if (craft(s, r.item)) g.say("+1  " + t(...goods[r.item]));
          return workshop(g, kitchen);
        },
      };
    });
  return panel(
    kitchen ? t("炉边烹饪", "Cook") : t("工作台", "Workbench"),
    t("材料齐全时，选择配方即可制作。", "Select a recipe when you have enough materials."),
    opts,
  );
}
export function pack(g: Lake) {
  const { s, t } = g;
  const opts: Option[] = [];
  for (const k of ["tea", "pie"] as const)
    if (s.bag[k])
      opts.push({
        label: t("享用 ", "Use ") + t(...goods[k]),
        detail: t(...recipes.find((a) => a.item === k)!.desc),
        do() {
          consume(s, k);
          g.say(t("健步如飞", "Fleet of foot"));
        },
      });
  const tags = Object.keys(goods)
    .filter((k) => s.bag[k])
    .map((k) => t(...goods[k as Good]) + " × " + s.bag[k]);
  for (const k of Object.keys(ability) as (keyof typeof ability)[])
    if (s.flags[k]) tags.push(t(...ability[k]));
  for (const a of g.legends.values())
    if (progress(s,a.story)>=2) tags.push("✦ "+lines(g,a).item);
  return panel(
    t("随身行囊", "Backpack"),
    (s.buff > s.age ? t("健步 · 剩余 ", "Speed boost · ") + Math.ceil(s.buff - s.age) + " s\n" : "") +
      t(
        "回屋用工作台制作装备，或到炉边煮茶。白天找居民交易。",
        "Use a workshop or stove indoors. Meet residents to trade.",
      ),
    opts,
    tags,
  );
}
function errand(g: Lake, e: Contract) {
  const r = requests[e.id],
    { s, t } = g;
  const opts: Option[] = [];
  const l = g.b.lookup.get(r.to)!;
  if (e.state === "offer") {
    opts.push(
      {
        label: t("接下委托", "Accept"),
        do() {
          e.state = "accepted";
          if (l.key !== s.port) s.goal = l.key;
          g.say(t("委托已加入旅志", "Added to journal"));
        },
      },
      {
        label: t("婉拒，交给居民", "Decline, let the villagers handle it"),
        do() {
          settle(s, e, "declined");
          return panel(t(...r.title), outcome(e, t));
        },
      },
    );
  } else if (e.state === "accepted" && l.key === s.port) {
    for (const result of (r.other ? ["helped", "shared"] : ["helped"]) as ("helped" | "shared")[]) {
      opts.push({
        label: result === "shared" ? t(...r.other!) : t("交付材料", "Deliver"),
        disabled: !enough(s, r.cost),
        do() {
          if (settle(s, e, result)) return panel(t(...r.title), outcome(e, t) + "\n+ " + list(r.reward, t));
        },
      });
    }
  }
  return panel(
    t(...r.title),
    t(...r.task) +
      "\n\n" +
      t("目的地 · ", "To · ") +
      g.name(l) +
      "\n" +
      list(r.cost, t) +
      "\n" +
      t("报酬 · ", "Reward · ") +
      list(r.reward, t) +
      "\n" +
      t("剩余 ", "Remaining ") +
      Math.ceil(e.end - s.age) +
      " s",
    opts,
  );
}
function letters(g: Lake, retry = false): Panel | void {
  const { t, s, moment: m } = g;
  if (!m) return;
  const who = actors[m.actor];
  const opts = m.actions.map((a) => ({
    label: a.label,
    do() {
      if (!g.respond(a.id)) return letters(g, true);
      if (g.canTell) return letters(g);
      const next = g.moment;
      if (next?.crossing) g.say(t("出航后，在水面查看动静", "Cast off and inspect the water"));
      else if (next)
        g.say(t("下一站 · ", "Next · ") + g.name(g.b.lookup.get(next.island)!) + t("的告示牌", " board"));
    },
  }));
  return {
    ...panel(
      m.title,
      (retry ? g.notice + "\n" : "") + m.words + (m.quote ? "\n\n“" + m.quote + "”" : ""),
      [...opts, ...m.sources.map((e) => link(e, g))],
      s.story.found.slice(-3).map((k) => (g.english ? trophy(k) : k)),
    ),
    overline: t(who[0], who[1]),
  };
}
function board(g: Lake, talk: boolean) {
  const { s, t, land: l } = g;
  const opts: Option[] = [];
  if (talk) greet(s, l.zone, g.c);
  if (g.canTell && g.moment)
    opts.push({ label: t("来信 · ", "Letter · ") + g.moment.title, do: () => letters(g) });
  for (const e of localJobs(s, l.key))
    opts.push({
      label:
        (e.state === "offer" ? t("委托 · ", "Request · ") : t("交付 · ", "Deliver · ")) +
        t(...requests[e.id].title),
      do: () => errand(g, e),
    });
  if (talk || l.zone === "startup") opts.push({ label: t("买卖物品", "Trade"), do: () => market(g) });
  if (talk && s.bag.berry && s.flags["gift." + l.zone] !== g.c.day)
    opts.push({
      label: t("送一颗野莓", "Offer a berry"),
      do() {
        s.flags["gift." + l.zone] = g.c.day;
        count(s.bag, "berry", -1);
        count(s.bonds, l.zone);
        g.say(t("好感 +1", "Friendship +1"));
      },
    });
  if (!talk) opts.push({ label: t("本岛书目", "Local catalog"), do: () => catalog(g, l) });
  if(l.items.length&&!l.district)opts.push({label:t("湖畔新事","Lake life"),do:()=>neighborhoodBook(g,0,l.key)});
  return panel(
    talk ? who(l.zone, t) + " · ♥ " + (s.bonds[l.zone] || 0) : g.name(l) + " · " + t("告示牌", "Board"),
    talk ? greeting(s, l.zone, t) : t("来信和委托都可以留到下次。", "Letters and requests are optional."),
    opts,
  );
}
function catalog(g: Lake, l: Land) {
  const { t } = g;
  return panel(
    g.name(l),
    l.district
      ? t(
          "这里收录同一分类的手稿。取件请到旅志里的湖畔邮局查看原件位置。",
          "A collection by category. Check Lake post in your journal to locate the original.",
        )
      : l.items.length
        ? t(
            "走近书卷、花笺和工坊台，就能收录到图鉴。",
            "Find each book, note or bench on foot to collect it.",
          )
        : t("这里的书架还空着。", "No books here yet."),
    l.items.map((e) => link(e, g)),
  );
}
function secret(g: Lake) {
  const { s, t } = g;
  if (unlocked(s))
    return t(
      "带着萤灯，从小屋向南航行。越过蜜梨圃，流萤洲的浅滩就能靠岸了。",
      "Sail south past Honey Orchard. Your lamp will guide you to Firefly Haven.",
    );
  if (!s.flags.duck)
    return t(
      "小屋以西，芦苇湾有只小鸭被旧渔线困住了。",
      "Free the duck caught in fishing line at Reedwater, west of the cabin.",
    );
  if (!s.flags.mist)
    return t(
      "去小屋西北方的雾中信标。带三个彩贝拓印石碑，或者用工坊的译文镜。",
      "Northwest of the cabin, copy the Mist Beacon stone with three shells or a translator.",
    );
  if (!s.flags.ruin)
    return t(
      "小屋正东的沉钟遗迹里还有半块星纹石碑。",
      "Find the matching star stone at Sunken Bells east of home.",
    );
  return t(
    "两朵月光花、一枚彩贝。采夜花，回到屋里的工作台做一盏萤灯。",
    "Take two moonflowers and a shell to a workbench for a glow lamp.",
  );
}
function bottles(g: Lake): Panel {
  return { kind: "bottles", title: g.t("旅人漂流瓶", "Bottle post"), overline: g.t("星落湖 · 水上邮路", "Starfall Lake · Water mail") };
}
export function journal(g: Lake): Panel {
  const { s, t, b } = g;
  const items = b.world.items.filter((e) => s.books.includes(edition(e)));
  const opts: Option[] = [];
  if (g.moment) {
    const m = g.moment;
    opts.push({
      label: t("来信 · ", "Mail · ") + m.title,
      detail: m.crossing
        ? t("上船后查看水面", "Inspect the water when sailing")
        : g.name(b.lookup.get(m.island)!) + " · " + t("告示牌", "Board"),
      do() {
        if (!m.crossing) s.goal = m.island;
        g.say(t("留意金色方向标", "Follow the gold arrow"));
      },
    });
  }
  for (const e of Object.values(s.events)) {
    const def = requests[e.id];
    if (!def || !["offer", "accepted"].includes(e.state)) continue;
    const loc = e.state === "offer" ? def.giver : def.to;
    opts.push({
      label:
        (e.state === "offer" ? t("待接 · ", "Offered · ") : t("进行中 · ", "Active · ")) + t(...def.title),
      detail:
        g.name(b.lookup.get(loc)!) +
        " · " +
        Math.ceil(e.end - s.age) +
        " s\n" +
        t(...def.task) +
        "\n" +
        list(def.cost, t),
      do() {
        s.goal = loc;
        g.say(t("已标记方向", "Bearing set"));
      },
    });
  }
  const badges = achievements(s);
  opts.push(
    {
      label:
        t("图鉴与成就", "Field guide") + " · " + badges.filter((a) => a[2]).length + "/" + badges.length,
      do: () =>
        panel(
          t("湖畔图鉴", "Field guide"),
          t("古印 ", "Seals ") +
            s.relics.length +
            "/8   ·   " +
            t("鱼类 ", "Fish ") +
            s.species.length +
            "/5\n" +
            s.relics
              .map((x) => b.lookup.get(x))
              .filter((l) => !!l)
              .map((l) => g.name(l))
              .join(" · "),
          badges.map(([zh, en, yes]) => ({ label: (yes ? "✦  " : "◇  ") + t(zh, en), disabled: true })),
          [
            ...s.species.filter((x) => Object.hasOwn(goods, x)).map((x) => t(...goods[x as Good])),
            ...s.story.found.map((x) => (g.english ? trophy(x) : x)),
          ],
        ),
    },
    {
      label: t("居民与往事", "Friends & memories"),
      do: () =>
        panel(
          t("湖畔往事", "Lake memories"),
          s.history.map((e) => outcome(e, t)).join("\n\n") ||
            t("还没有完成的委托。", "No completed requests."),
          [],
          b.lands
            .filter((l) => !l.page && !l.wild)
            .map((l) => who(l.zone, t) + " ♥ " + (s.bonds[l.zone] || 0)),
        ),
    },
    {
      label: t("收藏的手稿", "Collected pages") + " · " + items.length + "/" + b.world.items.length,
      do: () =>
        panel(
          t("手稿", "Pages"),
          t("靠近岛上的书卷、花笺或作品台来收集。", "Examine books, notes and benches on each island."),
          items.map((e) => link(e, g)),
        ),
    },
    {
      label: t("三幕故事绘本", "Storybook"),
      detail: t("共用来信进度，保留你的湖上位置。", "Shares letter progress. Keeps your location."),
      href: (g.english ? "/world" : "/zh/world") + "?storybook=1",
    },
  );
  if (s.notes.length || s.stats.finds)
    opts.splice(0, 0, {
      label: t("探索足迹", "Travel log") + " · " + s.chart.length,
      detail:
        t("登岸 ", "Shores ") + s.seen.length + t("  ·  水上发现 ", "  ·  Finds ") + (s.stats.finds || 0),
      do() {
        const lines = s.notes.flatMap((n) => {
          const land = b.lookup.get(n.code.split(".")[0]);
          return land
            ? [t("第 ", "Day ") + n.day + t(" 天 · 初次抵达 ", " · Discovered ") + g.name(land)]
            : [];
        });
        const tags = Object.entries(discoveries)
          .filter(([k]) => s.stats["saw." + k])
          .map(([k, v]) => t(...v) + " × " + s.stats["saw." + k]);
        return panel(
          t("探索足迹", "Travel log"),
          lines.join("\n") || t("第一次出航", "First sailing"),
          [],
          tags,
        );
      },
    });
  opts.unshift(
    { label: t("最后一班夜邮", "Last Night Post"), do: () => ledger(g) },
    { label: t("旅人漂流瓶", "Bottle post"), detail: t("去栈桥或船上投捞，随时查看回信", "Cast or fish at a pier or aboard. Check replies here."), do: () => bottles(g) },
    ...(b.world.items.length?[{label:t("湖畔新事","Lake life")+" · "+b.world.items.length,detail:s.mail.relay?t("口信在途，查看目的地","Message en route"):t("读书、帮忙、收取工坊出品","Help out, collect goods and read"),do:()=>neighborhoodBook(g)}]:[]),
    ...(g.legends.size ? [{
      label: t("湖上奇遇", "Lake tales") + " · " + g.legends.size,
      detail: t("找蓝衣居民，沿着文章里的线索出航。", "Find visitors in blue and follow the stories behind the blog."),
      do: () => taleBook(g),
    }] : []),
    ...(s.mail.pages.sunday ? [{ label: t("老余的明信片", "Postcards from Yu"), do: () => album(g) }] : []),
    ...(s.mail.pages.office && !atSea(s)
      ? [{ label: t("湖畔邮局", "Lake post"), do: () => postOffice(g) }]
      : []),
    ...(s.mail.pages.office && !atSea(s)
      ? [{ label: t("班船值班簿", "Duty log"), do: () => duty(g) }]
      : []),
    { label: t("居民故事", "Neighbour stories"), do: () => neighbours(g) },
    { label: t("岛上偶遇", "Island stories") + " · " + s.mail.memories.length, do: () => scrapbook(g) },
    {
      label: t("湖区节历", "Lake calendar"),
      detail: today(g.c)
        .map((f) => f.name.split("|")[Number(g.english)])
        .join(" · "),
      do: () => almanac(g),
    },
  );
  return panel(t("旅志", "Journal"), secret(g), opts);
}
export function chart(g: Lake): Panel {
  const { s, t, b } = g;
  if (s.mail.shift) return { ...duty(g), kind: "chart" };
  const opts: Option[] = [];
  if (s.goal || s.mail.errand || s.mail.find)
    opts.push({
      label: t("取消方向标", "Clear bearing"),
      do() {
        delete s.mail.errand;
        delete s.mail.find;
        s.goal = "";
      },
    });
  for (const l of [...b.lands].sort((a, d) => distance(a, g.position) - distance(d, g.position))) {
    const visited = s.seen.includes(l.key);
    if (l.wild && !visited && !charted(g, l) && s.goal !== l.key) continue;
    opts.push({
      landKey: l.key,
      label: g.name(l),
      detail: !s.sailing && s.port === l.key
        ? t("你在这里", "You are here")
        : restriction(g, l) || direction(g, g.position, l) + " · " + Math.round(distance(g.position, l) / 4) + " m",
      disabled: !s.sailing && s.port === l.key,
      do() {
        delete s.mail.errand;
        delete s.mail.find;
        s.goal = l.key;
        g.say(t("方向已标记 · ", "Bearing · ") + g.name(l));
      },
    });
  }
  return {
    ...panel(t("航海图", "Lake chart") + "  " + s.seen.length + "/" + b.lands.length,
      t("点岛屿看航线，选列表直接标记方向。", "Tap an island to preview. Choose a row to set a bearing."), opts),
    kind: "chart",
  };
}
export function charted(g: Lake, l: Land) {
  const x = Math.round(l.x / 128),
    y = Math.round(l.y / 128),
    r = g.s.flags.scope ? 3 : 2;
  for (let i = -r; i <= r; i++)
    for (let j = -r; j <= r; j++) if (g.explored.has(x + i + "/" + (y + j))) return true;
  return false;
}
function seal(g: Lake) {
  const { s, t, land: l } = g;
  const fresh = remember(s.relics, l.key);
  const n = s.flags.lens ? 8 : 4;
  if (fresh) count(s.bag, "coin", n);
  const opts: Option[] = [];
  let body = secret(g);
  if (l.key === "moon") {
    if (!s.flags.moon)
      for (const [i, label] of [
        t("把灯留给小鸭", "Keep a light for the ducks"),
        t("把灯挂在船头", "Carry the light home"),
      ].entries()) {
        opts.push({
          label,
          do() {
            s.flags.moon = i + 1;
            if (i) s.flags.motor = 1;
            else s.flags.shelter = 1;
            return seal(g);
          },
        });
      }
    body =
      s.flags.moon === 1
        ? t(
            "小鸭带着家人搬进了藏书林。船灯每晚都在这里亮起。",
            "The ducks moved to Book Grove. Lamps light the haven each night.",
          )
        : s.flags.moon === 2
          ? t(
              "船头亮起了星灯，水流推着你的船走得更快了。",
              "Your prow shines. The current carries you faster.",
            )
          : t(
              "你救下的小鸭游了过来。它衔着一盏星灯，等你决定挂在哪儿。",
              "The duck you rescued brings a star lamp. Where should it shine?",
            );
  }
  return panel(
    g.name(l) + " · " + t("古印", "Seal"),
    (fresh ? t("初次拓印，铜币 +", "First imprint, coins +") + n + "\n\n" : "") + body,
    opts,
  );
}
function drift(g: Lake, f: Find): Panel {
  const { s, t } = g;
  const title = t(...discoveries[f.type]);
  const lines: Record<Find["type"], [string, string]> = {
    crate: ["木箱还很结实。可以拆开取木料，也可以留给米娅。", "Salvage the crate or leave it for Mia."],
    lost: [
      "一位船主折断了桨。给他一根松枝，或挂旗让邮船帮忙。",
      "A sailor broke an oar. Spare a branch or flag the ferry.",
    ],
    bottle: [
      "瓶子里有张纸条，上面写着一份手稿的名字。",
      "A slip in the bottle bears the name of a manuscript.",
    ],
    whale: [
      "星鲸浮到水面换气。它在等你停下船。",
      "A star whale surfaces to breathe. It waits for you to pause.",
    ],
    comet: ["星星掉在水里，光正在慢慢散去。", "Light from a fallen star is fading."],
    fish: ["船边聚了一群鱼，用网兜就能捞到。", "A shoal. There might be a koi for your net."],
  };
  function take(choice: "take" | "share") {
    const msg = claim(s, f, choice, t);
    g.finds = g.finds.filter((z) => z.id !== f.id);
    return panel(title, msg, f.item ? [link(f.item, g)] : []);
  }
  const opts: Option[] = [
    {
      label:
        f.type === "lost"
          ? t("挂起求助旗", "Raise a flag")
          : f.type === "whale"
            ? t("静静等它靠近", "Wait quietly")
            : t("打捞", "Collect"),
      do: () => take("take"),
    },
  ];
  if (f.type === "bottle")
    opts.push({ label: t("捞一封旅人来信", "Look for a traveler's note"), detail: t("保留手稿线索，看看附近有没有人寄来的信。", "Keep this clue and check for bottle mail."), do: () => bottles(g) });
  if (f.type === "lost" || f.type === "crate")
    opts.push({
      label: f.type === "lost" ? t("帮忙修桨 · 松枝 × 1", "Repair · 1 pine") : t("留给米娅", "For Mia"),
      disabled: f.type === "lost" && !s.bag.wood,
      do: () => take("share"),
    });
  return panel(title, t(...lines[f.type]) + (f.item ? "\n" + f.item.title : ""), opts);
}
export function visit(g: Lake, a: Near): Panel | void {
  const { s, c, land: l, t } = g;
  const o = a.spot;
  if (a.id === "legend") {
    const tale = focused(g);
    if (tale) return talePanel(g,tale);
    return;
  }
  if (a.id === "postbox") return postOffice(g, true);
  if (a.id === "bottles") return bottles(g);
  if (a.id === "hall") return seriesHall(g);
  if (a.id === "service") return duty(g);
  if (a.id === "shift") return checkIn(g);
  if (a.id === "cabin") return cabin(g);
  if (a.id === "incident") return vignette(g);
  if (a.id === "festival") {
    const f = today(c).find((f) => f.key === l.key);
    if (f) return fairGame(g, f);
  }
  if (a.id === "seat") {
    s.flags.sitting = 1;
    s.at = add(l, point(38, 84));
    g.stop();
    if (s.mail.pages.sunday) return bench(g);
    g.say(t("坐一会儿，移动就能起身。", "Rest a while. Move to stand."));
    return;
  }
  if (a.id.startsWith("mail.")) return scene(g, a.id.slice(5));
  if (a.id === "takehelm") {
    s.mail.ride = null;
    g.stop();
    return;
  }
  if (a.id === "ferry") return ferryMenu(g);
  if (a.find) return drift(g, a.find);
  if (o?.entry) return manuscript(g, o.entry);
  if (o && g.gather(o)) return;
  switch (a.id) {
    case "pier":
      g.board();
      return;
    case "beach":
      g.beach();
      return;
    case "fish":
      g.fish();
      return;
    case "door":
    case "exit":
      g.enter(a.id === "exit");
      return;
    case "story":
      return letters(g);
    case "trade":
      return market(g);
    case "npc":
    case "board":
      return board(g, a.id === "npc");
    case "shelf":
      return catalog(g, l);
    case "bench":
    case "stove":
      return workshop(g, a.id === "stove");
    case "bed":
      if (atSea(s))
        return panel(a.label, t("这一夜在等你送完信。", "This night will wait for your letter."));
      return panel(a.label, t("时间会推进，委托也可能到期。", "Time passes and requests can expire."), [
        ...[false, true].map((dusk) => ({
          label: dusk ? t("睡到晚上 20:00", "Rest until 20:00") : t("睡到早上 07:00", "Rest until 07:00"),
          do() {
            g.rest(dusk);
          },
        })),
        ...(l.key === "ai" && !g.c.winter
          ? [
              {
                label: t("等到冬天的早晨", "Wait for a winter morning"),
                do() {
                  g.elapse(
                    (9 - ((c.day - 1) % 12)) * dayLength +
                      ((7 - c.hour) * dayLength) / 24 +
                      (c.hour < 6 ? -dayLength : 0),
                  );
                  g.flash = 1;
                },
              },
            ]
          : []),
      ]);
    case "animal": {
      const key = "friend." + l.key;
      if (s.flags[key] !== c.day) {
        count(s.bag, l.key === "snow" ? "frost" : "shell");
        s.flags[key] = c.day;
        g.say(l.key === "snow" ? t("白鹿留下冰晶 +1", "Frost +1") : t("发现彩贝 +1", "Shell +1"));
      } else
        g.say(l.key === "home" ? t("呼噜呼噜…", "Prrrr…") : t("安静地陪它待一会儿", "A quiet moment."));
      return;
    }
    case "hint":
      if (l.key === "haven")
        return panel(
          a.label,
          t(
            "雾里全是暗礁。先找齐航海日志的残页，在观星台辨认航道。",
            "Reefs in the mist. Piece together Yu’s log at Star Point first.",
          ),
        );
      return panel(
        g.name(l),
        l.wild === "snow"
          ? t(
              "礁石太密，不能靠岸。冬天从观星台背后向北走过冰桥。",
              "Too rocky. Cross the ice north of Star Point in winter.",
            )
          : secret(g),
      );
    case "relic":
      return seal(g);
    case "nest":
      if (!s.flags.duck) {
        s.flags.duck = 1;
        count(s.bonds, "study");
        return panel(
          t("小鸭自由了", "The duck swims free"),
          t(
            "你解开了渔线。它衔来一小片刻着星星的石头。\n\n",
            "You freed the duck. It brought you a chip of carved stone.\n\n",
          ) + secret(g),
        );
      }
      return panel(t("空鸟窝", "Empty nest"), secret(g));
    case "star": {
      if (l.key === "mist" && !s.flags.mist && !s.flags.gloss) {
        return panel(
          a.label,
          t(
            "石碑的字看不懂。带译文镜来，或者用三枚彩贝拓印。",
            "Use a translator or trace the inscription with three shells.",
          ),
          [
            {
              label: t("拓印 · 彩贝 × 3", "Trace · 3 shells"),
              disabled: !enough(s, { shell: 3 }),
              do() {
                if (exchange(s, { shell: 3 }, {})) s.flags.mist = 1;
                return panel(a.label, secret(g));
              },
            },
          ],
        );
      }
      s.flags[l.key] = 1;
      return panel(t("记下了石碑上的星图", "Star chart recorded"), secret(g));
    }
    case "well":
      s.buff = Math.max(s.buff, s.age + 180);
      g.say(t("饮下泉水，三分钟内加速", "Spring water · 3 minutes of speed"));
      return;
    case "pot": {
      const phase = bloomAt(s);
      if (phase === "ripe") {
        delete s.flags.planted;
        count(s.bag, "glow", 2);
        g.say(t("月光花 +2", "Moonflower +2"));
        return;
      }
      if (phase === "growing")
        return panel(
          a.label,
          t("成熟还需要 ", "Ready in ") + Math.ceil(s.flags.planted + 129 - s.age) + " s",
        );
      return panel(
        a.label,
        t(
          "埋下一颗野莓，两分多钟后收获两朵月光花。",
          "Plant a berry. Two moonflowers grow in just over two minutes.",
        ),
        [
          {
            label: t("播种 · 野莓 × 1", "Sow · 1 berry"),
            disabled: !s.bag.berry,
            do() {
              if (exchange(s, { berry: 1 }, {})) s.flags.planted = Math.ceil(s.age + 1);
            },
          },
        ],
      );
    }
  }
}
export function settings(t: T, motion: boolean, toggle: () => void): Panel {
  return {
    ...panel(
      t("湖畔手册", "Lake guide"),
      t(
        "方向键或 WASD 移动，按住 Shift 加速。触屏拖动摇杆。走到亮点旁按 E 或空格互动，Q 切换目标。沿小屋前的石路向下登船，靠近任意可登陆的岸边下船。按 F 抛竿，指针进入金色区域时再按一次。\n\nL 航海日志 · M 海图 · B 行囊 · J 旅志 · Esc 返回。金色指引可随时在日志中收起。离开后日夜通常会轮转，每三天换季，最后一班夜邮会等你回来。",
        "Move with WASD, arrows or the stick. Shift to run. E or Space interacts. Q changes targets. Walk south from the cabin to board. Approach a coast to land. F to fish, press again when the cursor is in gold.\n\nL logbook · M chart · B bag · J journal · Esc back. Hide the gold guide in the logbook. Seasons change every three lake days. The last night post waits for you.",
      ),
      [
        {
          label: motion ? t("减少动态效果", "Reduce motion") : t("恢复动态效果", "Enable motion"),
          do: toggle,
        },
      ],
    ),
    kind: "settings",
  };
}
