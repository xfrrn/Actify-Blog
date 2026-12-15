import { frame, makeStory, respond, type Moment } from "./story.ts";
import { freshProgress, type Progress } from "./encounters.ts";
import { commission, themeFor, type Visit, type Job } from "./followups.ts";
import { hash, type Entry, type World } from "./engine.ts";

// No copied post titles, dialogue, HTML, coordinates or links in reader saves.
export type Book = {
  harbor?: string;
  library?: string;
  garden?: string;
  decor: "" | "lantern" | "firefly";
  port: string;
  distance: number;
  festival?: boolean;
  visits: Visit[];
  pending?: Job & { step: "invite" | "task" | "crossing"; surprise?: "paper" | "meteor" };
};
const stamp = (e: Pick<Entry, "id" | "status">) => e.id + "/" + e.status;
const tokens = (w: World) => w.items.map(stamp);
const gift = (p: Progress, prize?: string) =>
  prize ? [...new Set([...p.found, prize])].slice(-32) : p.found;
const supported = (job: Job, e: Entry | undefined) =>
  !!e &&
  stamp(e) === stamp(job) &&
  (job.theme === "shop" || (job.island === e.island && themeFor(e) === job.theme));
const anchors = (moments: Moment[]) => [...new Set(moments.flatMap((m) => m.sources.map((s) => s.id)))];
const at = (world: World, key: string) => world.islands.some((i) => i.key === key);

// A single, repeatable chance on a real stretch of open water. The little
// paper boat only exists once a reader has helped the bookshop open.
function surprise(world: World, p: Progress, job: Job, b: Book) {
  if (b.port === job.island || job.theme === "shop") return;
  const roll = hash([world.ledger.seed, p.trail, p.day, stamp(job), "lake"].join("/"));
  const paper =
    !p.found.includes("纸船书签") && b.visits.some((v) => v.theme === "shop" && v.island === b.port);
  const meteor = !p.found.includes("流星拓片");
  if (paper && roll % 3 !== 0) return "paper";
  if (meteor && (roll % 4 === 0 || job.theme === "stars")) return "meteor";
}
function detour(boat: boolean, blue: boolean, en: boolean) {
  const roof = en ? (blue ? "blue" : "red") : blue ? "蓝" : "红";
  return boat
    ? {
        title: en ? "A paper boat in the wake" : "有只纸船追了上来",
        words: en
          ? "A child waved from under the " +
            roof +
            " awning. A little paper boat is carrying a bookmark for you."
          : "书店" +
            roof +
            "雨棚下的孩子朝你挥手。她放的纸船漂到了船边，里面有张书签，写着「送给帮我们搭棚的人」。",
        action: en ? "Lift it out of the water" : "俯身捞起纸船",
        arrival: en ? "You tucked the bookmark into your pocket. " : "你把书签收进了口袋。",
      }
    : {
        title: en ? "A shower of falling stars" : "流星落进了湖里",
        words: en
          ? "The lake is reflecting a meteor shower. Your oars are scattering the trails. Stop for a moment to trace them."
          : "船桨打碎了流星的倒影。把桨收起来，等湖面平静，你就能把星星划过的路线描在航海日志上。",
        action: en ? "Rest the oars and trace the stars" : "停桨，描下流星的轨迹",
        arrival: en ? "The sketch is safe in your log. " : "你把画好的星图夹进了日志。",
      };
}

