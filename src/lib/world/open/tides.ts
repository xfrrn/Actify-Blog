import { hash, rng, type Entry } from "../engine.ts";
import { type Basin, type Point, point, afloat, near, shore, distance } from "./geography.ts";
import { count, type Save } from "./save.ts";
import { type Sky, type T } from "./climate.ts";
import { exchange, type Cost } from "./supplies.ts";

// A cell produces the same encounter for the same reader until the next tide.
// It never rerolls when the camera crosses a chunk boundary or a tab reloads.
export const discoveries = {
  crate: ["捞起木箱", "Salvage crate"],
  whale: ["靠近星鲸", "Watch star whale"],
  lost: ["查看搁浅的小船", "Check stranded boat"],
  bottle: ["漂流瓶", "Bottle mail"],
  fish: ["银鱼群", "Shoal"],
  comet: ["星星的倒影", "Fallen star"],
} satisfies Record<string, [string, string]>;
export type Find = Point & {
  id: string;
  type: keyof typeof discoveries;
  seed: number;
  item?: Entry;
  until: number;
};
export function tide(b: Basin, s: Save, c: Sky, p: Point) {
  const cols = 364,
    rows = 302;
  const cx = Math.floor(p.x / cols),
    cy = Math.floor(p.y / rows);
  const tick = c.slot;
  const out: Find[] = [];
  for (let i = cx - 2; i <= cx + 2; i++)
    for (let j = cy - 2; j <= cy + 2; j++) {
      const id = "tide." + i + "." + j;
      if (s.taken[id] > tick) continue;
      const seed = hash(s.seed + "/" + id + "/" + tick);
      const next = rng(seed);
      if (next() < 0.19) continue;
      let at: Point | undefined;
      for (let attempt = 0; attempt < 4; attempt++) {
        const q = point(
          Math.floor(cols * (i + 0.18 + next() * 0.64)),
          Math.floor(rows * (j + 0.18 + next() * 0.64)),
        );
        if (afloat(b, q, c.winter) && near(b, q).every((l) => shore(l, q) > 68)) {
          at = q;
          break;
        }
      }
      if (!at) continue;
      const item = b.world.items[seed % Math.max(1, b.world.items.length)];
      const roll = next();
      const type =
        roll < 0.11
          ? "whale"
          : roll < 0.25
            ? "lost"
            : roll < 0.47
              ? "fish"
              : roll < 0.68 && item
                ? "bottle"
                : roll < 0.84 && c.night
                  ? "comet"
                  : "crate";
      out.push({ ...at, id, type, seed, item: type === "bottle" ? item : undefined, until: tick + 1 });
    }
  return out;
}
export function approach(events: Find[], p: Point) {
  return events.find((e) => distance(e, p) < (e.type === "whale" ? 79 : 57));
}
export function claim(s: Save, f: Find, choice: "take" | "share" | "leave", t: T) {
  if (s.taken[f.id] >= f.until || s.age >= f.until * 120 || !s.sailing || !approach([f], s.at)) return "";
  const share = choice === "share";
  const gift: Cost = {};
  let reply = "";
  if (f.type === "lost") {
    if (share && !exchange(s, { wood: 1 }, {})) return "";
    if (share) {
      count(s.bonds, "startup");
      s.flags.rescue = 1;
      gift.coin = 5;
      reply = t(
        "你换好了船桨。船主送了五枚铜币，约你到集市喝茶。",
        "You repaired the oar. The sailor left five coins and an invitation to tea.",
      );
    } else
      reply = t("你挂起求助旗。邮船会接走船主。", "You raised a flag for the mail boat to pick them up.");
  } else if (f.type === "whale") {
    s.flags.whale = 1;
    gift.shell = 2;
    reply = t(
      "它潜下水，浮上来两枚彩贝。下次见到它，鲸群会跟着来。",
      "It dives, leaving two shells. Next time its pod will follow.",
    );
  } else if (f.type === "comet") {
    gift.glow = 1;
    s.buff = Math.max(s.buff, s.age + 90);
    reply = t("星尘落在手心。月光花 +1，健步 90 秒。", "Stardust. A moonflower and 90 seconds of speed.");
  } else if (f.type === "bottle") {
    count(s.bag, "coin", 2);
    if (f.item) s.goal = f.item.island;
    reply = t(
      "收好两枚邮票钱，海图上已标出寄信的岛。",
      "Two postage coins. The chart now points to the sender.",
    );
  } else if (f.type === "fish") {
    gift.koi = 1;
    reply = t("你用网兜捞起一尾花鲤。", "A koi in your net.");
  } else if (share) {
    count(s.bonds, "home");
    gift.tea = 1;
    reply = t("箱子留给邮船。米娅给你一杯热果茶。", "You leave the crate for Mia. A berry tea in return.");
  } else {
    gift.wood = 1;
    gift.ore = 1 + (f.seed % 2);
    reply = t("从木箱里拆下松枝与铜矿。", "You recovered pine and ore.");
  }
  exchange(s, {}, gift);
  s.taken[f.id] = f.until;
  count(s.stats, "finds");
  count(s.stats, "saw." + f.type);
  return reply;
}
