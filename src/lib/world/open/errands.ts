import { hash, type Zone } from "../engine.ts";
import { climate, dayLength, people, type T, type Sky } from "./climate.ts";
import { type Save, type Contract, log, count } from "./save.ts";
import { exchange, type Cost } from "./supplies.ts";

type Request = {
  giver: Zone;
  to: Zone;
  cost: Cost;
  reward: Cost;
  when: (s: Save, c: Sky) => boolean;
  title: [string, string];
  task: [string, string];
  won: [string, string];
  late: [string, string];
  other?: [string, string];
  flag: string;
};
export const requests: Record<string, Request> = {
  lamp: {
    giver: "home",
    to: "seo",
    cost: { wood: 2 },
    reward: { coin: 8, glow: 1 },
    when: () => true,
    flag: "beacon",
    title: ["雾里的灯塔", "A light in the fog"],
    task: [
      "风吹坏了灯架。捡两根松枝，交到远灯港的告示牌。",
      "The lamp stand broke. Take two pine branches to the Beacon Bay board.",
    ],
    won: ["阿岚修好了主灯。光束会扫过整个港湾。", "Lan repaired the main beam. It sweeps the bay."],
    late: ["阿岚换上了小油灯，灯光只够照到码头。", "Lan set a small lamp on the pier."],
    other: ["把木头分给渔船，沿岸挂起船灯", "Share the wood with the fishing boats for floating lights"],
  },
  pie: {
    giver: "home",
    to: "life",
    cost: { berry: 3 },
    reward: { tea: 2, coin: 4 },
    when: (_, c) => !c.winter,
    flag: "fair",
    title: ["野莓茶会", "Tea by the lake"],
    task: [
      "小满想请大家喝茶。给花信屿送三颗野莓。",
      "Bring three berries to Bloom Isle for Man’s tea party.",
    ],
    won: ["茶摊开张了。船商给你熟客价。", "The tea stall opened. Traders give you a discount."],
    late: ["莓果不够，茶会改成了小小的读书会。", "They held a small reading circle instead."],
  },
  nest: {
    giver: "study",
    to: "study",
    cost: { herb: 2, wood: 1 },
    reward: { shell: 3, coin: 7 },
    when: (s) => !!s.flags.duck,
    flag: "shelter",
    title: ["鸭子的避雨棚", "A roof for the ducks"],
    task: [
      "你救的小鸭跟着小禾回了藏书林。带薄荷和松枝去铺窝。",
      "The duck you saved followed He to Book Grove. Bring mint and pine for a nest.",
    ],
    won: ["新窝安好了。小鸭们住在书屋前。", "A new nest by the bookshop has ducklings."],
    late: ["小禾用旧书箱垫了一个临时窝。", "He used an old book crate for a nest."],
  },
  rain: {
    giver: "life",
    to: "startup",
    cost: { mushroom: 2 },
    reward: { pie: 1, coin: 10 },
    when: (_, c) => c.sky === "rain",
    flag: "soup",
    title: ["雨天的汤锅", "Soup after rain"],
    task: [
      "雨中薄荷地长出了蘑菇。给风帆集市带两朵。",
      "Raincaps sprout on mint patches. Take two to Sail Market.",
    ],
    won: ["阿帆煮了一锅汤。每天都能去领一份。", "Finn made soup. Stop by daily for a serving."],
    late: ["阿帆煮了清汤，把热水分给过路人。", "Finn shared hot broth with passing travelers."],
  },
  ice: {
    giver: "ai",
    to: "ai",
    cost: { frost: 3 },
    reward: { coin: 16 },
    when: (_, c) => c.winter,
    flag: "scope",
    title: ["冰晶镜片", "Ice lenses"],
    task: [
      "观星台的镜片裂了。用冬天的冰晶帮小星磨一块新的。",
      "Star needs winter crystals for a new telescope lens.",
    ],
    won: ["小星送了你一面星图镜，能看得更远。", "Star shared a telescope. You can chart farther."],
    late: ["小星借了望远镜，等下一场雪。", "Star borrowed a telescope until the next snow."],
  },
  cargo: {
    giver: "indie",
    to: "startup",
    cost: { ore: 2 },
    reward: { coin: 10, wood: 2 },
    when: (s) => s.books.length > 0,
    flag: "crane",
    title: ["工坊的新订单", "A new order"],
    task: [
      "你看过的手稿带来了订单。把两块铜矿送到风帆集市。",
      "A field find inspired an order. Take two ore to Sail Market.",
    ],
    won: ["集市搭起了吊架。商船带来更多货品。", "The market gained a cargo hoist and extra supplies."],
    late: ["阿川让邮船捎了货，集市要再等几天。", "Chuan sent the order by post. It will take a few days."],
  },
};
export function settle(s: Save, t: Contract, result: Contract["state"]) {
  const spec = requests[t.id];
  if (!spec || !(t.state === "offer" || t.state === "accepted")) return false;
  const won = result === "helped" || result === "shared";
  if (won && (t.state !== "accepted" || !exchange(s, spec.cost, spec.reward))) return false;
  t.state = result;
  if (won) {
    count(s.bonds, spec.giver, 2);
    count(s.bonds, spec.to);
    count(s.stats, "helped");
    s.flags[result === "shared" ? "fleet" : spec.flag] = 1;
  } else {
    if (result === "declined") count(s.bonds, spec.giver, -1);
    s.flags["sub." + t.id] = 1;
  }
  s.history.unshift({ ...t });
  s.history.length = Math.min(50, s.history.length);
  log(s, climate(s).day, t.id + "." + result);
  return true;
}
// Only witnessed requests have a deadline. Simulate elapsed time arithmetically
// even when a returning reader has been away for months.
export function updateEvents(s: Save, c: Sky) {
  for (const [id, spec] of Object.entries(requests)) {
    const current = s.events[id];
    if (current && s.age >= current.end) {
      settle(s, current, "missed");
      delete s.events[id];
      s.flags["cool." + id] = c.day + 1;
    }
    if (s.events[id] || s.flags[spec.flag] || (id === "lamp" && s.flags.fleet) || !spec.when(s, c))
      continue;
    if (c.day < (s.flags["cool." + id] || 0)) continue;
    if (!s.seen.includes(spec.giver)) continue;
    const end = Math.floor(s.age + dayLength * (1 + (hash(id + "/" + c.day + "/" + s.seed) % 3) * 0.5));
    s.events[id] = { id, state: "offer", start: Math.floor(s.age), end };
  }
}
export function localJobs(s: Save, key: string) {
  return Object.values(s.events).filter((e) => {
    const def = requests[e.id];
    return (
      def && ((e.state === "offer" && def.giver === key) || (e.state === "accepted" && def.to === key))
    );
  });
}
export function outcome(e: Contract, t: T) {
  const r = requests[e.id];
  if (!r) return "";
  if (e.state === "helped") return t(...r.won);
  if (e.state === "shared")
    return t("渔船分到了木头。灯火漂满了海湾。", "Boats now carry lamps all over the bay.");
  return (e.state === "declined" ? t("婉拒 · ", "Declined · ") : t("错过 · ", "Missed · ")) + t(...r.late);
}
export function greeting(s: Save, z: Zone, t: T) {
  if (z === "startup" && s.flags.rescue)
    return t(
      "你帮过的船主送来新茶。天一亮，就来集市喝一杯吧。",
      "The sailor you helped brought tea. Drop by every morning.",
    );
  const memory = s.history.find((e) => requests[e.id]?.giver === z || requests[e.id]?.to === z);
  if (memory) return outcome(memory, t);
  const line: Record<Zone, [string, string]> = {
    home: [
      "顺着石路向南就能上船。西边芦苇湾有只小鸭被渔线绊住了。",
      "Walk south to the boat. A duck is tangled in line at Reedwater, west of here.",
    ],
    indie: [
      "门口的作品台能教你新本事。雾里的碑文也能用三个彩贝拓印。",
      "Visit project benches for new skills. Three shells can also copy the mist inscription.",
    ],
    study: ["傍晚去采花，能找到做萤灯的月光花。", "Pick flowers at night for moonflowers to make a lamp."],
    life: [
      "看到流萤了吗？它们从南边回来。先去芦苇湾解开渔线。",
      "Fireflies fly up from the south. Untangle the line at Reedwater first.",
    ],
    startup: [
      "沿着海图上的商路走，顺流会快些。到船旁可以交易。",
      "Trade currents help you sail faster. Meet the mail boat to trade.",
    ],
    seo: [
      "雾中信标和沉钟遗迹各有一块刻着星星的石碑。都去看看吧。",
      "Look for star stones at Mist Beacon and Sunken Bells.",
    ],
    ai: [
      "入冬后从观星台背后往北走。冰上有白鹿的蹄印。",
      "Walk north behind the observatory in winter. Watch for deer tracks.",
    ],
  };
  return (s.bonds[z] >= 3 ? t("老朋友，又见面了！", "Good to see you again! ") : "") + t(...line[z]);
}
export function greet(s: Save, z: Zone, c: Sky) {
  if (s.flags["chat." + z] === c.day) return;
  s.flags["chat." + z] = c.day;
  count(s.bonds, z);
  if (s.bonds[z] >= 3 || (z === "startup" && s.flags.rescue)) count(s.bag, "tea");
  if (z === "startup" && s.flags.soup) count(s.bag, "pie");
}
export function who(z: Zone, t: T) {
  return t(...people[z]);
}
