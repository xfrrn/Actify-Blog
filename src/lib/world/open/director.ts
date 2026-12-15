import { hash } from "../engine.ts";
import { stories, type Incident } from "./stories.ts";
import { type Save, count } from "./save.ts";
import type { Sky } from "./climate.ts";
import { add, distance, point, type Land } from "./geography.ts";
import { exchange, type Cost } from "./supplies.ts";
import { solves } from "./puzzles.ts";
import type { Lake } from "./simulation.ts";

export const cardById = new Map(stories.map((a) => [a.id, a]));
const deck = new Map<string, Incident[]>();
for (const a of stories) {
  const list = deck.get(a.port) || [];
  list.push(a);
  deck.set(a.port, list);
}
export const eventPoint = (l: Land) => add(l, point(-20, l.wild ? 26 : 91));
export function deliveries(s: Save) {
  return Array.from(Object.keys(s.mail.later), (id) => cardById.get(id)).filter(
    (v): v is Incident => v?.kind === "send",
  );
}
// Once per local day, no repeat until the shore runs out of stories.
// Randomness is tied to a reader, date and place. Reloading cannot reroll it.
// Active deliveries own their hand-off spot and never expire mid-journey.
export function deal(s: Save, c: Sky, key: string) {
  if (s.mail.night !== null || (!s.mail.pages.patch && !s.stats.sailed)) return;
  const owed = deliveries(s).find((x) => x.item === key);
  if (owed) return owed;
  if (s.flags["tale." + key] === c.day) return;
  const list = deck.get(key)?.filter((a) => !s.mail.memories.includes(a.id) && !s.mail.later[a.id]);
  if (!list?.length) return;
  return list[hash(s.seed + "/" + key + "/" + c.day) % list.length];
}
export function ask(a: Incident): Cost {
  return ["help", "trade"].includes(a.kind) ? { [a.item]: 1 } : {};
}
export function answer(g: Lake, a: Incident, seq: number[] = [], decline = false) {
  const { s, c, land } = g;
  if (s.sailing || s.room || distance(eventPoint(land), s.at) > 25 || deal(s, c, land.key) !== a)
    return false;
  if (decline) {
    if (s.mail.later[a.id]) return false;
    s.flags["tale." + land.key] = c.day;
    return true;
  }
  if (a.kind === "sort" && !solves(a.item, seq)) return false;
  if (a.kind === "send" && land.key === a.port) {
    s.mail.later[a.id] = c.day;
    s.flags["tale." + a.port] = c.day;
    s.goal = a.item;
    return true;
  }
  if (s.mail.memories.includes(a.id) || !exchange(s, ask(a), { [a.good]: a.good === "coin" ? 4 : 1 }))
    return false;
  s.mail.memories.push(a.id);
  delete s.mail.later[a.id];
  s.flags["tale." + land.key] = c.day;
  count(s.bonds, land.zone);
  count(s.stats, "encounters");
  return true;
}
