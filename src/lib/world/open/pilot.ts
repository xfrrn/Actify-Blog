import { along, atSea, servicesFor, type Service } from "./shipping.ts";
import { line } from "./script.ts";
import { distance, dock, launch, point } from "./geography.ts";
import { count, type Save } from "./save.ts";
import type { Lake } from "./simulation.ts";

export const jobs = {
  bag: {
    name: line("捎信|Mail run"),
    action: line("捞起邮袋|Lift mailbag"),
    hint: line("靠近浮标，按互动收邮袋|Interact near each buoy"),
  },
  crew: {
    name: line("接人|Crew change"),
    action: line("接上乘客|Pick up"),
    hint: line("到船旁松开方向，再按互动|Release steering, then interact"),
  },
  light: {
    name: line("巡灯|Lamp patrol"),
    action: line("点亮航标|Light beacon"),
    hint: line("按标出的顺序点灯|Light the markers in order"),
  },
};
export type Job = keyof typeof jobs;
export function markKey(r: Service, back: boolean, k: Job) {
  return "pilot." + r.id + "." + Number(back) + "." + k;
}
export function signOn(g: Lake, r: Service, kind: Job) {
  const { s, b } = g;
  if (
    !s.mail.pages.office ||
    s.room ||
    s.sailing ||
    g.line ||
    atSea(s) ||
    s.mail.ride ||
    s.mail.shift ||
    !servicesFor(s, b).includes(r) ||
    (r.from !== s.port && r.to !== s.port) ||
    distance(s.at, dock(g.land)) > 32
  )
    return false;
  s.boat = launch(g.land);
  if (!g.board()) return false;
  s.mail.shift = { route: r.id, kind, back: s.port === r.to, passed: 0, start: s.mail.play };
  s.goal = "";
  return true;
}
// Patrol takes a second pass to check the middle pair of lights. Every
// checkpoint is sampled from the same shore-cleared polyline as the ferry.
const marks = { bag: [0.25, 0.5, 0.75, 1], crew: [0.32, 0.66, 1], light: [0.17, 0.67, 0.4, 0.84, 1] };
export function shiftPoint(g: Lake) {
  const { s, t, b } = g,
    w = s.mail.shift;
  if (!w) return;
  const r = servicesFor(s, b).find((r) => r.id === w.route);
  if (!r) return;
  const order = marks[w.kind],
    f = order[w.passed];
  if (!f) return;
  const end = f === 1,
    place = along(r.path, w.back, f * r.path.length);
  const job = jobs[w.kind],
    near = distance(s.at, place) < 44;
  const slow = !end && w.kind === "crew" && Math.hypot(g.velocity.x, g.velocity.y) > 32;
  const prompt = end
    ? t("摇铃交班", "Ring to finish")
    : slow && near
      ? t("松开方向，等船停稳", "Release steering to stop")
      : t(...job.action);
  const task = {
    id: "shift",
    chapter: t(...r.name) + " · " + t(...job.name) + " " + w.passed + "/" + order.length,
    title: end ? g.name(b.lookup.get(w.back ? r.from : r.to)!) : prompt,
    hint: end ? t("在栈桥外摇铃", "Ring at the pier") : t(...job.hint),
  };
  return { r, job, w, place: point(place.x, place.y), near, slow, end, prompt, task };
}
export function work(g: Lake) {
  const a = shiftPoint(g),
    { s, t } = g;
  if (!a?.near || !s.sailing) return;
  if (a.slow) {
    g.say(a.prompt);
    return;
  }
  const { w, r } = a;
  g.cue("tone." + (w.passed % 3));
  if (!a.end) {
    ++w.passed;
    g.say(
      w.kind === "crew"
        ? t("乘客坐稳了，出发。", "All aboard.")
        : w.kind === "bag"
          ? t("邮袋已捞起。", "Mailbag aboard.")
          : t("灯亮了。", "Light restored."),
    );
    return;
  }
  s.mail.shift = null;
  g.stop();
  const key = markKey(r, w.back, w.kind),
    best = s.stats[key],
    ms = Math.max(1, Math.round((s.mail.play - w.start) * 1000));
  s.stats[key] = best ? Math.min(best, ms) : ms;
  count(s.stats, "shifts");
  if (!best) {
    count(s.stats, "stamps");
    count(s.bag, "coin", 4);
    count(s.bonds, bond(r, w.back, g));
  }
  return { ms, best, badge: !best };
}
function bond(r: Service, back: boolean, g: Lake) {
  return g.b.lookup.get(back ? r.from : r.to)!.zone;
}
export function shiftCount(s: Save) {
  return s.stats.stamps || 0;
}
