import { z } from "zod";
import { freshProgress, type Progress } from "../encounters.ts";
import { parseProgress } from "../progress.ts";
import { spawn, launch, type Basin } from "./geography.ts";
import { script, census, evidence } from "./script.ts";
import { friendships } from "./friends.ts";
import { calls, services } from "./shipping.ts";

export const slot = "actify-starfall:free:1";
export const storySlot = "actify-starfall:reader:1";
export const fileLimit = 1024 * 1024;
const integer = z.number().int().min(0).max(1e12);
const key = z
  .string()
  .regex(/^[a-z0-9./:-]{1,168}$/i)
  .refine((k) => !Object.hasOwn(Object.prototype, k));
const coordinate = z.number().min(-1e8).max(1e8);
const point = z.strictObject({ x: coordinate, y: coordinate });
const dictionary = z.record(key, integer);
// Save identifiers and choices only. Story text, paths and CMS titles are resolved
// in the current locale. Old v1 files did not have a mail bag.
const mail = z.strictObject({
  find: key.optional(),
  relay: z.strictObject({id:key,from:key,to:key}).optional(),
  errand: z.string().uuid().optional(),
  pages: dictionary,
  track: z.union([key, z.literal("")]),
  quiet: z.boolean(),
  sound: z.boolean(),
  furnishings: z.array(z.int().min(0).max(12)).length(4),
  ride: z.strictObject({ route: key, back: z.boolean(), metres: z.number().min(0).max(1e7) }).nullable(),
  night: z.number().min(0).max(1e11).nullable(),
  lights: z.array(key).max(16),
  play: z.number().min(0).max(1e11),
  memories: z.array(key).max(128),
  later: dictionary,
  shift: z
    .strictObject({
      route: key,
      back: z.boolean(),
      kind: z.enum(["bag", "crew", "light"]),
      passed: z.int().min(0).max(4),
      start: z.number().min(0).max(1e11),
    })
    .nullable()
    .default(null),
  packet: z.strictObject({ ref: key, packed: z.boolean(), guide: z.boolean() }).nullable().default(null),
});
export function blankMail(): z.infer<typeof mail> {
  return {
    pages: {},
    track: "",
    quiet: false,
    sound: false,
    furnishings: [0, 0, 0, 0],
    ride: null,
    night: null,
    lights: [],
    play: 0,
    memories: [],
    later: {},
    shift: null,
    packet: null,
  };
}
const unique = z
  .array(key)
  .max(50000)
  .transform((a) => [...new Set(a)]);
const contract = z.strictObject({
  id: key,
  start: integer,
  end: integer,
  state: z.enum(["offer", "accepted", "declined", "missed", "helped", "shared"]),
});
const profile = z.strictObject({
  version: z.literal(1),
  seed: integer.max(4294967295),
  age: z.number().min(0).max(1e11),
  stamp: z.int().nonnegative().max(9e15),
  at: point,
  boat: point,
  port: key,
  room: z.boolean(),
  sailing: z.boolean(),
  heading: coordinate,
  bag: dictionary,
  bonds: dictionary,
  flags: dictionary,
  taken: dictionary,
  stats: dictionary,
  seen: unique,
  chart: unique,
  books: unique,
  species: unique,
  relics: unique,
  history: z.array(contract).max(50),
  events: z.record(key, contract),
  notes: z.array(z.strictObject({ day: integer, code: key })).max(24),
  previous: unique,
  goal: z.union([key, z.literal("")]),
  buff: z.number().min(0).max(1e12),
  story: z.unknown(),
  mail: mail.default(blankMail),
});
export type Contract = z.infer<typeof contract>;
export type Save = Omit<z.infer<typeof profile>, "story"> & { story: Progress };
const requirements = new Map([...script, ...friendships].map((q) => [q.id, q]));
function verifyMail(s: z.infer<typeof profile>) {
  const m = s.mail,
    p = m.pages;
  const active = m.shift || m.ride;
  if (
    active &&
    (!s.sailing ||
      !p[active.route] ||
      !services.some(([id, a, b]) => active.route === id && (active.back ? b : a) === s.port))
  )
    return false;
  if (
    m.shift &&
    (m.shift.start > m.play ||
      !p.office ||
      !!m.ride ||
      m.night !== null ||
      m.shift.passed > { crew: 2, bag: 3, light: 4 }[m.shift.kind])
  )
    return false;
  // Guard relationships as well as types: e.g. a detached night flag would
  // otherwise freeze the clock in a save with no next port.
  if (
    !!p.launch !== !!(m.night !== null || p.home) ||
    (s.flags.weekend && (!p.sunday || s.flags.weekend > 2)) ||
    (m.packet && !p.office) ||
    (!!p.home && !p.return) ||
    (m.night !== null && !!p.home) ||
    (m.night !== null && (m.night !== s.age || m.ride)) ||
    (m.ride && !s.sailing) ||
    m.lights.length > calls.length ||
    (m.lights.length && !p.launch) ||
    m.lights.some((k, i) => calls[i].port !== k) ||
    !!p.return !== (m.lights.length === calls.length) ||
    (p.rota && census(p) < 3) ||
    (p.chart && evidence(p) < 4) ||
    new Set(m.memories).size !== m.memories.length ||
    Object.keys(m.later).some((k) => m.memories.includes(k))
  )
    return false;
  for (const [id, n] of Object.entries(p)) {
    if (id === "return" && n === 1) continue;
    const q = requirements.get(id);
    if (!q || !q.answers[n - 1] || q.after.some((pre) => !p[pre])) return false;
  }
  return true;
}
export function decode(input: unknown): Save {
  const s = profile.parse(input);
  if (
    (s.room && s.sailing) ||
    s.chart.length > 14000 ||
    Object.keys(s.events).length > 24 ||
    !verifyMail(s)
  )
    throw Error("Invalid voyage");
  return { ...s, story: parseProgress(s.story) };
}
export function encode(s: Save) {
  const raw = JSON.stringify(s);
  if (new TextEncoder().encode(raw).length > fileLimit) throw Error("Save is too large");
  return raw;
}
export function begin(b: Basin, seed: number, now: number, story = freshProgress()): Save {
  return {
    version: 1,
    seed,
    age: 0,
    stamp: now,
    at: spawn(),
    boat: launch(b.lands[0]),
    port: "home",
    room: false,
    sailing: false,
    heading: Math.PI / 2,
    bag: { coin: 4 },
    bonds: {},
    flags: {},
    taken: {},
    stats: {},
    seen: ["home"],
    chart: [],
    books: [],
    species: [],
    relics: [],
    events: {},
    history: [],
    notes: [],
    goal: "",
    previous: [],
    buff: 0,
    story: { ...story, trail: story.trail || seed },
    mail: blankMail(),
  };
}
export function count(record: Record<string, number>, key: string, delta = 1) {
  record[key] = Math.max(0, Math.min(1e12, (record[key] || 0) + delta));
  return record[key];
}
export function remember(list: string[], key: string) {
  if (list.includes(key)) return false;
  list.push(key);
  return true;
}
export function log(s: Save, day: number, code: string) {
  s.notes.unshift({ day, code });
  s.notes.length = Math.min(s.notes.length, 24);
}
