import { beat, line, type Speaker, type Beat } from "./script.ts";
import type { Cost } from "./supplies.ts";
import type { Save } from "./save.ts";
import { add, point, type Land } from "./geography.ts";
import type { Sky } from "./climate.ts";
import type { Zone } from "../engine.ts";
// Seven island residents keep their existing schedules. Visitors use the
// shoreline, the gardens and the rebuilt piers, including on the wild islands.
export const hosts: Record<Zone, Speaker> = {
  home: "mia",
  seo: "lan",
  indie: "chuan",
  study: "he",
  life: "man",
  ai: "star",
  startup: "fin",
};
export const visitors: Record<string, Speaker> = {
  orchard: "son",
  spring: "moss",
  marsh: "reed",
  snow: "ice",
  tern: "gull",
  ink: "ink",
  life: "lin",
  study: "kit",
  haven: "old",
};
export function visitor(l: Land, c: Sky, s: Save) {
  const id = visitors[l.key] as Speaker | undefined;
  if (!id || (l.key === "haven" && !s.mail.pages.sight)) return;
  const amount = Math.min(1, Math.max(0, Math.min(c.hour - 8, 18 - c.hour)));
  const x = l.key === "haven" ? -19 : 18;
  return {
    id,
    pos: add(l, point(x + Math.sin(c.hour * 2) * 3, 28 + amount * (l.wild ? 22 : 60))),
    moving: amount > 0 && amount < 1,
  };
}
type Arc = {
  id: string;
  opens: string;
  person: Speaker;
  from: string;
  place: string;
  name: string;
  wish: string;
  task: string;
  decision: [string, string];
  ending: [string, string];
  gift: Cost;
  need?: Cost;
  puzzle?: string;
};
export const arcs: Arc[] = [
  {
    id: "news",
    opens: "moored",
    person: "lan",
    from: "seo",
    place: "ink:field",
    name: "迟到的那一期|Yesterday’s paper",
    wish: "三天前的报纸上有我孙女的第一首诗。我连题目都不知道。去墨水滩问问砚青，铅版还在吗？|My granddaughter’s first poem was in the lost paper. Does Yan on Ink Beach still have the type?",
    task: "字都在，报头却被潮水吃掉了。只能再印一次。|The type survived, without the masthead. There’s enough ink for one run.",
    decision: ["给阿岚印一张大字版|Print a large copy", "印成小张，送给全班|Make copies for the class"],
    ending: [
      "“这下我摘了眼镜也能念了。”阿岚用图钉把它钉在灯座旁。|“I can read it without glasses.” Lan pins it to the lamp.",
      "“他们在码头上齐声念给我听了。”阿岚把诗背了一遍。|“They read it together on the pier.” Lan recites it from memory.",
    ],
    gift: { coin: 5 },
  },
  {
    id: "bunk",
    opens: "moored",
    person: "mia",
    from: "home",
    place: "indie:bench",
    name: "船长的床|The captain’s bunk",
    wish: "我把书放到了床上，后来才发现自己只能睡地板。帮我做张能折起来的床吧。|I gave the books my bunk and slept on the floor. Can you make a folding cot?",
    task: "工坊有两个旧铰链，还差两根松枝做床腿。|The workshop has two hinges. Two pine branches will make legs.",
    decision: ["加高床腿，留出箱子的位置|Raise it above the crates", "挂成会晃的吊床|Sling a hammock"],
    ending: [
      "米娅把书箱推进床底，头一次在船上伸直了腿。|Mia slides the books underneath and stretches her legs.",
      "“晃得跟小时候一样。”米娅给你留了一个枕头。|“Like when I was little.” Mia leaves you a pillow.",
    ],
    need: { wood: 2 },
    gift: { tea: 2 },
  },
  {
    id: "braille",
    opens: "open",
    person: "he",
    from: "study",
    place: "reef:field",
    name: "用手指读的书|A book for fingertips",
    wish: "有个孩子看不清画。我想用贝壳贴出一张可以摸的湖区图。|One child can’t see the illustrations. Let’s make a map they can feel.",
    task: "浅滩有两种纹理。用两枚彩贝压出凸起的路线。|Use two shells to press a raised route into the paper.",
    decision: ["刻出回家的路|Mark the way home", "刻出鲸群的路线|Mark the whale trail"],
    ending: [
      "小手指每晚都能沿着小路摸到家。|Every night a small finger follows the road home.",
      "小禾笑着说，借这本书的人已经排到了下个月。|He says the whale map is booked out for a month.",
    ],
    need: { shell: 2 },
    gift: { coin: 9 },
  },
  {
    id: "stage",
    opens: "open",
    person: "kit",
    from: "study",
    place: "life:field",
    name: "阿栗的第一次登台|Kit’s first show",
    wish: "上台的时候我会忘词。你能帮我做个不用说话也能演的角色吗？|I forget my lines. Can I play a part that doesn’t have to speak?",
    task: "花房后面有些旧布。用红蓝两种线缝一件戏服。|There is scrap fabric behind the greenhouse. Stitch a costume.",
    decision: ["会发光的月亮|A shining moon", "会摇头的梨树|A swaying tree"],
    ending: [
      "阿栗把圆脸从月亮后面探出来，全场都在笑。|Kit peeks out from behind the moon to laughter.",
      "风停了，阿栗还在摇。掌声一直没停。|The wind stops but Kit keeps swaying. The applause keeps going.",
    ],
    puzzle: "weaving",
    gift: { bloom: 3 },
  },
  {
    id: "second",
    opens: "office",
    person: "chuan",
    from: "indie",
    place: "ruin:field",
    name: "不会响的钟|A silent bell",
    wish: "我小时候做的第一只钟掉进了湖里。沉钟遗迹的石头缝里也许还有它。|The first bell I made fell into the lake. Look in the cracks at Sunken Bells.",
    task: "铜钟只剩半边。敲击四块共鸣石，记住最后那个音。|Only half a bell. Play the four resonant stones and remember the last note.",
    decision: ["保留裂痕|Keep the crack", "补上另一半|Mend the other half"],
    ending: [
      "“这才是我的第一只钟。”他把它挂在门口。|“That’s my first bell.” It hangs over his door.",
      "阿川记下你补的那一半，署了两个人的名。|Chuan credits both makers.",
    ],
    puzzle: "bells",
    gift: { ore: 3 },
  },
  {
    id: "can",
    opens: "office",
    person: "man",
    from: "life",
    place: "spring:field",
    name: "一壶水的路程|A watering can",
    wish: "我想把苔泉的一点绿带回来种。苔苔知道哪儿能取。|I want a little green from Moss Spring. Moss knows where to find it.",
    task: "苔藓下面睡着一窝小虫。只带一小片回去，或是画下它们。|A nest of beetles sleeps under the moss. Take a cutting or sketch them.",
    decision: ["分下一小片|Take a cutting", "留下写生画|Draw them in place"],
    ending: [
      "小满让它爬满了旧水壶。|Man grows a green coat on her old can.",
      "花房多了一场辨认小虫的游戏。|The greenhouse has a new beetle spotting game.",
    ],
    gift: { glow: 2 },
  },
  {
    id: "jam",
    opens: "garden",
    person: "lin",
    from: "life",
    place: "orchard:field",
    name: "最小的梨|The smallest pear",
    wish: "我想把梨熬成果酱。替我问问柚子还记不记得小时候爱吃哪种。|Ask Pip what jam he loved as a child.",
    task: "柚子说两种都喜欢。加一颗野莓装进罐子。|Pip loves both. Add one berry to the jar.",
    decision: ["加一撮盐|A pinch of salt", "留一瓣果肉|A whole slice"],
    ending: [
      "她尝了尝，悄悄往自己碗里多舀一勺。|She slips an extra spoonful into her bowl.",
      "两只汤匙同时伸进了罐子。|Two spoons dip in at once.",
    ],
    need: { berry: 1 },
    gift: { pie: 2 },
  },
  {
    id: "seed",
    opens: "open",
    person: "son",
    from: "orchard",
    place: "home:field",
    name: "长大的时候|When I grow up",
    wish: "那本书里的树有多高？我想种一棵在你门口。|How tall does the tree in the book get? Plant one near your door.",
    task: "你把一枚梨核埋进花圃旁的土里，还需要一根松枝做支架。|Plant the seed beside the garden and add a pine stake.",
    decision: ["系上红布条|Tie a red ribbon", "插上身高尺|Add a measuring stick"],
    ending: [
      "柚子说，从水上已经能认出红色了。|Pip can see the ribbon from the lake.",
      "柚子在尺上写下今天的身高。|Pip marks today’s height on the stick.",
    ],
    need: { wood: 1 },
    gift: { berry: 6 },
  },

  {
    id: "glasses",
    opens: "office",
    person: "star",
    from: "ai",
    place: "mist:field",
    name: "倒过来的星空|Stars upside down",
    wish: "老望远镜里看见的湖是倒的。你帮我在雾中信标上找一片镜子好吗？|The lake looks upside down in my scope. Find a spare reflector at Mist Beacon.",
    task: "缺一片镜子也可以看星星，只要学会照着倒影认路。|You can still follow the stars if you know the reflection.",
    decision: ["带回镜片|Bring the lens", "画一张倒星图|Draw an inverted sky"],
    ending: [
      "小星把修好的镜子借给刚学会数数的小孩。|Star lends the repaired scope to a young child.",
      "小星把倒星图贴在天花板上，躺着看。|Star pins the inverted sky over the bed.",
    ],
    puzzle: "stars",
    gift: { shell: 4 },
  },
  {
    id: "discount",
    opens: "office",
    person: "fin",
    from: "startup",
    place: "marsh:field",
    name: "找不开的铜币|Small change",
    wish: "苇叔总留一枚铜币，说是给下一位买不起鱼的人。去看看这枚钱走到了哪里。|Reed leaves a coin for whoever can’t afford fish. See where it went.",
    task: "鱼摊下有只小铁盒，里面已经有十六枚了。|A tin under the stall already holds sixteen coins.",
    decision: ["换成免费的热汤|Pay for soup", "换成回程船票|Pay for return tickets"],
    ending: [
      "下雨那天，每个人都端到了一碗热汤。|Everyone had hot soup when it rained.",
      "阿帆的票根簿上多了一列没有名字的乘客。|Finn’s book gains a column of nameless passengers.",
    ],
    gift: { tea: 2 },
  },
  {
    id: "raft",
    opens: "office",
    person: "reed",
    from: "marsh",
    place: "study:field",
    name: "小鸭的雨伞|A duck umbrella",
    wish: "藏书林那只小鸭总爱躲在报纸下面。给它做个能浮起来的窝吧。|The duckling shelters under newsprint. Can you float a little nest at Book Grove?",
    task: "用松枝和一枚贝壳压住边角。|Hold down the edges with pine and a shell.",
    decision: ["系在书店旁|Tie it by the bookshop", "让它顺水漂|Let it float"],
    ending: [
      "苇叔拿了张过期的报纸铺进去。|Reed lines it with yesterday’s paper.",
      "一个新家随着小鸭的脚蹼打起转。|The new home turns with each kick.",
    ],
    need: { wood: 1, shell: 1 },
    gift: { coin: 6 },
  },
  {
    id: "echo",
    opens: "office",
    person: "ice",
    from: "snow",
    place: "ai:field",
    name: "北风的回声|North wind",
    wish: "观星台有人能听见我吗？教他们敲一段我认识的声音。|Can anyone hear me from the dome? Teach them a call I know.",
    task: "小雪总是把最后一个音轻轻往回收。|Snow always brings the last note back down.",
    decision: ["约好晨间报平安|Morning check-ins", "约好晚安铃|A goodnight bell"],
    ending: [
      "升起第一缕炊烟的时候，北岸有了回应。|The shore answers with the first puff of smoke.",
      "小雪终于不用点一整夜的灯了。|Snow can turn out the lamp at last.",
    ],
    puzzle: "bells",
    gift: { frost: 4 },
  },
  {
    id: "type",
    opens: "open",
    person: "ink",
    from: "ink",
    place: "indie:bench",
    name: "丢掉的铅字|The missing letter",
    wish: "我的字盘里少了个“家”。再也没法印回家的车票了。|I’ve lost the type block for HOME. I can’t print return tickets.",
    task: "把一块铜矿压成字模，再决定用什么字体。|Press a piece of ore into a type block and choose a face.",
    decision: ["照着老余的字刻|Copy Yu’s hand", "请孩子们来写|Use a child’s hand"],
    ending: [
      "每张票背后都有了老余的笔迹。|Yu’s hand is on every ticket.",
      "歪歪扭扭的字，谁都读得懂。|Everyone can read the crooked letters.",
    ],
    need: { ore: 1 },
    gift: { coin: 8 },
  },
  {
    id: "ring",
    opens: "office",
    person: "gull",
    from: "tern",
    place: "reef:field",
    name: "蓝脚环|Blue band",
    wish: "去年飞走的第一只小燕鸥好像回来了。浅滩能看清它脚上的颜色。|The first tern to leave last year may be back. Check its leg band at Shell Shoals.",
    task: "你等到它抬起左脚。蓝色，三道白线，正是去年那只。|Blue with three white stripes. It’s the same bird.",
    decision: ["记下归期|Record the date", "画下鸟群|Sketch the flock"],
    ending: [
      "白羽把新日期填在旧日期的下面。|Gull enters the date below last year’s.",
      "白羽从画上又认出了两只。|Gull recognises two more birds.",
    ],
    gift: { glow: 2 },
  },
  {
    id: "water",
    opens: "open",
    person: "moss",
    from: "spring",
    place: "life:field",
    name: "瓶中的泉眼|A spring in a bottle",
    wish: "我养了一瓶水草。它开花那天，帮我给小满看吧。|I grew pondweed in a jar. Show Man the flower.",
    task: "小满说这株草的根喜欢阴凉，花却要晒太阳。|Man says the roots need shade but the flower needs sun.",
    decision: ["给瓶子做布套|A little fabric coat", "埋进花盆|Sink it in a pot"],
    ending: [
      "苔苔把小布套洗得干干净净。|Moss washes the tiny coat until it shines.",
      "一串新根已经探出了盆底。|New roots peek out beneath the pot.",
    ],
    gift: { herb: 4 },
  },
  {
    id: "supper",
    opens: "sunday",
    person: "old",
    from: "haven",
    place: "home:stove",
    name: "两个人的晚饭|Supper for two",
    wish: "我们都不用值班。晚上我能不能来吃个饭？我带了自己种的番茄。|We both have the night off. Can I come for supper? I’ll bring tomatoes.",
    task: "桌上摆着两双筷子。炉上还有一壶热水。|Two pairs of chopsticks. A kettle on the stove.",
    decision: ["煮一锅番茄汤|Tomato soup", "切开，撒上白糖|Slices with sugar"],
    ending: [
      "“好久没和别人一起洗过碗了。”|“It’s been a while since I washed up with someone.”",
      "他悄悄把最后一片留给了你。|He saves the last slice for you.",
    ],
    gift: { pie: 2, tea: 2 },
  },
];
export const friendships = arcs.flatMap((a): Beat[] => {
  const k = "friend." + a.id;
  const bond = "person." + a.person;
  const loc = a.from + ":" + (visitors[a.from] === a.person ? "guest" : "host");
  return [
    beat(7, k, a.opens, loc, a.person, a.name, a.wish, "这件事交给我|I’ll help", { thread: k, bond }),
    beat(7, k + ".work", k, a.place, a.person, a.name, a.task, a.decision, {
      thread: k,
      pay: a.need,
      puzzle: a.puzzle,
    }),
    beat(
      7,
      k + ".done",
      k + ".work",
      loc,
      a.person,
      a.name,
      "把这段经历告诉我吧。|Tell me how it went.",
      "约好下次再见|Until next time",
      { thread: k, bond, gift: a.gift },
    ),
  ];
});
export function friendLine(s: Save, id: string) {
  const a = arcs.find((a) => id === "friend." + a.id + ".done");
  return a && line(a.ending[(s.mail.pages["friend." + a.id + ".work"] || 1) - 1] || a.ending[0]);
}
