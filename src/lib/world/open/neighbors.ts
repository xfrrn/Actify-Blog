import type { Entry } from "../engine.ts";
import { type Bond, customs, favor, other, product, stableKey, hallSite } from "./growth.ts";
import { add, distance, dock, launch, point } from "./geography.ts";
import { count, type Save } from "./save.ts";
import { exchange } from "./supplies.ts";
import type { Lake } from "./simulation.ts";

export const mark = (e: Entry) => "favor." + stableKey(e.id);
export const stamp = (r: Bond) => "bond." + r.id;
export const workshopDay = (e: Entry) => "yield." + stableKey(e.id);
export const hallDay = (id: string) => "hall." + id;

export function location(g: Lake, e: Entry) {
  const l = g.b.lookup.get(e.island),
    spot = l?.spots.find((o) => o.entry === e);
  if (!l || !spot) return;
  return { l, pos: add(l, spot) };
}
export function atEntry(g: Lake, e: Entry) {
  const p = location(g, e);
  return (
    !!p &&
    g.growth.items.get(e.id) === e &&
    !g.s.room &&
    !g.s.sailing &&
    g.s.port === p.l.key &&
    distance(p.pos, g.s.at) <= 18
  );
}
export function help(g: Lake, e: Entry) {
  const f = favor(e),
    s = g.s;
  if (!f || !atEntry(g, e) || s.flags[mark(e)] || !exchange(s, { [f.need]: 1 }, { coin: 2 }))
    return false;
  s.flags[mark(e)] = 1;
  count(s.bonds, e.zone);
  return true;
}
export function supply(g: Lake, e: Entry, series = false) {
  const c = g.growth.chapters.get(e.id);
  if (series && (!c || c.level < 2)) return;
  const item = series ? customs[e.zone].supply : product(e);
  if (!item) return;
  return {
    item,
    amount: series && c?.level === 3 ? 2 : 1,
    key: series ? hallDay(c!.id) : workshopDay(e),
  };
}
export function atHall(g: Lake) {
  const l = g.land;
  if (g.s.room || g.s.sailing || g.s.port !== l.key || distance(g.s.at, add(l, hallSite)) > 19) return;
  return g.growth.halls.get(l.key);
}
export function collect(g: Lake, e: Entry, series = false) {
  const p = supply(g, e, series);
  if (!p || (g.s.taken[p.key] || 0) >= g.c.day) return false;
  const local = series && g.growth.items.get(e.id) === e && atHall(g) === g.growth.chapters.get(e.id);
  if (!local && !atEntry(g, e)) return false;
  g.s.taken[p.key] = g.c.day;
  count(g.s.bag, p.item, p.amount);
  return true;
}
export function pinEntry(g: Lake, e?: Entry) {
  const s = g.s;
  if (e && g.growth.items.get(e.id) !== e) return;
  s.mail.find = e?.id;
  if (e) delete s.mail.errand;
  s.goal = e?.island ?? "";
}
export function carrying(g: Lake) {
  const m = g.s.mail.relay;
  if (!m) return;
  const bond = g.growth.bonds.get(m.id),
    from = g.growth.items.get(m.from);
  if (
    !bond ||
    !from ||
    (from !== bond.a && from !== bond.b) ||
    other(bond, from).id !== m.to ||
    g.s.flags[stamp(bond)]
  )
    return;
  return { bond, from, to: other(bond, from) };
}
export function cancelRelay(g: Lake) {
  const target = g.s.mail.relay?.to;
  delete g.s.mail.relay;
  if (target && g.s.mail.find === target) pinEntry(g);
}
export function reconcile(g: Lake) {
  if (g.s.mail.relay && !carrying(g)) cancelRelay(g);
  const e = g.growth.items.get(g.s.mail.find || "");
  if (g.s.mail.find && !e) pinEntry(g);
  if (e) g.s.goal = e.island;
}
export function beginRelay(g: Lake, r: Bond, from: Entry) {
  const to = other(r, from);
  if (
    g.s.mail.relay ||
    g.s.flags[stamp(r)] ||
    g.growth.bonds.get(r.id) !== r ||
    (from !== r.a && from !== r.b) ||
    !atEntry(g, from)
  )
    return false;
  g.s.mail.relay = { id: r.id, from: from.id, to: to.id };
  pinEntry(g, to);
  return true;
}
export function deliver(g: Lake, e: Entry) {
  const current = carrying(g);
  if (!current || current.to !== e || !atEntry(g, e)) return false;
  const { bond, from } = current,
    s = g.s;
  s.flags[stamp(bond)] = 1;
  count(s.bonds, e.zone);
  count(s.bonds, from.zone);
  count(s.bag, "coin", 4);
  cancelRelay(g);
  return true;
}
export function destination(g: Lake) {
  const { mail: m, goal } = g.s;
  if (!m.find || m.errand || m.packet?.guide || m.ride || m.shift || m.night !== null) return;
  const e = g.growth.items.get(m.find);
  if (!e || (goal && goal !== e.island)) return;
  return e;
}
export function directions(g: Lake) {
  const e = destination(g);
  if (!e) return;
  const p = location(g, e);
  if (!p) return;
  return g.s.room
    ? point(0, 61)
    : g.s.sailing
      ? launch(p.l)
      : g.s.port === p.l.key
        ? p.pos
        : dock(g.land);
}
export function bondCount(g: Lake, e: Entry) {
  return g.growth.links.get(e.id)?.some((b) => g.s.flags[stamp(b)]);
}
export const aided = (s: Save, e: Entry) => !!s.flags[mark(e)];
