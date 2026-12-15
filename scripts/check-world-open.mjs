import assert from "node:assert/strict";
import { test } from "node:test";
import { samples } from "../world-lab/samples.mjs";
import { generate } from "../src/lib/world/engine.ts";
import {
  basin,
  point,
  launch,
  dock,
  door,
  add,
  afloat,
  canWalk,
  landing,
  outline,
  shore,
  roomFloor,
  distance,
  ferry,
  currentLane,
  iceBridge,
} from "../src/lib/world/open/geography.ts";
import { begin, decode, encode } from "../src/lib/world/open/save.ts";
import { Lake, unlocked } from "../src/lib/world/open/simulation.ts";
import { climate, resident, bloomAt, restTime, harvest } from "../src/lib/world/open/climate.ts";
import {
  craft,
  consume,
  cast,
  reel,
  exchange,
  trade,
  inspect,
  achievements,
  edition,
} from "../src/lib/world/open/supplies.ts";
import { settle, greet, updateEvents, localJobs } from "../src/lib/world/open/errands.ts";
import { claim, tide } from "../src/lib/world/open/tides.ts";
import { leg, portOfEntry, restriction } from "../src/lib/world/open/bearing.ts";
import { labels, projection, levels } from "../src/app/world/chart-layout.ts";

const base = basin(generate(samples(10)));
const fresh = (b = base, seed = 55) => new Lake(b, begin(b, seed, 1797300000000));
const reload = (g, time = 0) => new Lake(g.b, decode(JSON.parse(encode(g.s))), g.english, g.s.stamp + time);
function walk(g, x, y, n) {
  for (let i = 0; i < n; i++) g.tick(1 / 60, point(x, y));
}
test("explore a lake without content, walk, enter, leave, cast off and coast to a stop", () => {
  const g = fresh(basin(generate([])));
  assert.equal(g.b.lands.length, 18);
  assert.equal(g.moment, undefined);
  assert.equal(g.enter(false), false);
  assert.equal(g.board(), false);
  walk(g, 0, -1, 100);
  assert.ok(g.s.at.y >= -18);
  assert.ok(g.enter(false));
  assert.ok(roomFloor(g.s.at));
  assert.ok(!g.board());
  walk(g, 0, 1, 32);
  assert.ok(g.enter(true));
  assert.deepEqual(reload(g).s.at, g.s.at);
  g.s.at = point(0, 50);
  walk(g, 0, 1, 180);
  assert.ok(g.targets().some((a) => a.id === "pier"));
  assert.ok(g.board());
  const p = g.s.at;
  walk(g, 1, 0, 95);
  const q = g.s.at;
  walk(g, 0, 0, 140);
  assert.ok(q.x > p.x + 120 && g.s.at.x > q.x);
  assert.ok(!g.moving && g.s.sailing);
  assert.deepEqual(reload(g).s.at, g.s.at);
  assert.equal(g.beach(), false);
  assert.equal(g.respond("continue"), false);
});
test("consistent land and water clearance at every coast, stable footprints and reachable books", () => {
  const b = basin(generate(samples(1000)));
  assert.ok(b.lands.length > 36);
  let books = 0;
  for (const l of b.lands) {
    assert.ok(afloat(b, launch(l)), l.key);
    assert.ok(canWalk(l, dock(l)));
    if (l.wild !== "snow") assert.equal(landing(b, launch(l), true, true)?.l.key, l.key);
    if (!l.wild) assert.ok(canWalk(l, door(l)), l.key);
    for (let j = 0; j < 20; j++) {
      const q = add(l, outline(l, (j * Math.PI) / 10));
      assert.ok(Math.abs(shore(l, q)) < 0.001);
      assert.ok(!afloat(b, q));
    }
    for (const o of l.spots.filter((a) => a.entry)) {
      books++;
      assert.ok(canWalk(l, add(l, o)), l.key + "/" + o.entry.index);
    }
    for (const r of b.lands) if (r !== l) assert.ok(distance(l, r) > l.rx + r.rx, l.key + "/" + r.key);
  }
  assert.equal(books, 1000);
  for (const l of base.lands) {
    const p = b.lookup.get(l.key);
    assert.deepEqual(dock(l), dock(p));
  }
});
test("24 terrain seeds reserve clear space for all 1,000 current and future finds", () => {
  const rows = samples(1000);
  for (let seed = 0; seed < 24; seed++) {
    const b = basin(generate(rows, { seed, version: 1, slots: [] }));
    const early = basin(generate(rows.slice(0, 10), { seed, version: 1, slots: [] }));
    for (const l of b.lands) {
      if (!l.wild) assert.ok(canWalk(l, door(l)), l.key);
      const start = early.lookup.get(l.key);
      if (start)
        assert.deepEqual(
          l.spots.filter((o) => !o.entry),
          start.spots.filter((o) => !o.entry),
        );
      for (const o of l.spots)
        if (o.entry) assert.ok(canWalk(l, add(l, o)), seed + "/" + l.key + "/" + o.entry.index);
    }
  }
});
test("day, evening, seasonal harvest, indoor NPC, dormant garden and offline deadlines", () => {
  const g = fresh(),
    s = g.s,
    l = g.land;
  assert.equal(g.c.time, "16:00");
  assert.ok(!resident(l, g.c).inside);
  const morning = restTime(s, false);
  assert.ok(morning > 0);
  const flower = l.spots.find((o) => o.kind === "bloom");
  assert.equal(harvest(s, l, flower, g.c), "bloom");
  s.flags.planted = 1;
  g.rest(true);
  assert.equal(g.c.time, "20:00");
  assert.equal(harvest(s, l, flower, g.c), "glow");
  assert.ok(!resident(l, g.c).inside);
  g.elapse(55);
  assert.ok(resident(l, g.c).inside);
  assert.equal(bloomAt(s), "ripe");
  const later = reload(g, 5 * 600000);
  assert.equal(later.c.season, 1);
  assert.ok(later.s.history.some((e) => e.state === "missed"));
  assert.ok(later.s.flags["sub.lamp"]);
  assert.deepEqual(later.s.history, reload(later).s.history);
  const skies = new Set();
  for (let i = 0; i < 100; i++) {
    const t = { ...s, age: 120 * i };
    skies.add(climate(t).sky);
    assert.deepEqual(climate(t), climate({ ...t }));
  }
  assert.equal(skies.size, 5);
});
test("manual bearings guide through the door, pier, landing, and winter approach without moving the player", () => {
  const g = fresh(),
    { s, b } = g;
  const home = b.lookup.get("home"),
    light = b.lookup.get("seo"),
    ai = b.lookup.get("ai"),
    snow = b.lookup.get("snow");
  s.room = true;
  assert.deepEqual(leg(g, light).pos, point(0, 61));
  s.room = false;
  s.at = door(home);
  assert.deepEqual(leg(g, light).pos, dock(home));
  s.at = dock(home);
  assert.equal(leg(g, light).ready, true);
  assert.ok(g.board());
  assert.deepEqual(leg(g, light).pos, launch(light));
  assert.equal(portOfEntry(g, snow), ai);
  assert.deepEqual(leg(g, snow).pos, launch(ai));
  assert.ok(restriction(g, snow));
  assert.ok(restriction(g, b.lookup.get("moon")));
  assert.ok(restriction(g, b.lookup.get("haven")));
  s.at = s.boat = launch(light);
  s.goal = "seo";
  const before = encode(s);
  assert.ok(leg(g, light).ready);
  assert.equal(encode(s), before);
  assert.ok(g.beach());
  assert.equal(s.goal, "");
});
test("a crowded chart preserves screen-sized, separated labels and includes the player's position", () => {
  const b = basin(generate(samples(84))),
    here = point(b.bounds - 18, 0);
  for (const [w, h] of [
    [280, 276],
    [354, 340],
    [695, 512],
  ]) {
    const { project, scale } = projection(b.lands, here, w, h, 0);
    for (const p of [here, ...b.lands]) {
      const { x, y } = project(p);
      assert.ok(x > 10 && x < w - 10 && y > 10 && y < h - 10);
    }
    const boxes = [...labels(b.lands, (l) => l.name, here, project, scale, w, h).values()];
    assert.ok(boxes.length > 0);
    for (const [i, a] of boxes.entries()) {
      assert.ok(a.x >= a.w / 2 && a.x <= w - a.w / 2 && a.y >= a.h / 2 && a.y <= h - a.h / 2);
      for (const d of boxes.slice(i + 1))
        assert.ok(Math.abs(a.x - d.x) * 2 >= a.w + d.w || Math.abs(a.y - d.y) * 2 >= a.h + d.h);
    }
    const local = projection(b.lands, here, w, h, levels.length - 1, here);
    assert.ok(local.scale >= 0.6);
    assert.deepEqual(local.project(here), point(Math.round(w / 2), Math.round(h / 2)));
  }
});
test("winter walk to Whitehart, thaw rescue and unboardable rock wall", () => {
  const g = fresh(),
    s = g.s,
    l = g.b.lookup.get("ai"),
    snow = g.b.lookup.get("snow");
  s.port = l.key;
  s.at = point(l.x, l.y - 101);
  s.boat = launch(l);
  g.elapse(600 * 9);
  assert.ok(g.c.winter);
  assert.equal(restriction(g,snow), undefined);
  assert.equal(leg(g,snow).pos,snow);
  walk(g, 0, -1, 270);
  assert.ok(iceBridge(g.b, s.at));
  assert.equal(g.s.port, "snow");
  assert.ok(s.seen.includes("snow"));
  assert.ok(!g.board());
  assert.equal(landing(g.b, launch(snow), true), undefined);
  g.elapse(3 * 600);
  assert.equal(s.port, "ai");
  assert.ok(canWalk(l, s.at));
  assert.equal(landing(g.b, launch(g.b.lookup.get("moon")), false), undefined);
  Object.assign(s.flags, { duck: 1, ruin: 1, mist: 1 });
  assert.ok(!unlocked(s));
  s.bag.lamp = 1;
  assert.ok(landing(g.b, launch(g.b.lookup.get("moon")), unlocked(s)));
});
test("concurrent requests, decline, assist, branch, NPC recognition and no duplicate gifts", () => {
  for (const result of ["helped", "shared", "declined"]) {
    const g = fresh(),
      s = g.s,
      e = s.events.lamp;
    assert.deepEqual(
      localJobs(s, "home").map((j) => j.id),
      ["lamp", "pie"],
    );
    if (result !== "declined") {
      assert.ok(!settle(s, e, result));
      e.state = "accepted";
      assert.equal(localJobs(s, "seo")[0].id, "lamp");
      assert.ok(!settle(s, e, result));
      s.bag.wood = 2;
    }
    assert.ok(settle(s, e, result));
    assert.ok(!settle(s, e, result));
    updateEvents(s, g.c);
    assert.equal(s.history.length, 1);
    assert.equal(s.events.pie.state, "offer");
    assert.equal(s.flags[{ helped: "beacon", shared: "fleet", declined: "sub.lamp" }[result]], 1);
    const before = s.bonds.home || 0;
    greet(s, "home", g.c);
    greet(s, "home", g.c);
    assert.equal(s.bonds.home, before + 1);
    assert.deepEqual(reload(g).s.history, s.history);
  }
});
test("inventory, renewables, recipe costs, food, trade and fishing timing", () => {
  const g = fresh(),
    s = g.s,
    l = g.land,
    wood = l.spots.find((a) => a.kind === "wood");
  assert.ok(!g.gather(wood));
  s.at = add(l, wood);
  assert.ok(g.gather(wood));
  assert.ok(!g.gather(wood));
  g.elapse(600);
  assert.ok(g.gather(wood));
  assert.ok(!craft(s, "lamp"));
  assert.ok(!exchange(s, { ore: 3 }, { coin: 2 }));
  Object.assign(s.bag, { glow: 3, shell: 1, berry: 2, herb: 1 });
  assert.ok(craft(s, "lamp"));
  assert.ok(!craft(s, "lamp"));
  assert.ok(craft(s, "tea"));
  assert.ok(consume(s, "tea"));
  assert.ok(s.buff > s.age);
  assert.ok(trade(s, l, g.b, "wood", true));
  assert.ok(trade(s, l, g.b, "wood", false));
  const f = cast(s, l, g.c);
  assert.equal(reel(s, f), false);
  f.time = Math.acos(1 - 2 * f.center) / f.speed;
  assert.ok(reel(s, f));
  assert.equal(s.stats.caught, 1);
  f.time = 13;
  assert.ok(!reel(s, f));
  assert.equal(s.species.length, 1);
  assert.ok(achievements(s).length >= 10);
});
test("content grows trade lanes, unlocks power once, preserves active saves and retires withdrawn links", () => {
  const g = fresh(),
    s = g.s,
    tool = g.b.world.items.find((e) => e.kind === "project");
  assert.equal(tool.status, "Live");
  assert.ok(inspect(s, tool));
  assert.ok(s.flags.gloss);
  assert.ok(!inspect(s, tool));
  assert.ok(s.books.includes(edition(tool)));
  assert.ok(g.b.routes.length);
  for (const lane of g.b.routes) {
    assert.ok(lane.length > 0);
    assert.ok(currentLane(g.b, lane.a));
    for (let n = 0; n < lane.length / 14; n++) {
      const f = ferry(lane, n);
      assert.ok(afloat(g.b, f, true));
      assert.ok(currentLane(g.b, f));
    }
  }
  const larger = basin(generate(samples(1000), g.b.world.ledger)),
    newer = new Lake(larger, s);
  assert.equal(newer.unseen, 990);
  const outer = larger.lands.at(-1);
  s.port = outer.key;
  s.at = dock(outer);
  s.boat = launch(outer);
  const older = new Lake(basin(generate([], larger.world.ledger)), s);
  assert.equal(older.s.port, "home");
  assert.ok(canWalk(older.land, older.s.at));
  assert.equal(older.b.routes.length, 0);
  assert.equal(older.s.flags.gloss, 1);
});
test("letter progress requires local boards or open water and never moves the camera to a destination", () => {
  const g = fresh(),
    s = g.s;
  assert.equal(g.moment.id, "call");
  assert.equal(g.respond("continue"), false);
  let n = 0;
  while (g.moment?.actions.length && n++ < 100) {
    const m = g.moment,
      l = g.b.lookup.get(m.island);
    s.port = l.key;
    s.sailing = !!m.crossing;
    s.at = s.sailing ? add(launch(l), point(0, 50)) : add(l, point(60, 31));
    s.boat = launch(l);
    g.nearest = l;
    assert.ok(g.canTell);
    if (m.id === "signal") assert.ok(!g.respond("pier"));
    const action = m.actions.find((a) => !a.retry);
    const p = { ...s.at };
    assert.ok(g.respond(action.id), m.id + " " + action.id);
    assert.deepEqual(s.at, p);
  }
  assert.ok(n > 18 && n < 100);
  assert.ok(s.story.book.festival);
  const again = reload(g);
  assert.ok(again.s.story.book.festival);
  assert.equal(again.s.story.book.visits.length, s.story.book.visits.length);
});
test("drifting finds vary between readers, persist across a reload and pay only once per tide", () => {
  const g = fresh(),
    s = g.s;
  s.sailing = true;
  s.at = point(380, 238);
  s.boat = s.at;
  const a = tide(g.b, s, g.c, s.at),
    s2 = { ...s, seed: 123 };
  assert.ok(a.length > 0);
  assert.deepEqual(a, tide(g.b, reload(g).s, g.c, s.at));
  assert.notDeepEqual(a, tide(g.b, s2, g.c, s.at));
  const f = a[0];
  s.at = point(f.x, f.y);
  s.boat = s.at;
  assert.ok(claim(s, f, "take", g.t));
  assert.ok(!claim(s, f, "take", g.t));
  assert.ok(!tide(g.b, s, g.c, s.at).some((o) => o.id === f.id));
  g.elapse(120);
  assert.ok(!s.taken[f.id]);
  assert.ok(!claim(s, f, "take", g.t));
});
test("invalid files cannot supply scripts, stale positions or non-finite numbers", () => {
  const g = fresh(),
    s = g.s;
  assert.deepEqual(decode(JSON.parse(encode(s))), s);
  for (const values of [
    { version: 2 },
    { at: { x: NaN, y: 1 } },
    { seen: ["<script>"] },
    { room: true, sailing: true },
    { goal: "constructor" },
    { html: "" },
    { story: { day: 0 } },
  ])
    assert.throws(() => decode({ ...s, ...values }));
  const a = reload(g, 1e6);
  assert.ok(a.s.age >= 1000);
});