function choose(world: World, p: Progress, b: Book) {
  const origin = new Set(p.origin);
  const done = new Set(b.visits.map(stamp));
  const known = new Set(p.known);
  const recent = b.visits.at(-1);
  const needsShop = b.harbor && at(world, b.harbor) && !b.visits.some((v) => v.theme === "shop");
  let best = -Infinity,
    next: Job | undefined;
  for (const e of world.items) {
    if (done.has(stamp(e)) || (origin.has(e.id) && (e.kind !== "project" || known.has(stamp(e))))) continue;
    const theme = themeFor(e);
    // Each reader has a reproducible draw. Newly published items precede the backlog.
    const score =
      (!known.has(stamp(e)) ? 20 : 0) +
      (theme === "chapter" ? 3 : 0) +
      (theme !== recent?.theme ? 1 : 0) +
      (e.island !== b.port ? 1 : 0) +
      hash([world.ledger.seed, p.trail || p.day, b.visits.length, stamp(e)].join("/")) / 4294967296;
    if (score <= best) continue;
    best = score;
    next = { id: e.id, status: e.status, theme, island: e.island };
  }
  // A shop is a sequel to the captain's delivery. Do not consume a
  // separate article (e.g. a star chart) to unlock it.
  if (needsShop && (!next || known.has(stamp(next)))) {
    const cargo = world.items.filter((e) => origin.has(e.id) && e.kind === "post");
    const book = cargo.find((e) => e.series && e.chapter > 0) || cargo[0];
    if (book) return { id: book.id, status: book.status, theme: "shop" as const, island: b.harbor! };
  }
  return next;
}
export function voyage(world: World, saved: Progress, english = false) {
  let progress = saved;
  let opening = makeStory(world, saved.day, saved.origin);
  let main = frame(opening, saved.journey);
  const interrupted = !!saved.journey && saved.journey.at !== main.moment?.key;
  // Old lab files can already be at the ending. Do not require a replay to get a letter.
  if (!saved.book && !interrupted && main.moment?.id === "end") {
    progress = {
      ...saved,
      origin: anchors(opening.moments),
      known: saved.known || tokens(world),
      book: {
        harbor: opening.harbor,
        library: opening.library,
        garden: opening.garden,
        decor: main.decor,
        port: main.island,
        distance: main.distance,
        visits: [],
      },
    };
  }
  if (!progress.book) {
    if (interrupted) {
      opening = makeStory(world, saved.day);
      main = frame(opening);
    }
    return { progress, story: opening, current: main, interrupted, opening, job: undefined, english };
  }
  const b = progress.book,
    byID = new Map(world.items.map((e) => [e.id, e]));
  // If the original quest disappeared, the generic delivery that a new
  // visitor would get is not part of this reader's past.
  if (interrupted && opening.moments[0]?.id === "delivery" && (b.harbor || b.library || b.garden))
    opening = { ...opening, moments: [] };
  const story = { ...opening, harbor: b.harbor, library: b.library, garden: b.garden };
  const visible = b.visits.filter((v) => {
    const e = byID.get(v.id);
    return e && (v.theme !== "chapter" || (e.series && e.chapter > 0));
  });
  const previous = visible.at(-1);
  const pending =
    b.pending && supported(b.pending, byID.get(b.pending.id)) && at(world, b.pending.island)
      ? b.pending
      : undefined;
  const candidate = pending || choose(world, progress, b);
  const fresh = candidate && !(progress.known || []).includes(stamp(candidate));
  // Even a large archive should have a first-night finale. A pending letter
  // always takes precedence, including when it is temporarily unavailable.
  const homecoming =
    !b.festival && !b.pending && world.items.length > 0 && (!candidate || (b.visits.length >= 6 && !fresh));
  const job = homecoming ? undefined : candidate;
  const step = pending?.step || "end";
  const island = at(world, b.port) ? b.port : "home";
  const key = "return/" + b.visits.length;
  const scene = (data: Partial<Moment>): Moment => ({
    key,
    id: step,
    island,
    actor: "reader",
    chapter: english ? "By the lake" : "湖畔来信",
    title: english ? "The boat is back" : "小船回到了岸边",
    words: english
      ? "The pier is quiet. A new publication can bring another letter."
      : "码头静了下来。下次有新文章、短记或作品时，还会有人来找你。",
    sources: [],
    actions: [],
    ...data,
  });
  let moment = scene({});
  if (!b.visits.length && !interrupted && main.moment?.id === "end") {
    moment = { ...main.moment, island, actions: [] };
  } else if (previous && previous === b.visits.at(-1)) {
    const e = byID.get(previous.id)!;
    const s = commission(previous, { ...e, status: previous.status }, english, false);
    moment = scene({
      actor: s.actor,
      chapter: s.chapter,
      sources: [e],
      title: s.outcome,
      words: previous.pick === "warm" ? s.one : s.two,
    });
  }
  if (homecoming) {
    moment.words += english
      ? " There’s a light waiting for you at the cabin."
      : " 看，小屋那边有人在朝你晃灯！";
    moment.actions = [{ id: "homecoming", label: english ? "Follow the lights home" : "循着灯光回小屋" }];
  }
  if (b.festival && island === "home" && !pending) {
    const shop = visible.find((v) => v.theme === "shop");
    const note = shop
      ? english
        ? "Mia folded a lantern from a scrap of the " +
          (shop.pick === "cool" ? "blue" : "red") +
          " awning. "
        : "米娅把搭雨棚剩下的" + (shop.pick === "cool" ? "蓝" : "红") + "布做成了一盏船灯。"
      : "";
    moment = scene({
      key: "festival",
      chapter: english ? "Homecoming" : "归航灯会",
      title: english ? "A light for the ferryman" : "这一次，大家为你点灯",
      words:
        note +
        (english
          ? "The people you helped have come to see you home. Each lantern on the lake is a thank-you."
          : "你帮过的人都来了。他们把灯放进湖里，一盏接一盏，照亮了你回家的路。"),
    });
  }
  if (job) {
    const e = byID.get(job.id)!;
    const s = commission(
      job,
      e,
      english,
      visible.some((v) => v.theme === job.theme),
    );
    const port = world.islands.find((i) => i.key === job.island)!;
    if (step === "end") {
      moment.actions = [
        {
          id: "letter",
          label: english
            ? fresh
              ? "New arrival · Open letter"
              : "Open the next letter"
            : job.theme === "shop"
              ? "拆开米娅的回信"
              : fresh
                ? "新内容 · 拆开来信"
                : "拆开下一封信",
        },
      ];
    } else {
      const remote = job.island !== island;
      const dest = english ? englishPlace(port.name) : port.name;
      const content = { chapter: s.chapter, actor: s.actor, sources: [e], key: step + "/" + stamp(e) };
      const trip = pending?.surprise;
      const surpriseScene = trip
        ? detour(trip === "paper", b.visits.find((v) => v.theme === "shop")?.pick === "cool", english)
        : undefined;
      moment =
        step === "crossing" && surpriseScene
          ? scene({
              ...content,
              actor: "player",
              crossing: trip,
              chapter: english ? "On the water" : "湖心偶遇",
              title: surpriseScene.title,
              words: surpriseScene.words,
              actions: [{ id: "collect", label: surpriseScene.action }],
            })
          : step === "invite"
            ? scene({
                ...content,
                title: s.chapter,
                words: s.intro,
                actions: [
                  {
                    id: "accept",
                    label: remote
                      ? english
                        ? "Deliver to " + dest
                        : "接下委托，去" + dest
                      : english
                        ? "Meet at the pier"
                        : "到栈桥边帮忙",
                  },
                ],
              })
            : scene({
                ...content,
                island: job.island,
                title: s.title,
                words: (surpriseScene?.arrival || "") + s.words,
                actions: [
                  { id: "warm", label: s.warm },
                  { id: "cool", label: s.cool },
                ],
              });
    }
  }
  const current = {
    ...main,
    index: opening.moments.length + b.visits.length,
    moment,
    island: moment.island,
    festival: b.festival,
    distance: b.distance + (step === "crossing" ? 0.5 : 0),
    lit: !!b.harbor,
    shelf: !!b.library,
    decor: b.decor,
    visits: visible,
  };
  return { progress, story, current, opening, interrupted: !!b.pending && !pending, job, english };
}
export type Voyage = ReturnType<typeof voyage>;

