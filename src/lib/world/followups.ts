import type { Entry } from "./engine.ts";
import type { Moment } from "./story.ts";

export const themes = [
  "shop",
  "chapter",
  "press",
  "stars",
  "market",
  "garden",
  "mail",
  "shelf",
  "photo",
] as const;
export type Theme = (typeof themes)[number];
export type Visit = {
  id: string;
  status: string;
  theme: Theme;
  island: string;
  pick: "warm" | "cool";
};
export type Job = Omit<Visit, "pick">;
export function themeFor(e: Entry): Theme {
  if (e.kind === "project") return "press";
  if (e.series && e.chapter > 0) return "chapter";
  if (e.ability === "留影") return "photo";
  if (e.ability === "天文") return "stars";
  if (e.kind === "note") return "garden";
  return (
    {
      seo: "mail",
      study: "shelf",
      life: "garden",
      indie: "press",
      startup: "market",
      ai: "stars",
      home: "mail",
    } as const
  )[e.zone];
}

// A commission is grounded in a published item. Choices change a visible prop
// and the acknowledgement. Only IDs, milestone and choice are saved.
type Script = [Moment["actor"], string, string, string, string, string, string, string, string];
export function commission(job: Job, e: Entry, english: boolean, again: boolean) {
  const name = english ? "“" + e.title + "”" : "《" + e.title + "》";
  const series = english
    ? e.series + ", chapter " + e.chapter
    : "《" + e.series + "》第 " + e.chapter + " 章";
  const workshop =
    e.status === "Archived"
      ? english
        ? "The old machine has stopped. Let's save " + name + " on a display stand."
        : "旧机器要退役了。我想把「" + e.title + "」留在展台上，给后来的人看看。"
      : e.status === "Building"
        ? english
          ? name + " is still on the bench. We need a lamp to finish it tonight."
          : "「" + e.title + "」还在试做。我想趁今晚把零件装完，工作台上缺一盏灯。"
        : e.kind === "project"
          ? english
            ? name + " is ready. Let's switch on the sign so the first visitor can find us."
            : "「" + e.title + "」终于能用了！点亮招牌，第一位客人就能找到工坊。"
          : english
            ? "I saved the plans for " + name + ". Let's turn the work light on."
            : "我把" + name + "的图纸铺好了。帮我照亮工作台，晚上也能开工。";
  const lines: Record<Theme, Script> = english
    ? {
        shop: [
          "captain",
          "A shop by the pier",
          "Remember the fog? Your light brought us home. We turned a spare cabin into a bookshop. Will you bring " +
            name +
            " for the window?",
          "Our first day",
          "The first reader is waiting in the sun. Can you put up the awning?",
          "Unroll the red awning",
          "Unroll the blue awning",
          "The red awning is up. Our first reader has already opened the book.",
          "The blue awning is up. Our first reader has already opened the book.",
        ],
        chapter: [
          "librarian",
          "A new chapter",
          series + " just arrived. Can you bring " + name + " to the reading desk?",
          "Mark the new chapter",
          "Two readers are sharing one copy. Give them a ribbon so they can find their place.",
          "Add a gold ribbon",
          "Add a teal ribbon",
          "A gold ribbon marks " + series + ". The next reader knows where to begin.",
          "A teal ribbon marks " + series + ". The next reader knows where to begin.",
        ],
        press: [
          "maker",
          "A light for the workshop",
          workshop,
          "Which lamp shall we fit?",
          "One points at the workbench, the other lights the sign above it.",
          "Light the brass lamp",
          "Light the glass lamp",
          "The bench shines under a warm lamp.",
          "A blue glow reaches the pier.",
        ],
        stars: [
          "keeper",
          "The night sky",
          "A chart came with " + name + ". Can you bring it to the pier after dark?",
          "Join the stars",
          "Trace a pattern above the water. It will guide boats at night.",
          "Trace a kite",
          "Trace a swan",
          "A golden kite now flies above the lake.",
          "A swan of blue stars stretches its wings.",
        ],
        market: [
          "reader",
          "Market day",
          "The traders want to show " + name + " at the night market. Will you help set up?",
          "The stall needs a roof",
          "The wind is picking up. Which canvas should we tie down?",
          "Tie the striped canvas",
          "Tie the blue canvas",
          "The striped roof holds. The first customers have arrived.",
          "The blue roof holds. The first customers have arrived.",
        ],
        garden: [
          "reader",
          "A note with seeds",
          "I found a packet of seeds tucked inside " + name + ". Come help me plant them?",
          "A patch of soft soil",
          "There is room for one row beside the path. Which packet should we open?",
          "Sow poppies",
          "Sow bluebells",
          "Poppies line the path to the water.",
          "Bluebells sway beside the path.",
        ],
        mail: [
          "keeper",
          "A letter from far away",
          "Someone across the water is asking about " + name + ". Help me send a copy?",
          "Stamp the envelope",
          "The post boat is here. Pick a stamp for the parcel.",
          "Use the sun stamp",
          "Use the moon stamp",
          "A sun seal glows beside the new postbox. The parcel is on its way.",
          "A moon seal glows beside the new postbox. The parcel is on its way.",
        ],
        shelf: [
          "librarian",
          "A new title",
          name + " needs a home. Can you take it to the lending shelf?",
          "Make a shelf label",
          "Readers are looking for the new arrival. Which marker will catch their eye?",
          "Tie on a yellow tag",
          "Tie on a blue tag",
          "The yellow tag helped a reader find the book.",
          "The blue tag helped a reader find the book.",
        ],
        photo: [
          "reader",
          "An empty frame",
          "I saved a picture with " + name + ". Help me hang it where the boats pass?",
          "Which frame fits?",
          "The print is dry. Choose a frame for the shore.",
          "Use cedar",
          "Use sea glass",
          "The warm frame catches the last sun.",
          "The glass reflects the blue lake.",
        ],
      }
    : {
        shop: [
          "captain",
          "米娅的水上书店",
          "还记得雾里那趟船吗？多亏你点了灯，我们才有今天。码头旁的小屋改成了书店，想请你把" +
            name +
            "送来当第一本书。",
          "帮书店搭个雨棚",
          "门口的客人正捧着新书。湖上随时会落雨，挑块帆布，给他们遮一遮吧。",
          "拉开红条纹雨棚",
          "撑起蓝条纹雨棚",
          "红棚撑好了。第一位客人已经坐在檐下，读起了你带来的书。",
          "蓝棚撑好了。第一位客人已经坐在檐下，读起了你带来的书。",
        ],
        chapter: [
          "librarian",
          "新的一章到了",
          series + "送来了，篇名叫《" + e.title + "》。能捎到借书台吗？",
          "给新章节夹条书签",
          "有两位读者共用这本书。帮他们夹条丝带，换人读的时候，一翻就能找到这一章。",
          "夹上金色丝带",
          "夹上青色丝带",
          "我把金色丝带留在了" + series + "。下一位读者翻开就能接着看。",
          "青色丝带露在书脊外，下一位读者一下就翻到了" + series + "。",
        ],
        press: [
          "maker",
          e.status === "Archived"
            ? "旧工具的最后一班岗"
            : e.status === "Live"
              ? "工坊开门了"
              : "工坊的夜班",
          workshop,
          "把哪盏灯装上去？",
          "黄铜灯能照亮台面，玻璃灯能让码头那头也看见招牌。",
          "装上黄铜灯",
          "装上玻璃灯",
          "台面亮起来了。阿川把你带来的东西摆到了正中央。",
          "蓝光一直照到岸边，有人循着光走进了工坊。",
        ],
        stars: [
          "keeper",
          "一张没有连线的星图",
          "读完" + name + "，我在背面画下了今晚的星星。等天黑了，带它来岸边一起认星吧。",
          "把这些星星连起来",
          "船上的人总记不住星星的名字。连成一幅画，他们就认得出来了。",
          "连成一只风筝",
          "连成一只天鹅",
          "金色的风筝挂在湖面上。回航的船有了新路标。",
          "蓝色天鹅张开翅膀，远处传来船员的欢呼。",
        ],
        market: [
          "reader",
          "晚市要开张了",
          "摊主想在夜市摆出" + name + "，托我借一双手。你能来帮忙吗？",
          "摊位还差一顶篷",
          "风越来越大了。挑块结实的帆布，我们一人拉住一角。",
          "系紧红条纹帆布",
          "系紧蓝条纹帆布",
          "红棚稳稳立住，第一批客人已经围上来了。",
          "蓝棚稳稳立住，第一批客人已经围上来了。",
        ],
        garden: [
          "reader",
          "夹在纸页里的种子",
          "翻开" + name + "，里面掉出两小包花籽。带它们来岸边，我们种一排花吧。",
          "小路边有块松软的土",
          "这块地刚好够种一排。你想让路过的人看到什么颜色？",
          "种下橙色虞美人",
          "种下蓝色风铃草",
          "岸边开了一排橙红色的花。小满留了几颗花籽，明年还能再种。",
          "蓝色风铃草随风轻轻摇晃。小满留了几颗花籽，明年还能再种。",
        ],
        mail: [
          "keeper",
          "远方读者的来信",
          "有人隔着大海打听" + name + "。能把抄好的那份带来，赶上今晚的邮船吗？",
          "信封上还缺一枚邮票",
          "收件地址写好了，船也到了。给这位远方的朋友挑一枚湖畔邮票吧。",
          "贴上朝阳邮票",
          "贴上弯月邮票",
          "信封盖上了朝阳邮戳。以后，岸边的新信箱还会收到回信。",
          "信封盖上了弯月邮戳。以后，岸边的新信箱还会收到回信。",
        ],
        shelf: [
          "librarian",
          "借书台来了一本新书",
          "能把" + name + "送到借书台吗？好几个读者已经在等了。",
          "给新书做个标记",
          "柜子里的书越来越多，给新到的这本系个标签，大家一眼就能找着。",
          "系上黄色标签",
          "系上蓝色标签",
          "一个孩子看见了黄色标签，踮起脚借走了这本书。",
          "一个孩子看见了蓝色标签，踮起脚借走了这本书。",
        ],
        photo: [
          "reader",
          "一张照片",
          "我在" + name + "里留了一张照片。想把它挂在岸边，让过往的船也能看见。",
          "给照片挑个相框",
          "照片已经晾干了。木头和海玻璃，哪样更配这片湖？",
          "用杉木框",
          "用海玻璃框",
          "木头镶住一小片晚霞，过路的人停下脚步看了好久。",
          "海玻璃映着蓝色的湖面，过路的人停下脚步看了好久。",
        ],
      };
  const [actor, chapter, intro, title, words, warm, cool, one, two] = lines[job.theme];
  const greet = again && job.theme !== "shop" ? (english ? "Back again! " : "又见面了，摆渡人！") : "";
  const outcome = english
    ? {
        shop: "The bookshop is open",
        chapter: "A place to pick up the story",
        press: "A light on the water",
        stars: "A new constellation",
        market: "The first customers arrive",
        garden: "The shore is in bloom",
        mail: "The letter is on its way",
        shelf: "The first loan",
        photo: "A view from the pier",
      }
    : {
        shop: "水上书店开张了",
        chapter: "下一位读者翻开了书",
        press: "工坊的灯亮了",
        stars: "湖面多了一片星光",
        market: "夜市迎来了第一批客人",
        garden: "小路旁开满了花",
        mail: "信跟着邮船出发了",
        shelf: "新书被借走了",
        photo: "栈桥上多了一扇窗",
      };
  return {
    actor,
    chapter,
    intro: greet + intro,
    title,
    words,
    warm,
    cool,
    one,
    two,
    outcome: outcome[job.theme],
  };
}
