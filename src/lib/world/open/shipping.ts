import {
  type Basin,
  type Point,
  type Lane,
  point,
  launch,
  dock,
  afloat,
  plotCourse,
  distance,
  clamp,
  lerp,
} from "./geography.ts";
import { type Save, count } from "./save.ts";
import type { Lake } from "./simulation.ts";
import { line } from "./script.ts";

export const services = [
  ["moored", "home", "seo", "守灯船|Light tender"],
  ["open", "home", "study", "图书船|Library launch"],
  ["fishery", "marsh", "startup", "鲜鱼船|Fish market"],
  ["works", "indie", "home", "工坊船|Tool run"],
  ["garden", "study", "life", "花船|Flower boat"],
  ["winter", "home", "ai", "北岸邮船|Northbound"],
  ["coach", "startup", "study", "学生专船|School ferry"],
  ["dawn", "home", "haven", "周日慢船|Sunday boat"],
] as const;
const plans = new WeakMap<Basin, Map<string, Lane>>();
export function lane(b: Basin, from: string, to: string) {
  let book = plans.get(b);
  if (!book) {
    book = new Map();
    plans.set(b, book);
  }
  const key = from + ":" + to;
  const saved = book.get(key);
  if (saved) return saved;
  const l: Lane = {
    a: launch(b.lookup.get(from)!),
    b: launch(b.lookup.get(to)!),
    from,
    to,
    via: [],
    path: [],
    length: 0,
  };
  plotCourse(b, l);
  book.set(key, l);
  return l;
}
export const atSea = (s: Save) => s.mail.night !== null;
const runs = new WeakMap<Save, { b: Basin; mask: number; routes: ReturnType<typeof buildServices> }>();
export function servicesFor(s: Save, b: Basin) {
  const mask = services.reduce((n, r, i) => (s.mail.pages[r[0]] ? n | (1 << i) : n), 0);
  let entry = runs.get(s);
  if (!entry || entry.b !== b || entry.mask !== mask) {
    entry = { b, mask, routes: buildServices(s, b) };
    runs.set(s, entry);
  }
  return entry.routes;
}
function buildServices(s: Save, b: Basin) {
  return services.flatMap(([id, from, to, name]) => {
    if (!s.mail.pages[id]) return [];
    const path = lane(b, from, to);
    return path.length ? [{ id, from, to, name: line(name), path }] : [];
  });
}
export type Service = ReturnType<typeof servicesFor>[number];
const speed = 63,
  pause = 8;