// Compute the candidate state without mutating the current save. The renderer
// commits it only when the camera arrives, even if the player leaves mid-shot.
export function advance(world: World, run: Voyage, id: string) {
  const { progress: p, current, story, job, english } = run;
  const action = current.moment?.actions.find((c) => c.id === id);
  if (!action) return { retry: "请先完成眼前的事。" } as const;
  let updated: Progress;
  if (!p.book) {
    const response = respond(story, run.interrupted ? undefined : p.journey, id);
    if (!response.journey) return { retry: response.retry } as const;
    const next = frame(story, response.journey);
    const prize = {
      docked: "港口明信片",
      bound: "借书卡",
      end: next.decor === "lantern" ? "灯笼书签" : next.decor === "firefly" ? "萤火书签" : "摆渡纪念章",
    }[next.moment.id];
    updated = {
      ...p,
      origin: anchors(story.moments),
      known: run.interrupted ? tokens(world) : p.known || tokens(world),
      journey: response.journey,
      found: gift(p, prize),
      lit: next.lit ? story.mailToken || "" : "",
      mirror: ["translated", "signal"].includes(next.moment.id) || next.lit ? story.mailToken || "" : "",
    };
  } else if (id === "homecoming") {
    updated = {
      ...p,
      found: gift(p, "归航船灯"),
      book: {
        ...p.book,
        festival: true,
        port: "home",
        distance: p.book.distance + Number(current.island !== "home"),
      },
    };
  } else {
    if (!job) return { retry: "这封信已经送到了。" } as const;
    const book = { ...p.book };
    if (id === "letter") book.pending = { ...job, step: "invite" };
    const encounter = id === "accept" ? surprise(world, p, job, book) : book.pending?.surprise;
    if (id === "accept" && encounter) {
      book.pending = { ...job, step: "crossing", surprise: encounter };
    } else if (id === "accept" || id === "collect") {
      book.pending = { ...job, step: "task", surprise: encounter };
      if (current.island !== job.island || id === "collect") book.distance++;
      book.port = job.island;
    }
    if (id === "warm" || id === "cool") {
      const { id: source, status, theme, island } = job;
      book.visits = [...book.visits, { id: source, status, theme, island, pick: id }];
      delete book.pending;
    }
    const prize =
      id === "collect"
        ? encounter === "paper"
          ? "纸船书签"
          : "流星拓片"
        : book.pending
          ? undefined
          : medals[job.theme];
    updated = { ...p, book, found: gift(p, prize) };
  }
  return { next: voyage(world, updated, english), label: action.label } as const;
}
export const medals = {
  shop: "开店铜钥匙",
  chapter: "续章丝带",
  press: "工坊灯芯",
  stars: "星图碎片",
  market: "夜市铜币",
  garden: "岸边花种",
  mail: "湖畔邮票",
  shelf: "借书标签",
  photo: "湖景相片",
};
export function replay(p: Progress): Progress {
  return {
    ...freshProgress(),
    trail: p.trail,
    found: p.found,
    day: p.day === Number.MAX_SAFE_INTEGER ? 1 : p.day + 1,
  };
}

const placeNames: Record<string, string> = {
  湖畔小屋: "Lake Cabin",
  远灯港: "Beacon Bay",
  晶石工坊: "Workshop",
  藏书林: "Book Grove",
  花信屿: "Bloom Isle",
  观星台: "Star Point",
  风帆集市: "Sail Market",
  湖心航道: "Open Water",
};
export function englishPlace(name: string) {
  const [base, area] = name.split(" · ");
  return (placeNames[base] || base) + (area ? " " + area.split(" ").at(-1) : "");
}
