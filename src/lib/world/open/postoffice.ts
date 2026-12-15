import { hash, type Entry } from "../engine.ts";
import { add, dock, launch, point, distance, type Land, type Basin } from "./geography.ts";
import { count, type Save } from "./save.ts";
import { edition } from "./supplies.ts";
import type { Lake } from "./simulation.ts";

// Catalog versions and delivery receipts are separate from collection rewards.
// A translation, a category move or a changed title must not mint another stamp.
export function editionAtPress(e: Entry) {
  return e.imprint ? edition(e) + "/" + e.imprint : edition(e);
}
export function receipt(e: Entry) {
  const code = e.id + "/" + (e.kind === "project" ? e.imprint || e.status : e.kind);
  return "post." + hash(code).toString(36) + "." + hash("ink/" + code).toString(36);
}
export function parcelName(g: Lake, e: Entry) {
  const { t } = g;
  return e.kind === "note"
    ? t("押花信", "Pressed flowers")
    : e.kind === "project"
      ? t("新版图纸", "New blueprints")
      : e.series
        ? t("续卷", "Next volume")
        : t("新书", "New book");
}
export const boxAt = (l: Land) => add(l, point(20, 18));
type Run = { ref: string; e: Entry; origin: Land; to: Land };
const cache = new WeakMap<Basin, Map<string, Run>>();
export function manifest(b: Basin) {
  let list = cache.get(b);
  if (!list) {
    list = new Map();
    const projects = new Map(
      b.world.items
        .filter((e) => e.kind === "project" && e.status !== "Archived")
        .map((e) => [e.slug, e.island]),
    );
    for (const e of b.world.items) {
      const origin = b.lookup.get(e.island)!;
      const key = e.district
        ? "room-" + e.district.key
        : projects.get(e.project) ||
          (e.kind === "project" ? "indie" : e.kind === "note" ? "life" : e.series ? "study" : "seo");
      const to = b.lookup.get(key === e.island ? "home" : key)!;
      const ref = receipt(e);
      list.set(ref, { ref, e, origin, to });
    }
    cache.set(b, list);
  }
  return list;
}
export function current(g: Lake) {
  const m = g.s.mail;
  if (m.packet) return manifest(g.b).get(m.packet.ref);
}
export function takeRun(g: Lake, r: Run) {
  const s = g.s,
    m = s.mail;
  if (!m.pages.office || m.night !== null || m.packet || s.flags[r.ref] || manifest(g.b).get(r.ref) !== r)
    return false;
  m.packet = { ref: r.ref, packed: false, guide: true };
  s.goal = "";
  return true;
}
export function readyToPost(s: Save) {
  return !!s.mail.pages.office && s.mail.night === null && !s.sailing && !s.room;
}
export function collectRun(g: Lake, e: Entry) {
  const r = current(g),
    { s } = g,
    p = s.mail.packet;
  if (!p || p.packed || !r || e !== r.e || !readyToPost(s) || s.port !== r.origin.key) return false;
  const o = r.origin.spots.find((o) => o.entry === e);
  if (!o || distance(s.at, add(r.origin, o)) > 18) return false;
  p.packed = true;
  return true;
}
export function deliverRun(g: Lake) {
  const r = current(g),
    { s } = g;
  if (
    !s.mail.packet?.packed ||
    !r ||
    !readyToPost(s) ||
    s.port !== r.to.key ||
    distance(s.at, boxAt(r.to)) > 22 ||
    s.flags[r.ref]
  )
    return false;
  s.flags[r.ref] = 1;
  s.mail.packet = null;
  count(s.bag, "coin", 3);
  count(s.bonds, r.to.zone);
  count(s.stats, "delivered");
  if (r.e.kind === "note") count(s.bag, "bloom");
  if (r.e.kind === "project") count(s.bag, "ore");
  return true;
}
export function deliveryGuide(g: Lake) {
  const { s, t } = g,
    p = s.mail.packet;
  if (!p?.guide || s.goal || s.mail.night !== null) return;
  const r = current(g);
  if (!r) return;
  const land = p.packed ? r.to : r.origin;
  const pos = s.room
    ? point(0, 61)
    : s.sailing
      ? launch(land)
      : s.port !== land.key
        ? dock(g.land)
        : p.packed
          ? boxAt(land)
          : add(
              land,
              land.spots.find((o) => o.entry === r.e)!,
            );
  return {
    pos,
    land,
    task: {
      id: "post",
      chapter: t("湖畔邮局", "Lake post") + " · " + parcelName(g, r.e),
      title: r.e.title,
      hint:
        g.name(land) +
        " · " +
        (p.packed ? t("投进门前红邮筒", "Red postbox") : t("在金标处取件", "Collect at gold marker")),
    },
  };
}