function progress(r: Service, age: number) {
  const duration = r.path.length / speed + pause;
  const elapsed = (age + services.findIndex((it) => it[0] === r.id) * 19.4) % (2 * duration);
  return { back: elapsed >= duration, clock: elapsed % duration, duration };
}
export function waitFor(r: Service, s: Save) {
  const p = progress(r, s.age);
  return p.duration * (1 + Number(p.back === (s.port === r.to))) - p.clock;
}
export function along(l: Lane, back: boolean, d: number) {
  let left = clamp(back ? l.length - d : d, 0, l.length);
  for (let i = 1; i < l.path.length; i++) {
    const a = l.path[i - 1],
      z = l.path[i],
      n = distance(a, z);
    if (left <= n + 0.01 || i === l.path.length - 1)
      return {
        x: lerp(a.x, z.x, left / n),
        y: lerp(a.y, z.y, left / n),
        heading: Math.atan2(z.y - a.y, z.x - a.x) + (back ? Math.PI : 0),
      };
    left -= n;
  }
  throw Error("No shipping lane");
}
export function passengerBoat(r: Service, s: Save) {
  const p = progress(r, s.age);
  return along(r.path, p.back, p.clock * speed);
}
export function embark(g: Lake, id: string) {
  const { s, b } = g;
  const r = servicesFor(s, b).find((it) => it.id === id && (it.from === s.port || it.to === s.port));
  if (!r || s.sailing || s.room || s.mail.shift || g.line || atSea(s) || distance(s.at, dock(g.land)) > 32)
    return false;
  g.elapse(waitFor(r, s) + 0.001);
  s.boat = launch(g.land);
  if (!g.board()) return false;
  s.mail.ride = { route: id, back: s.port === r.to, metres: 0 };
  g.say(g.t("邮船离岸了 · 随时可以接手", "Underway · Take the helm anytime"));
  return true;
}
export function cruise(g: Lake, dt: number) {
  const { s, b } = g,
    ride = s.mail.ride;
  if (!ride) return;
  const r = servicesFor(s, b).find((it) => it.id === ride.route);
  if (!r || !s.sailing || atSea(s) || ride.metres > r.path.length) {
    s.mail.ride = null;
    return;
  }
  const p = along(r.path, ride.back, ride.metres);
  if (distance(p, s.at) > 5) {
    s.mail.ride = null;
    return;
  }
  ride.metres = Math.min(ride.metres + speed * dt, r.path.length);
  const q = along(r.path, ride.back, ride.metres);
  if (!afloat(b, q, g.c.winter)) {
    s.mail.ride = null;
    g.stop();
    return;
  }
  s.at = point(q.x, q.y);
  s.boat = s.at;
  g.moving = true;
  s.heading = q.heading;
  g.velocity = point(Math.cos(q.heading) * speed, Math.sin(q.heading) * speed);
  if (ride.metres >= r.path.length) {
    s.mail.ride = null;
    g.stop();
    count(s.stats, "rides");
    g.say(g.t("到站了，可以靠岸", "Arrived. You can land now."));
  }
}
const call = (port: string, title: string, normal: string, personal: string, condition: string) => ({
  port,
  title: line(title),
  normal: line(normal),
  personal: line(personal),
  condition,
});
export const calls = [
  call(
    "seo",
    "远灯港 · 第一束光|Beacon Bay · First light",
    "阿岚把光束调低，照在你前面十步远的水面上。|Lan lowers the beam to the water just ahead.",
    "阿岚站上了那条最高的刻线，挥着刚送到的晚报。|Lan stands by the tallest pencil mark waving the evening paper.",
    "wall",
  ),
  call(
    "marsh",
    "芦苇湾 · 渔火|Reedwater · Fishing lights",
    "芦苇深处亮起一盏小油灯。|A single oil lamp glows in the reeds.",
    "苇叔的渔船围成半圈。大家松开手，满湖的小灯漂向船舷。|Reed’s fishers form a crescent and let their lanterns float toward you.",
    "fishery",
  ),
  call(
    "study",
    "藏书林 · 纸船|Book Grove · Paper boats",
    "书店的孩子们把旧书页折成小船。一阵风吹来，纸船也有了帆。|The children set paper boats afloat. A gust gives each folded page a sail.",
    "纸船排成一条金色的队伍。跟在末尾的是你救过的那只小鸭。|The duckling you freed brings up the rear of a golden fleet of paper boats.",
    "duck",
  ),
  call(
    "indie",
    "晶石工坊 · 星带|Crystal Works · A ribbon of stars",
    "阿川举着一盏还没安上灯罩的手提灯。|Chuan waves a lamp, its shade still unfinished.",
    "车床上的飞轮转起来。沿岸的灯一盏接着一盏亮到天边。|The wheel turns. Lights come on all along the shore, one by one.",
    "works",
  ),
  call(
    "life",
    "花信屿 · 萤火|Bloom Isle · Fireflies",
    "小满拉开温室的窗，流萤从树间飞向湖面。|Man opens the greenhouse. Fireflies drift out to the water.",
    "林婆婆和柚子并肩坐着。两把椅子周围，全是萤火虫。|Lin and Pip sit side by side, two chairs surrounded by fireflies.",
    "garden",
  ),
  call(
    "home",
    "湖畔小屋 · 回家|Lake Cabin · Home",
    "每一盏灯都亮了。今天，你只管回家。|Every light is on. Tonight all you have to do is go home.",
    "水下传来悠长的回应。星鲸浮出水面，陪你走完最后一段。|A long reply rises from below. A star whale comes up to see you home.",
    "whale",
  ),
];
export const personal = (s: Save, key: string) => !!(s.flags[key] || s.mail.pages[key]);
export function ring(g: Lake) {
  const { s } = g;
  if (!atSea(s) || !s.sailing || s.mail.pages.return || !s.mail.pages.launch) return false;
  const next = calls[s.mail.lights.length];
  if (!next || distance(s.at, launch(g.b.lookup.get(next.port)!)) > 98) return false;
  s.mail.lights.push(next.port);
  g.stop();
  if (s.mail.lights.length === calls.length) s.mail.pages.return = 1;
  const changed = personal(s, next.condition);
  s.flags["echo." + next.port] = changed ? 2 : 1;
  g.say(g.t(...(changed ? next.personal : next.normal)));
  g.ttl = 6;
  return true;
}
// The guide uses the same shoreline planner as NPC boats. Replan only when
// leaving the corridor, changing the destination or boarding a new ship.
export function course(b: Basin, a: Point, z: Point): Lane {
  const l = { a, b: z, from: "", to: "", via: [], length: 0, path: [] };
  plotCourse(b, l);
  return l;
}
