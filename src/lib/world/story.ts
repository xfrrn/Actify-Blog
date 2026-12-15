import { hash, type Entry, type World } from "./engine.ts";
import { signal } from "./encounters.ts";

// A save refers to the event and the article IDs behind it, never to a map coordinate.
// The player can answer a question but cannot supply a destination or next event.
export type Journey = { at: string; decor: "" | "lantern" | "firefly" };
type Actor = "keeper" | "maker" | "captain" | "librarian" | "reader" | "player";
type Choice = { id: string; label: string; retry?: string; decor?: Journey["decor"] };
export type Moment = {
  id: string;
  key: string;
  chapter: string;
  island: string;
  actor: Actor;
  title: string;
  words: string;
  quote?: string;
  crossing?: "rain" | "ducks" | "paper" | "meteor";
  actions: Choice[];
  sources: Entry[];
};
type Episode = Pick<Moment, "chapter" | "sources"> & { token: string };
type Scene = Omit<Moment, "key" | "chapter" | "sources">;
const go = (label: string): Choice[] => [{ id: "continue", label }];

function manuscripts(entries: Entry[]) {
  const bySeries = new Map<string, Entry[]>();
  for (const e of entries) {
    if (e.kind !== "post" || !e.series || e.chapter < 1) continue;
    if (!bySeries.has(e.series)) bySeries.set(e.series, []);
    bySeries.get(e.series)!.push(e);
  }
  for (const set of bySeries.values()) {
    set.sort((a, b) => a.chapter - b.chapter || a.id.localeCompare(b.id, "en"));
    const second = set.find((e) => e.chapter > set[0].chapter);
    if (second) return [set[0], second] as const;
  }
}

