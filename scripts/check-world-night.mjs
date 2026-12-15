import assert from "node:assert/strict";
import { test } from "node:test";
import { generate } from "../src/lib/world/engine.ts";
import { samples } from "../world-lab/samples.mjs";
import {
  basin,
  point,
  add,
  afloat,
  dock,
  launch,
  roomFloor,
  canWalk,
  distance,
  landing,
} from "../src/lib/world/open/geography.ts";
import { begin, encode, decode } from "../src/lib/world/open/save.ts";
import { Lake } from "../src/lib/world/open/simulation.ts";
import { script, clues, census, evidence } from "../src/lib/world/open/script.ts";
import { friendships, arcs, friendLine } from "../src/lib/world/open/friends.ts";
import {
  chapter,
  byId,
  apply,
  available,
  closeBy,
  tracked,
  location,
  hudTask,
  chooseBearing,
} from "../src/lib/world/open/campaign.ts";
import { calls, servicesFor, embark, atSea } from "../src/lib/world/open/shipping.ts";
import { calendar, fairPoint, today, admission, ticket, joinFair } from "../src/lib/world/open/calendar.ts";
import { houseLevel, upgrade, placeDecor, breakfast } from "../src/lib/world/open/house.ts";
import { stories } from "../src/lib/world/open/stories.ts";
import { deal, answer, ask, deliveries, eventPoint } from "../src/lib/world/open/director.ts";
import { goods } from "../src/lib/world/open/supplies.ts";
import { puzzles } from "../src/lib/world/open/puzzles.ts";
import { sketches, keeps, inviteYu, quote } from "../src/lib/world/open/sunday.ts";
import { jobs, shiftPoint, markKey, work, signOn } from "../src/lib/world/open/pilot.ts";
import {
  receipt,
  manifest,
  takeRun,
  collectRun,
  deliverRun,
  current,
  boxAt,
} from "../src/lib/world/open/postoffice.ts";
import { inspect } from "../src/lib/world/open/supplies.ts";
const fresh = (n = 0, seed = 34) => {
  const b = basin(generate(samples(n)));
  return new Lake(b, begin(b, seed, 1700000000000));
};
function reload(g, ms = 0, n) {
  const s = decode(JSON.parse(encode(g.s)));
  return new Lake(n === undefined ? g.b : basin(generate(samples(n))), s, !g.english, s.stamp + ms);
}
function reach(g, q) {
  const { s } = g,
    loc = location(g, q.where);
  if (loc.sailing) assert.ok(afloat(g.b, loc.pos, g.c.winter), q.where);
  else if (loc.room) assert.ok(roomFloor(loc.pos), q.where);
  else assert.ok(canWalk(loc.l, loc.pos), q.where);
  s.sailing = loc.sailing;
  s.room = loc.room;
  s.port = loc.key;
  s.at = point(loc.pos.x, loc.pos.y);
  s.boat = s.sailing ? s.at : launch(loc.l);
  g.nearest = loc.l;
  assert.ok(closeBy(g, q.where));
}
function go(g, id, n = 0) {
  const q = byId.get(id) || tracked(g);
  assert.equal(q.id, id);
  if (q.gate === "stars" && !g.c.night) g.rest(true);
  if (q.where.startsWith("snow:")) while (!g.c.winter) g.elapse(600);
  reach(g, q);
  const found = g.targets().find((z) => z.id === "mail." + id);
  assert.ok(
    found,
    id +
      " inactive. active: " +
      available(g.s)
        .map((j) => j.id)
        .join(" "),
  );
  const sol = q.puzzle ? puzzles[q.puzzle].solution : [];
  if (q.puzzle) {
    const raw = encode(g.s);
    assert.ok(!apply(g, id, n, sol.slice(1)));
    assert.equal(encode(g.s), raw);
  }
  assert.ok(apply(g, id, n, sol), id);
  const state = encode(g.s);
  assert.equal(apply(g, id, n, sol), false, id + " twice");
  assert.equal(encode(g.s), state);
  return q;
}
test("public mail requires collection in person and delivery at the right box, handles translation, reissue and withdrawal", () => {
  const build = (version) => {
    const w = generate(samples(10));
    w.items.find((e) => e.kind === "project").imprint = version;
    w.items.find((e) => e.kind === "note").district = { key: "new", order: 0, name: "分类" };
    return basin(w);
  };
  const b = build("v1");
  let g = first(new Lake(b, begin(b, 19, 1)));
  for (const order of manifest(b).values()) {
    assert.ok(takeRun(g, order));
    assert.ok(!takeRun(g, order));
    assert.equal(hudTask(g).id, "post");
    assert.ok(!collectRun(g, order.e));
    const { origin, to, e } = order;
    if (e.kind === "note") assert.equal(to.key, "room-new");
    g.s.room = g.s.sailing = false;
    g.s.port = origin.key;
    g.s.at = add(
      origin,
      origin.spots.find((o) => o.entry === e),
    );
    assert.equal(g.targets()[0].spot.entry, e);
    assert.ok(inspect(g.s, e));
    assert.ok(collectRun(g, e));
    assert.ok(!collectRun(g, e));
    assert.ok(!deliverRun(g));
    g = reload(g);
    assert.equal(current(g).ref, receipt({ ...e, title: "translated" }));
    g.s.port = to.key;
    g.s.at = boxAt(to);
    assert.equal(g.targets()[0].id, "postbox");
    const n = g.s.bag.coin;
    assert.ok(deliverRun(g));
    assert.ok(!deliverRun(g));
    assert.equal(g.s.bag.coin, n + 3);
    assert.ok(!takeRun(g, order));
  }
  assert.equal(g.s.stats.delivered, 10);
  g = new Lake(build("v2"), g.s);
  assert.equal(g.unseen, 1);
  const work = Array.from(manifest(g.b).values()).find((a) => a.e.kind === "project");
  assert.ok(!inspect(g.s, work.e));
  assert.ok(takeRun(g, work));
  g = reload(g, 0, 0);
  assert.equal(g.s.mail.packet, null);
  assert.equal(g.s.stats.delivered, 10);
});
test("60 category rooms never take up manuscript berths or collide with outer clusters", () => {
  const w = generate(samples(1000));
  w.items.slice(0, 60).forEach((e, i) => {
    e.district = { key: "news-" + i, order: i, name: "Collection " + i };
  });
  const b = basin(w);
  assert.equal(b.lands.filter((l) => l.district).length, 60);
  assert.equal(b.lands.flatMap((l) => l.spots.filter((o) => o.entry)).length, 1000);
  for (const a of b.lands.filter((l) => l.district)) {
    assert.ok(afloat(b, launch(a), true));
    assert.ok(canWalk(a, boxAt(a)));
    assert.ok(b.lands.every((l) => l === a || distance(l, a) > 490));
  }
});
const groups = [
  "net sample buyer fishery",
  "gear wheel mill works",
  "flower pip reunion garden",
  "gloves fuel icebell winter",
  "ticket seats pierfix coach",
];
function through(g, seq) {
  for (const key of seq.split(" ")) go(g, key);
  return g;
}
function first(g) {
  Object.assign(g.s.bag, { wood: 10, ore: 8, perch: 1 });
  return through(
    g,
    "will knock plank patch deliver inspect bearing reflect beam rescue moored manifest bud petal pear shelve invite open office",
  );
}
function complete(g, picks) {
  for (const i of picks) through(g, groups[i]);
  through(g, "rota wall card model rumour chart sight yu share last launch");
  assert.equal(chapter(g.s), 5);
  const age = g.s.age;
  for (let i = 0; i < calls.length; i++) {
    const nav = hudTask(g);
    assert.equal(nav.id, "call." + i);
    const later = "call." + (i + 1);
    assert.ok(!apply(g, later));
    go(g, nav.id);
    g = reload(g, 8e7, i === 1 ? 0 : undefined);
    assert.equal(g.s.age, age);
    assert.ok(g.c.night);
  }
  assert.equal(g.s.mail.lights.length, 6);
  assert.equal(tracked(g).id, "home");
  go(g, "home");
  assert.ok(!g.c.night);
  go(g, "dawn");
  assert.equal(chapter(g.s), 6);
  assert.ok(!atSea(g.s));
  go(g, "sunday");
  return g;
}
test("all authored steps have a reachable site and bilingual labels, dependencies and puzzles", () => {
  assert.equal(script.length + friendships.length, byId.size);
  for (const q of byId.values()) {
    for (const id of q.after) assert.ok(byId.has(id) || id === "return", id);
    for (const l of [q.title, q.body, ...q.answers]) assert.ok(l.every((v) => v.trim().length));
    if (q.puzzle) assert.ok(puzzles[q.puzzle].solution.every((i) => puzzles[q.puzzle].keys[i]));
  }
  for (let i = 0; i < 24; i++) {
    const b = basin(generate([], { seed: i, version: 1, slots: [] }));
    const g = new Lake(b, begin(b, i, 0));
    g.s.mail.pages.sight = 1;
    for (const q of byId.values()) reach(g, q);
    assert.equal(landing(b, launch(b.lookup.get("haven")), true), undefined);
  }
});
test("old saves retain coordinates, boat, bag and letters. Remote action, wrong choice, missing pine, premature end all fail", () => {
  const g = fresh(10),
    saved = JSON.parse(encode(g.s));
  delete saved.mail;
  const old = decode(saved);
  assert.deepEqual(old.at, g.s.at);
  assert.deepEqual(old.story, g.s.story);
  assert.deepEqual(old.mail, g.s.mail);
  assert.ok(!apply(g, "will"));
  go(g, "will");
  assert.ok(!apply(g, "knock", 4));
  go(g, "knock", 2);
  assert.equal(g.s.mail.pages.knock, 3);
  reach(g, byId.get("plank"));
  assert.ok(!apply(g, "plank", 0, puzzles.plank.solution));
  assert.equal(g.s.bag.wood, undefined);
  assert.ok(!apply(g, "dawn"));
  assert.throws(() => decode({ ...saved, mail: { ...old.mail, track: "<x>" } }));
});
test("every three-of-five combination unlocks the log. Entire finale survives page refresh, overnight suspension and loss of catalog", () => {
  for (let i = 0; i < 3; i++)
    for (let j = i + 1; j < 4; j++)
      for (let k = j + 1; k < 5; k++) {
        let g = first(fresh(i ? 10 : 0));
        assert.equal(chapter(g.s), 3);
        through(g, groups[i]);
        through(g, groups[k]);
        assert.ok(!available(g.s).some((q) => q.id === "rota"));
        g = complete(reload(g), [j]);
        assert.equal(census(g.s.mail.pages), 3);
        for (const [x, ids] of groups.entries()) if (![i, j, k].includes(x)) through(g, ids);
        assert.equal(census(g.s.mail.pages), 5);
        assert.ok(g.s.mail.pages.sunday);
      }
});
test("the night log remembers the original response, Sunday fishing and all 18 sketches persist with one stamp per shore", () => {
  const starter = first(fresh());
  assert.ok(!inviteYu(starter));
  let g = complete(starter, [0, 1, 2]);
  assert.equal(g.s.flags["echo.home"], 1);
  assert.equal(g.s.flags["echo.marsh"], 2);
  g.s.flags.whale = 1;
  g = reload(g);
  assert.equal(g.s.flags["echo.home"], 1);
  assert.ok(inviteYu(g));
  assert.ok(!inviteYu(g));
  g.s.at = dock(g.land);
  assert.ok(g.board());
  const tea = g.s.bag.tea || 0;
  for (let i = 0; i < 2; i++) {
    g.fish();
    g.line.time = Math.acos(1 - 2 * g.line.center) / g.line.speed;
    g.fish();
  }
  assert.equal(g.s.bag.tea, tea + 1);
  g = reload(g);
  assert.equal(g.s.flags.weekend, 1);
  assert.equal(Object.keys(sketches).length, 18);
  const before = g.s.bonds["person.old"] || 0;
  for (const l of g.b.lands.slice(1).concat(g.b.lands[0])) {
    g.arrive(l);
    assert.equal(g.s.flags["sketch." + l.key], g.c.day);
    assert.ok(quote(l.key).every((t) => t.length > 6));
    g.arrive(l);
  }
  assert.equal(g.s.bonds["person.old"], before + 18);
  assert.equal(g.s.flags.weekend, 0);
  assert.equal(keeps(reload(g).s).length, 18);
});
test("all seven trace sites, free order and 16 optional neighbour arcs have two remembered outcomes", () => {
  const outcomes = [];
  for (const pick of [0, 1]) {
    const g = complete(first(fresh(10)), [1, 0, 2, 4, 3]);
    Object.assign(g.s.flags, { duck: 1, mist: 1, ruin: 1 });
    Object.assign(g.s.bag, { lamp: 1, ore: 9, wood: 15, shell: 18 });
    for (const q of clues) if (!g.s.mail.pages[q.id]) go(g, q.id);
    assert.equal(evidence(g.s.mail.pages), 7);
    const lines = [];
    for (const a of arcs) {
      const k = "friend." + a.id;
      go(g, k);
      go(g, k + ".work", pick);
      go(g, k + ".done");
      lines.push(friendLine(g.s, k + ".done")[0]);
    }
    assert.equal(lines.length, 16);
    outcomes.push(lines);
  }
  assert.ok(outcomes[1].every((v, i) => v !== outcomes[0][i]));
});
test("48 manual shifts: actual water markers, speed check, record, one-time reward and resume", () => {
  let g = complete(first(fresh()), [0, 1, 2, 3, 4]);
  const ids = servicesFor(g.s, g.b).map((r) => r.id);
  const n = g.s.bag.coin;
  for (let retry = 0; retry < 2; retry++)
    for (const id of ids)
      for (const back of [false, true])
        for (const kind of Object.keys(jobs)) {
          const r = servicesFor(g.s, g.b).find((r) => r.id === id);
          Object.assign(g.s, { sailing: false, room: false, port: back ? r.to : r.from });
          g.s.at = dock(g.land);
          assert.ok(signOn(g, r, kind));
          assert.ok(!signOn(g, r, kind));
          assert.ok(!g.beach());
          assert.equal(hudTask(g).id, "shift");
          assert.equal(work(g), undefined);
          assert.equal(g.s.mail.shift.passed, 0);
          const key = markKey(r, back, kind);
          const old = g.s.stats[key];
          let next, finish;
          while ((next = shiftPoint(g))) {
            assert.ok(afloat(g.b, next.place, g.c.winter));
            g.s.at = g.s.boat = next.place;
            g.s.mail.play += retry ? 4 : 9;
            assert.equal(g.targets()[0].id, "shift");
            if (kind === "crew" && !next.end) {
              const passed = next.w.passed;
              g.velocity.x = 73;
              work(g);
              assert.equal(next.w.passed, passed);
              g.stop();
            }
            finish = work(g);
            if (next.w.passed === 1) g = reload(g, 10000);
          }
          assert.equal(finish.badge, !retry);
          assert.ok(!retry || g.s.stats[key] < old);
          assert.ok(g.beach());
        }
  assert.equal(g.s.stats.stamps, 48);
  assert.equal(g.s.stats.shifts, 96);
  assert.equal(g.s.bag.coin, n + 4 * 48);
});
test("Mia is the only distress signal until mooring, without losing ordinary discoveries", () => {
  let observed = false;
  for (let seed = 1; seed <= 12; seed++) {
    const g = fresh(0, seed);
    Object.assign(g.s.bag, { wood: 2, ore: 2 });
    through(g, "will knock plank patch deliver inspect bearing reflect beam");
    reach(g, byId.get("rescue"));
    g.explore();
    assert.ok(!g.finds.some((f) => f.type === "lost"));
    assert.ok(g.finds.length);
    const spot = g.s.at;
    through(g, "rescue moored");
    g.s.at = spot;
    g.explore();
    observed ||= g.finds.some((f) => f.type === "lost");
  }
  assert.ok(observed);
});
test("invalid active legs, detached finale clocks, choice indices and unlocks are rejected", () => {
  const g = first(fresh()),
    s = g.s;
  const malformed = (partial) => assert.throws(() => decode({ ...s, mail: { ...s.mail, ...partial } }));
  malformed({ night: s.age });
  malformed({ lights: ["home"] });
  malformed({ pages: { ...s.mail.pages, will: 100 } });
  malformed({ pages: { ...s.mail.pages, rota: 1 } });
  malformed({ ride: { route: "works", back: false, metres: 50 } });
  malformed({ shift: { route: "open", kind: "crew", back: false, passed: 3, start: 0 } });
  malformed({ memories: ["same", "same"] });
});
test("scheduled boats traverse all eight routes both ways on open water, survive save, never move on chart selection", () => {
  let g = complete(first(fresh()), [0, 1, 2, 3, 4]);
  const services = servicesFor(g.s, g.b);
  assert.equal(services.length, 8);
  for (const route of services)
    for (const back of [false, true]) {
      const land = g.b.lookup.get(back ? route.to : route.from),
        dest = g.b.lookup.get(back ? route.from : route.to);
      g.s.port = land.key;
      g.s.at = add(land, point(0, 30));
      g.s.room = false;
      g.s.sailing = false;
      assert.ok(!embark(g, route.id));
      const a = g.s.at;
      chooseBearing(g, byId.get("lily"));
      assert.deepEqual(g.s.at, a);
      g.s.at = dock(land);
      assert.ok(embark(g, route.id));
      const age = g.s.age;
      let n = 0;
      while (g.s.mail.ride && n++ < 1300) {
        g.tick(0.05, point());
        if (n === 42) g = reload(g, 600000);
        assert.ok(afloat(g.b, g.s.at, true));
      }
      assert.ok(g.s.age - age >= route.path.length / 63 - 0.01);
      assert.ok(distance(g.s.at, launch(dest)) < 1);
      assert.ok(g.beach());
      assert.equal(g.s.port, dest.key);
    }
  assert.equal(g.s.stats.rides, 16);
});
test("108 unique vignettes drawn without replacement. Deferred jobs survive a new day and reward exactly once", () => {
  let g = fresh();
  g.s.stats.sailed = 1;
  const logged = new Set();
  assert.equal(stories.length, 108);
  assert.equal(new Set(stories.map((a) => a.title[0])).size, 108);
  function visit(key) {
    const l = g.b.lookup.get(key);
    g.s.port = key;
    g.s.at = eventPoint(l);
    g.s.boat = launch(l);
    assert.ok(canWalk(l, g.s.at));
    assert.ok(g.targets().find((a) => a.id === "incident"));
  }
  for (const l of g.b.lands) {
    for (let n = 0; n < 6; n++) {
      g.elapse(600);
      if (l.key === "snow") while (!g.c.winter) g.elapse(600);
      const a = deal(g.s, g.c, l.key);
      assert.ok(a, l.key + " " + n);
      assert.ok(!logged.has(a.id));
      assert.ok(goods[a.good]);
      visit(l.key);
      assert.equal(deal(reload(g).s, g.c, l.key), a);
      if (a.kind === "send") {
        assert.ok(answer(g, a));
        assert.equal(deliveries(g.s)[0].id, a.id);
        assert.ok(!answer(g, a));
        g = reload(g, 610000);
        visit(a.item);
        assert.equal(deal(g.s, g.c, a.item), a);
      }
      for (const [k, v] of Object.entries(ask(a))) {
        assert.ok(goods[k]);
        g.s.bag[k] = v;
      }
      if (a.kind === "sort") assert.ok(!answer(g, a, [9]));
      assert.ok(answer(g, a, a.kind === "sort" ? puzzles[a.item].solution : []));
      const snapshot = encode(g.s);
      assert.ok(!answer(g, a));
      assert.equal(encode(g.s), snapshot);
      logged.add(a.id);
    }
  }
  assert.equal(logged.size, 108);
  assert.equal(reload(g).s.mail.memories.length, 108);
});
test("two seasonal festivals per season with location, timing, puzzle, payment, annual replay and no duplicate tickets", () => {
  const g = fresh(),
    s = g.s;
  for (let i = 0; i < 4; i++) {
    s.age = 600 * (1 + i * 3) + 120;
    g.elapse(0);
    assert.equal(today(g.c).length, 2);
    for (const f of today(g.c)) {
      s.port = f.key;
      s.at = fairPoint(g.land);
      s.boat = launch(g.land);
      assert.ok(canWalk(g.land, s.at));
      assert.ok(g.targets().some((a) => a.id === "festival"));
      Object.assign(s.bag, admission(s, f));
      const sol = f.puzzle ? puzzles[f.puzzle].solution : [];
      if (f.puzzle) assert.equal(joinFair(g, f, []), false);
      assert.ok(joinFair(g, f, sol));
      assert.ok(ticket(s, f, g.c));
      assert.ok(!joinFair(g, f, sol));
    }
  }
  assert.equal(calendar.length, 8);
  assert.equal(s.stats.fairs, 8);
  g.elapse(7200);
  assert.ok(today(g.c).every((f) => !ticket(s, f, g.c)));
});
test("home upgrades use materials only once. Display locks, moving and swapping, restocking and reload", () => {
  const g = fresh(),
    s = g.s;
  s.room = true;
  s.at = point(0, -36);
  assert.ok(g.targets().some((a) => a.id === "cabin"));
  assert.equal(upgrade(s, 0), false);
  Object.assign(s.bag, { wood: 9, ore: 3, shell: 2, coin: 8 });
  for (const i of [0, 1, 2]) {
    assert.ok(upgrade(s, i));
    assert.ok(!upgrade(s, i));
  }
  assert.equal(houseLevel(s), 3);
  assert.equal(s.bag.wood, 0);
  assert.ok(!placeDecor(s, 1, 12));
  s.flags.whale = 1;
  s.flags.duck = 1;
  assert.ok(placeDecor(s, 2, 6));
  assert.ok(placeDecor(s, 0, 7));
  assert.ok(placeDecor(s, 0, 6));
  assert.deepEqual(reload(g).s.mail.furnishings, [6, 0, 7, 0]);
  assert.ok(breakfast(s, 1));
  assert.ok(!breakfast(s, 1));
  assert.ok(breakfast(s, 2));
});
