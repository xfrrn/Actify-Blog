import type { Lake } from "./simulation.ts";
import { line } from "./script.ts";
import { count, type Save } from "./save.ts";
import { point, add, distance, type Wild, type Land } from "./geography.ts";
import type { Zone } from "../engine.ts";

// The itinerary is up to the player. Never store a caption or a blog title.
export const sketches: Record<Wild | Zone, string> = {
  home: "以前只在半夜见过这扇窗。今天才知道，天还没黑就有人给我留了灯。|I only knew that window at midnight. Someone turned on the lamp for me before dark.",
  study:
    "书架最下面还放着一本我小时候借的书。你看，书脊刚好和一个孩子的眼睛一样高。|That bottom shelf still has my first library book. Just at a child’s eye level.",
  seo: "头一晚我怕认错灯。阿岚拿被子把灯遮了两回，又拉开。我就知道是他了。|My first night I couldn’t tell the lights apart. Lan covered his twice with a blanket. Then I knew.",
  indie:
    "阿川把旧船钉全留下了。我一直以为他要熔掉，原来他拿来给孩子们做风铃。|Chuan saved the nails. I thought he’d melt them down. He made wind chimes for the children.",
  startup:
    "阿帆收摊总要留两只热包子。以前是我拿走，今天我们一人一只。|Finn always saved two hot buns for me. Today there’s one each.",
  ai: "星图上那个小黑点？是我打瞌睡时滴上去的墨。小星非要给它起个名字。|That dot on the chart is ink I spilled nodding off. Star insisted we name it.",
  life: "花房那位只寄过一次空信封。拆开全是桂花香。|Once the greenhouse sent me an empty envelope. It smelled of sweet olive.",
  marsh:
    "小鸭跟着船学游泳。那年我整整一周不敢把桨划快。|The ducks learnt to swim in my wake. I rowed very slowly that week.",
  mist: "第一次在雾里听见钟声，我把船停住。原来是一只羊，脖子上挂着铃。|I once stopped for a bell in the fog. Turned out to be a goat.",
  ruin: "钟沉下去以后，岸上的人开始敲锅盖报时。我们家那口锅，现在还没找着盖。|They used pot lids to tell time when the bell sank. Mine is still missing.",
  reef: "水浅的时候，我得脱掉靴子下水推船。鱼都游到靴子里去了。|At low water I’d take off my boots to push. Fish would swim into them.",
  snow: "过冰桥的第一封信，我揣在怀里。送到的时候，信纸还是暖的。|My first letter across the ice travelled inside my coat. It arrived warm.",
  moon: "当年我拿瓶子装了只萤火虫。走到岸边想想，又把它放了回去。它竟跟了我一路。|I let a firefly out of a jar here. It followed me all the way home.",
  orchard:
    "我用掉下来的梨子抵过一次船票。后来那张票上长出了一棵小苗。|I once paid my fare with a pear. A sprout grew through the ticket.",
  spring:
    "这儿的水泡茶很好。我总得走到半路才想起来，茶杯落在了家里。|Wonderful water for tea. I always remembered halfway here that I’d left the cups at home.",
  haven:
    "这块地的第一株番茄，是我吃早饭时掉的一粒籽。你要是喜欢，明年一起种。|The first tomato grew from a seed I dropped at breakfast. Plant a row with me next year.",
  ink: "有人在沙地上写了一封信。潮水涨起来之前，我蹲在这儿把它背完了。|Someone wrote a letter in the sand. I learnt it by heart before the tide came in.",
  tern: "我总算能停下来数一数了。去年只数到七，就得开船。今天有十一只。|Last year I had to leave after counting seven. Today I could stay. Eleven terns.",
};
export const keeps = (s: Save) => Object.keys(sketches).filter((k) => s.flags["sketch." + k]);
export function inviteYu(g: Lake) {
  const { s } = g;
  if (
    !s.mail.pages.sunday ||
    s.room ||
    s.sailing ||
    s.port !== "home" ||
    s.flags.weekend ||
    distance(s.at, add(g.land, point(40, 86))) > 21
  )
    return false;
  s.flags.weekend = 1;
  delete s.flags.sitting;
  g.say(g.t("老余带上了鱼竿。去栈桥开船吧。", "Yu has the rods. Cast off from the pier."));
  return true;
}
export function onShore(g: Lake, l: Land) {
  const { s, t } = g;
  if (!s.flags.weekend || !s.mail.pages.sunday) return;
  const home = l.key === "home";
  if (home && s.flags.weekend === 1) return;
  s.flags.weekend = home ? 0 : 2;
  const id = "sketch." + l.key;
  if (Object.hasOwn(sketches, l.key) && !s.flags[id]) {
    s.flags[id] = g.c.day;
    count(s.bonds, "person.old");
    g.say(t("老余画了张明信片 · ", "A sketch from Yu · ") + g.name(l) + t("（旅志）", " (Journal)"));
    g.cue("post");
  } else if (home) g.say(t("老余把鱼竿放回长椅旁。", "Yu leaves the rods by the bench."));
}
export const quote = (k: string) => line(sketches[k as keyof typeof sketches]);