export function makeStory(world: World, day = 1, origin?: string[]) {
  if (origin?.length) {
    const pinned = new Set(origin);
    const keep = (e: Entry) => pinned.has(e.id);
    world = {
      ...world,
      items: world.items.filter(keep),
      islands: world.islands.map((i) => ({ ...i, items: i.items.filter(keep) })),
    };
  }
  const moments: Moment[] = [];
  const ordered = world.islands.flatMap((i) => i.items);
  const mail = signal(world),
    books = manuscripts(ordered);
  const note = ordered.find((e) => e.kind === "note" && e.zone === "life");
  const name = (key: string) => world.islands.find((i) => i.key === key)!.name;
  const harbor = mail?.note.island,
    library = books?.[0].island,
    garden = note?.island;
  let continuity = "";
  const episode = (base: Episode) => (scene: Scene) => {
    const { token, ...common } = base;
    // Reordering or renaming posts keeps a checkpoint. Changing earlier story
    // dependencies must not silently award chapters the player never played.
    continuity = hash(continuity + "/" + scene.id + "/" + token).toString(36);
    moments.push({ ...common, ...scene, key: scene.id + "/" + token + "/" + continuity });
  };
  const letter = "My boat is full of books. Please light the deep-water dock.";
  const translation = "船上装满了书。请点亮深水码头的灯。";
  const delivery = library || garden;
  let arrival = "";
  if (mail) {
    const { tool, note: post, token } = mail;
    const port = post.island;
    const tell = episode({ token, chapter: "接邮船进港", sources: [post, tool] });
    tell({
      id: "call",
      island: "home",
      actor: "keeper",
      title: "邮船被困在雾里了",
      words:
        "摆渡人，能来港口帮个忙吗？送书的邮船困在雾里，找不到码头。船长米娅发来一封英文求助信，可我读不懂。",
      actions: go("答应帮忙，去" + name(port) + "取信"),
    });
    tell({
      id: "letter",
      island: port,
      actor: "keeper",
      title: "船长发来了这句话",
      quote: letter,
      words:
        "我只知道 boat 是船。" + name(tool.island) + "的阿川做了个翻译工具，你能帮我看看米娅需要什么吗？",
      actions: go("带上信，去" + name(tool.island)),
    });
    tell({
      id: "tool",
      island: tool.island,
      actor: "maker",
      title: "把船长的信放上工作台",
      words: "我做的「" + tool.title + "」能翻译这封信。试着把下面这句话译成中文。",
      quote: letter,
      actions: go("翻译这句话"),
    });
    tell({
      id: "translated",
      island: tool.island,
      actor: "maker",
      title: "她需要一个深水码头",
      quote: translation,
      words: "原来是书太重，船不能进浅水区。快把译文带回去，阿岚知道哪边水深。",
      actions: go("把译文带给阿岚"),
    });
    tell({
      id: "signal",
      island: port,
      actor: "keeper",
      title: "你来给邮船指路",
      words: "木栈桥那边水浅，只能停小船。灯塔下面水深，能停满载的邮船。你要打开哪边的灯？",
      quote: "船长需要停靠深水码头。",
      actions: [
        {
          id: "pier",
          label: "点亮木栈桥",
          retry: "木栈桥下水太浅，装满书的船会搁浅。看看另一边的深水码头。",
        },
        { id: "beacon", label: "点亮灯塔" },
      ],
    });
    tell({
      id: "docked",
      island: port,
      actor: "captain",
      title: "邮船靠岸了！",
      words: delivery
        ? "我看到你打开的灯了，谢谢你！这箱书是给" + name(delivery) + "的。能帮我捎一程吗？"
        : "我跟着你的灯光找到了深水码头。谢谢你！这张盖着港口邮戳的明信片送给你。",
      actions: go(delivery ? "接过书箱，送到" + name(delivery) : "收下明信片"),
    });
    if (delivery && delivery !== port) {
      // A reproducible pair of voyages has both encounters in a seeded order.
      // The boat is still on the leg out of the port. No artificial island is created.
      const pair = Math.floor((day - 1) / 2);
      const ducks = hash(`crossing/${world.ledger.seed}/${token}/${pair}`) % 2 === day % 2;
      const passage = { id: "crossing", island: port, actor: "player" } as const;
      if (ducks) {
        tell({
          ...passage,
          crossing: "ducks",
          title: "有只小鸭掉队了",
          words: "鸭妈妈带着小鸭横穿航道。最后那只还在使劲追，再往前划，船头的浪会把它推远。",
          actions: [{ id: "wait", label: "收起桨，等它跟上" }],
        });
        arrival = "我在岸上看见了，那只小鸭追上妈妈了！";
      } else {
        tell({
          ...passage,
          crossing: "rain",
          title: "雨点落在书箱上了",
          words: "离岸时还好好的，划到湖心却下起了雨。木箱的盖子有道缝，座位下正好有一块油布。",
          actions: [{ id: "cover", label: "拿出油布，盖好书箱" }],
        });
        arrival = "多亏你盖了油布，书一页都没湿！";
      }
    }
  }
  if (books) {
    const [first, second] = books;
    const token = first.id + "/" + second.id;
    const tell = episode({ token, chapter: "装订新书", sources: [first, second] });
    if (!mail)
      tell({
        id: "parcel",
        island: "home",
        actor: "librarian",
        title: "书稿要送去装订",
        words:
          "你是湖上的摆渡人。小禾托你把《" +
          first.series +
          "》的两份手稿送到" +
          name(first.island) +
          "，她在码头等你。",
        actions: go("带上两份手稿"),
      });
    const pages: Choice[] = [
      { id: "early", label: "第 " + first.chapter + " 章 · " + first.title },
      {
        id: "late",
        label: "第 " + second.chapter + " 章 · " + second.title,
        retry: "这一章排在后面。先找章节编号更小的那份手稿。",
      },
    ];
    if (hash(token + "/" + world.ledger.seed) % 2) pages.reverse();
    tell({
      id: "sort",
      island: first.island,
      actor: "librarian",
      title: "哪份手稿该放在前面？",
      words:
        (arrival || (mail ? "谢谢你把书箱送来！" : "你来得正好！")) +
        "《" +
        first.series +
        "》的两份手稿混在了一起。请按章号从小到大选出第一份。",
      actions: pages,
    });
    tell({
      id: "bound",
      island: first.island,
      actor: "librarian",
      title: "《" + first.series + "》上架了",
      words: note
        ? "第一本已经放在书架上了。小满约了邻居们一起读，你把另一本带给她吧。"
        : "我把封面缝好了。你看，新书就放在岛边的书架上，明天大家都能借了。",
      actions: go(note ? "带上新书，送到" + name(note.island) : "收下借书卡"),
    });
  }
  if (note) {
    const tell = episode({ token: note.id, chapter: "树下的读书会", sources: [note] });
    if (!mail && !books)
      tell({
        id: "invite",
        actor: "reader",
        island: "home",
        title: "小满想请你送一本书",
        words: "小满在短记《" + note.title + "》下约了邻居们读书。大家都到了，就差你把书送过去了。",
        actions: go("带书去" + name(note.island)),
      });
    tell({
      id: "party",
      island: note.island,
      actor: "reader",
      title: "天黑了，大家看不清字",
      words:
        (!books ? arrival : "") +
        "我写完《" +
        note.title +
        "》就约了大家来树下读书。书到了，天也黑了。帮我们挑一种灯吧。",
      actions: [
        { id: "lantern", label: "挂上暖黄灯笼", decor: "lantern" },
        { id: "firefly", label: "摆上萤火灯", decor: "firefly" },
      ],
    });
  }
  const fallback = ordered[0];
  if (!moments.length && fallback) {
    const tell = episode({ token: fallback.id, chapter: "第一趟送件", sources: [fallback] });
    const thing = fallback.kind === "project" ? "使用说明" : "手稿";
    tell({
      id: "delivery",
      island: "home",
      actor: "player",
      title: "码头上有个包裹",
      words:
        "你是湖上的摆渡人。包裹里装着「" +
        fallback.title +
        "」的" +
        thing +
        "。" +
        name(fallback.island) +
        "的读者正等着它。",
      actions: go("接下这趟送件"),
    });
    tell({
      id: "deliver",
      island: fallback.island,
      actor: "reader",
      title: "收件人在码头等你",
      words:
        "我叫小满，刚才请你送来「" + fallback.title + "」的" + thing + "。包裹交给我就好，大家都想看看。",
      actions: go("把包裹交给小满"),
    });
  }
  const last = moments.at(-1);
  if (last) {
    const center = last.island;
    const end = episode({
      token: last.sources.map((e) => e.id).join("/"),
      chapter: last.chapter,
      sources: last.sources,
    });
    end({
      id: "end",
      island: center,
      actor: "reader",
      title: note
        ? "树下传来了读书声"
        : books
          ? "第一本书借出去了"
          : mail
            ? "新书都卸下来了"
            : "包裹送到了",
      words: note
        ? (mail ? "刚才这本书还在雾里的邮船上，现在大家都能读了。" : "谢谢你给我们留下这片亮光。") +
          "你也来坐吧，我给大家念第一段。"
        : books
          ? "小满办好了借书卡，抱着刚装订的新书上了船。"
          : mail
            ? "阿岚把最后一箱书搬进屋，米娅向你挥了挥手。"
            : "小满拆开包裹，马上和朋友们一起读了起来。",
      actions: [],
    });
  }
  return { moments, harbor, library, garden, mailToken: mail?.token, seed: world.ledger.seed };
}
export type Story = ReturnType<typeof makeStory>;

