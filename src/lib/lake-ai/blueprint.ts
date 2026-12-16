import { z } from "zod";
import { episode, islands, materials, tools } from "./contract.ts";

// The model supplies a real detail and the characters' story. The game supplies
// the bilingual action and its proof from one symbol, so a riddle is always solvable.
export const marks = {
  bell: ["铜钟", "bronze bell"],
  anchor: ["船锚", "anchor"],
  moon: ["月亮", "moon"],
  sun: ["太阳", "sun"],
  bird: ["飞鸟", "bird"],
  fish: ["游鱼", "fish"],
  leaf: ["树叶", "leaf"],
  flower: ["花朵", "flower"],
  sail: ["帆船", "sailboat"],
  tower: ["灯塔", "lighthouse"],
  key: ["钥匙", "key"],
  book: ["书本", "book"],
  shell: ["贝壳", "seashell"],
  star: ["星星", "star"],
};
const symbols = z.enum(Object.keys(marks) as (keyof typeof marks)[]);
const { title, npc, request, item, ending, thread } = episode.shape.zh.shape;
const storyLines = z.strictObject({ title, npc, request, item, ending, thread });
export const blueprint = z.strictObject({
  detail: z.string().trim().min(2).max(36),
  previous: episode.shape.previous,
  tool: z.enum(tools),
  mark: symbols,
  destination: z.enum(islands),
  material: z.enum(materials),
  zh: storyLines,
  en: storyLines,
});
export const markList = symbols.options.join(", ");
type Draft = z.infer<typeof blueprint>;
const clean = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");

// A model may shorten a quoted sentence in dialogue. Require a literal source
// phrase in the story, but do not require the entire quote to be repeated.
function sharedPhrase(source: string, story: string) {
  const parts = story.match(/[\p{Script=Han}]{4,}|[a-z0-9]{5,}(?: [a-z0-9]{3,})*/gu) ?? [];
  return parts.some((part) => {
    if (/^[a-z0-9]/.test(part)) return part.split(" ").some((w) => w.length >= 6 && source.includes(w));
    for (let i = 0; i <= part.length - 4; i++) {
      if (source.includes(part.slice(i, i + 4))) return true;
    }
    return false;
  });
}
export function finishStory(data: unknown, article: string) {
  const { detail, mark, zh, en, ...game } = blueprint.parse(data);
  const word = clean(detail),
    source = clean(article);
  const story = clean([zh, en].map((w) => [w.title, w.request, w.ending].join("\n")).join("\n"));
  const exact = /[\p{L}\p{N}]{2}/u.test(word) && source.includes(word) && story.includes(word);
  if (!exact && !sharedPhrase(source, story)) throw new Error("Missing source detail");
  const pair = symbols.options.indexOf(mark) ^ 1;
  const [a, b] = marks[mark],
    [x, y] = marks[symbols.options[pair]];
  const clue = mechanic(game.tool, a, x, b, y, zh.item, en.item);
  return episode.parse({ ...game, zh: { ...zh, ...clue.zh }, en: { ...en, ...clue.en } });
}

function mechanic(
  tool: Draft["tool"],
  a: string,
  x: string,
  b: string,
  y: string,
  item: string,
  enItem: string,
) {
  if (tool === "lens")
    return {
      zh: {
        discovery: `透过「${item}」，你看见一个${a}印记。沉钟遗迹有块双面石碑，只有相同印记下的字能显现。`,
        question: "石碑两面都有刻痕。你要把镜片对准哪一面？",
        answer: `刻着${a}的那面`,
        other: `刻着${x}的那面`,
      },
      en: {
        discovery: `The ${enItem} reveals a ${b} mark. At Sunken Bells, only the matching side of the stone will show the message.`,
        question: "Which side of the stone should you read?",
        answer: "The " + b,
        other: "The " + y,
      },
    };
  if (tool === "compass")
    return {
      zh: {
        discovery: `「${item}」的指针停在${a}图案上。月牙浅滩有两只沉箱，找出盖子和指针图案相同的那只。`,
        question: "绳子只能套住一只沉箱。你要打捞哪只？",
        answer: `盖子上有${a}的箱子`,
        other: `盖子上有${x}的箱子`,
      },
      en: {
        discovery: `The ${enItem} points to the ${b} symbol. Look for the same mark on a chest at Shell Shoals.`,
        question: "Which chest should you bring up?",
        answer: "The one with the " + b,
        other: "The one with the " + y,
      },
    };
  return {
    zh: {
      discovery: `提起「${item}」，光落在掌心，映出${a}的剪影。雾中信标的两扇灯窗里，只有相同形状的那扇能透光。`,
      question: "你要把灯放在哪扇灯窗后面？",
      answer: `${a}形灯窗`,
      other: `${x}形灯窗`,
    },
    en: {
      discovery: `The ${enItem} casts a ${b} shadow on your hand. Only the matching window lets light through at Mist Beacon.`,
      question: "Which window should you light?",
      answer: "The " + b + " window",
      other: "The " + y + " window",
    },
  };
}
