import { themes, type Job } from "./followups.ts";
import type { Progress } from "./encounters.ts";

// Both the lab importer and the public reader accept only this data shape.
// Do not trust an arbitrary localStorage object as scene markup, URLs or chapter data.
export function parseProgress(input: unknown): Progress {
  function requireField(ok: unknown): asserts ok {
    if (!ok) throw Error("存档格式有误");
  }
  function object(v: unknown) {
    requireField(v && typeof v === "object" && !Array.isArray(v));
    return v as Record<string, unknown>;
  }
  function list<T>(v: unknown, max: number, parse: (x: unknown) => T) {
    requireField(Array.isArray(v) && v.length <= max);
    return v.map(parse);
  }
  function text(v: unknown, max = 300) {
    requireField(typeof v === "string" && v.length <= max && !v.includes("\0"));
    return v;
  }
  function island(v: unknown) {
    requireField(
      typeof v === "string" && /^(home|(seo|study|life|startup|ai|indie)(-[1-9][0-9]{0,6})?)$/.test(v),
    );
    return v;
  }
  function source(v: unknown) {
    requireField(typeof v === "string" && /^[a-z0-9-]{1,110}$/.test(v));
    return v;
  }
  function decor(v: unknown): "" | "lantern" | "firefly" {
    requireField(v === "" || v === "lantern" || v === "firefly");
    return v;
  }
  function job(v: unknown): Job {
    const x = object(v),
      status = text(x.status, 12);
    requireField(
      ["", "Live", "Archived", "Building"].includes(status) && themes.some((t) => t === x.theme),
    );
    return { id: source(x.id), island: island(x.island), status, theme: x.theme as Job["theme"] };
  }
  const data = object(input);
  requireField(typeof data.day === "number" && Number.isSafeInteger(data.day) && data.day > 0);
  const p: Progress = {
    mirror: text(data.mirror),
    lit: text(data.lit),
    day: data.day,
    found: list(data.found, 32, (v) => text(v, 32)),
  };
  if (data.trail !== undefined) {
    requireField(
      typeof data.trail === "number" &&
        Number.isSafeInteger(data.trail) &&
        data.trail >= 0 &&
        data.trail <= 4294967295,
    );
    p.trail = data.trail;
  }
  if (data.journey !== undefined) {
    const j = object(data.journey);
    p.journey = { at: text(j.at), decor: decor(j.decor) };
  }
  if (data.origin !== undefined) p.origin = list(data.origin, 8, source);
  if (data.known !== undefined) p.known = list(data.known, 50000, (v) => text(v, 130));
  if (data.book !== undefined) {
    const b = object(data.book);
    requireField(
      p.journey && typeof b.distance === "number" && Number.isSafeInteger(b.distance) && b.distance >= 0,
    );
    p.book = {
      port: island(b.port),
      distance: b.distance,
      decor: decor(b.decor),
      visits: list(b.visits, 100000, (v) => {
        const { pick } = object(v);
        requireField(pick === "warm" || pick === "cool");
        return { ...job(v), pick };
      }),
    };
    for (const key of ["harbor", "library", "garden"] as const)
      if (b[key] !== undefined) p.book[key] = island(b[key]);
    if (b.festival !== undefined) {
      requireField(typeof b.festival === "boolean");
      p.book.festival = b.festival;
    }
    if (b.pending !== undefined) {
      const { step, surprise } = object(b.pending);
      requireField(step === "invite" || step === "task" || step === "crossing");
      requireField(
        surprise === "paper" || surprise === "meteor" || (step !== "crossing" && surprise === undefined),
      );
      p.book.pending = { ...job(b.pending), step, surprise };
    }
  }
  return p;
}