export function frame(story: Story, journey?: Journey) {
  const index = Math.max(
    0,
    story.moments.findIndex((m) => m.key === journey?.at),
  );
  const reached = (id: string) => story.moments.slice(0, index + 1).some((m) => m.id === id);
  const moment = story.moments[index];
  // Accumulate a continuous camera position, including stops halfway between shores.
  // The backdrop can then resume at exactly the same point after reload.
  let distance = 0;
  for (let i = 1; i <= index; i++) {
    const from = story.moments[i - 1],
      to = story.moments[i];
    if (from.crossing || to.crossing) distance += 0.5;
    else if (from.island !== to.island) distance += 1;
  }
  const decor = story.garden && moment?.id === "end" && journey?.at === moment.key ? journey.decor : "";
  return {
    moment,
    index,
    distance,
    lit: reached("docked"),
    shelf: reached("bound"),
    decor,
    island: moment?.island || "home",
  };
}

// Every accepted action advances by exactly one beat. A bad answer leaves the save untouched.
export function respond(story: Story, journey: Journey | undefined, id: string) {
  const { moment, index } = frame(story, journey);
  const action = moment?.actions.find((c) => c.id === id);
  const next = story.moments[index + 1];
  if (!action || !next) return { retry: "请先完成眼前的事。" } as const;
  if (action.retry) return { retry: action.retry } as const;
  const updated: Journey = { at: next.key, decor: action.decor || "" };
  return { journey: updated, label: action.label } as const;
}
