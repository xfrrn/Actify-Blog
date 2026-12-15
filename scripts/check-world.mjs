import test from "node:test";
import assert from "node:assert/strict";
import { generate, itinerary, capacity } from "../src/lib/world/engine.ts";
import { chart, openWater, routeKey, berth } from "../src/lib/world/navigation.ts";
import { beacon, freshProgress } from "../src/lib/world/encounters.ts";
import { frame, makeStory, respond } from "../src/lib/world/story.ts";
import { voyage, advance, replay } from "../src/lib/world/voyages.ts";
import { parseProgress } from "../src/lib/world/progress.ts";
import { commission, themeFor, themes } from "../src/lib/world/followups.ts";
import { translate } from "../src/lib/world/language.ts";
import { samples, sample, grow } from "../world-lab/samples.mjs";
import { initial, parseSave } from "../world-lab/storage.mjs";
import { marker } from "../world-lab/art.mjs";

function entry(w, id) {
  return w.items.find((i) => i.id === id);
}
function site(w, key) {
  return w.islands.find((i) => i.key === key);
}
function address(w, id) {
  const { island, index } = entry(w, id);
  const { x, y } = site(w, island);
  return { island, index, x, y };
}
const onlySEO = (n) =>
  Array.from({ length: n }, (_, j) => ({
    ...sample(1),
    id: "article-" + String(j).padStart(4, "0"),
    slug: "a-" + j,
  }));
function validateRoutes(w) {
  const paths = chart(w);
  assert.equal(paths.size, w.lanes.length);
  for (const i of w.islands) {
    assert.ok(itinerary(w, "home", i.key).length, i.key);
    assert.ok(openWater(berth(i), berth(i), w.islands));
  }
  for (const lane of w.lanes) {
    const path = paths.get(routeKey(lane.a, lane.b));
    assert.deepEqual(path.at(0), berth(site(w, lane.a)));
    assert.deepEqual(path.at(-1), berth(site(w, lane.b)));
    for (let n = 1; n < path.length; n++)
      assert.ok(openWater(path[n - 1], path[n], w.islands), lane.a + " → " + lane.b);
  }
}
test("only public editions contribute and translations share one address", () => {
  const first = sample(1);
  const en = { ...first.published.zh, title: "A new shore", category: "Global SEO" };
  const mixed = {
    ...first,
    published: { ...first.published, en },
    data: { zh: { title: "private draft" } },
  };
  const w = generate([
    mixed,
    { ...sample(2), published: null },
    { ...sample(3), deletedAt: "2026-01-01" },
    { ...sample(4), published: {} },
  ]);
  assert.equal(w.items.length, 1);
  assert.equal(w.ledger.slots.length, 1);
  assert.equal(JSON.stringify(w).includes("private draft"), false);
  assert.deepEqual(w.items[0].languages, ["zh", "en"]);
  const onlyEn = generate([{ ...first, published: { en } }], w.ledger);
  assert.deepEqual(address(w, first.id), address(onlyEn, first.id));
  assert.equal(onlyEn.items[0].title, en.title);
  assert.equal(generate([]).islands.length, 1);
});
test("post/short note classification, legacy labels and sensible fallbacks", () => {
  const row = sample(1),
    zh = row.published.zh;
  const make = (fields) => generate([{ ...row, published: { zh: { ...zh, ...fields } } }]).items[0];
  assert.equal(make({ category: "@custom" }).zone, "study");
  assert.equal(make({ category: "@custom", note: true }).zone, "life");
  assert.equal(make({ category: "@custom", project: "other" }).zone, "indie");
  assert.equal(make({ category: "AI technology" }).zone, "ai");
  assert.equal(make({ category: "SEO 实验" }).zone, "seo");
  assert.equal(make({ tags: ["摄影"] }).ability, "留影");
  assert.equal(make({ note: true }).kind, "note");
  assert.equal(make({ series: "自传" }).object, "系列书卷");
});
test("subsequent publication, rename and reordering never shift old sites", () => {
  const rows = samples(1000);
  const a = generate(rows.slice(0, 10)),
    b = generate(rows.slice(0, 100), a.ledger);
  const c = generate([...rows].reverse(), b.ledger);
  const original = generate(rows);
  assert.deepEqual(
    [a, b, c].map((w) => [w.items.length, w.islands.length, w.lanes.length]),
    [
      [10, 7, 7],
      [100, 7, 7],
      [1000, 36, 36],
    ],
  );
  for (const e of a.items) assert.deepEqual(address(a, e.id), address(c, e.id));
  for (const e of c.items) assert.deepEqual(address(c, e.id), address(original, e.id));
  const renamed = structuredClone(rows[1]);
  renamed.published.zh.title = "改过的名字";
  renamed.slug = "renamed";
  assert.deepEqual(address(generate([renamed], a.ledger), renamed.id), address(a, renamed.id));
  assert.deepEqual(generate(rows, original.ledger), original);
  assert.equal(a.ledger.slots.length, 10);
  assert.equal(b.ledger.slots.length, 100);
});
test("a district grows before extending, retains reservations, and can return after moving", () => {
  const rows = onlySEO(130);
  const expected = new Map([
    [1, 1],
    [2, 1],
    [3, 2],
    [9, 2],
    [10, 3],
    [19, 3],
    [20, 4],
    [29, 4],
    [30, 5],
    [32, 5],
  ]);
  for (const [n, tier] of expected) assert.equal(site(generate(rows.slice(0, n)), "seo").tier, tier);
  const a = generate(rows);
  assert.equal(entry(a, rows[capacity].id).island, "seo-1");
  const island = site(a, "seo");
  assert.equal(new Set(island.items.map((e) => JSON.stringify(marker(island, e)))).size, capacity);
  const start = site(generate(rows.slice(0, 1)), "seo");
  assert.deepEqual(marker(start, start.items[0]), marker(island, island.items[0]));
  const moved = structuredClone(rows[0]);
  moved.published.zh.category = "@life";
  const b = generate([moved, ...rows.slice(capacity)], a.ledger);
  assert.equal(site(b, "seo"), undefined);
  assert.equal(entry(b, moved.id).island, "life");
  assert.equal(b.ledger.slots.length, a.ledger.slots.length + 1);
  validateRoutes(b);
  const restored = generate(rows, b.ledger);
  assert.deepEqual(address(a, moved.id), address(restored, moved.id));
  const sparse = generate([rows.at(-1)], a.ledger);
  validateRoutes(sparse);
});
test("project, archive, withdrawal and sequential cross-island chapters update links", () => {
  const rows = samples(10);
  const relation = (w) => w.lanes.flatMap((l) => l.links).filter((x) => x.type === "project");
  const a = generate(rows);
  assert.equal(relation(a).length, 1);
  assert.deepEqual(itinerary(a, "seo", "indie"), ["seo", "indie"]);
  rows[0].published.status = "Archived";
  assert.equal(relation(generate(rows, a.ledger)).length, 0);
  rows[0].published = null;
  const b = generate(rows, a.ledger);
  assert.equal(relation(b).length, 0);
  assert.equal(entry(b, rows[0].id), undefined);
  rows[9].published.zh.category = "@ai";
  const w = generate(rows, a.ledger);
  assert.deepEqual(w.lanes.flatMap((l) => l.links).find((x) => x.type === "series").via, [
    rows[6].id,
    rows[9].id,
  ]);
  assert.deepEqual(itinerary(w, "study", "ai"), ["study", "ai"]);
  assert.deepEqual(itinerary(w, "home", "missing"), []);
  validateRoutes(w);
});
test("all berths reachable without crossing a coast across 40 seeds × 1000 records", () => {
  const rows = samples(1000);
  for (let seed = 1; seed <= 40; seed++) {
    const w = generate(rows, { version: 1, seed, slots: [] });
    validateRoutes(w);
    assert.notEqual(site(w, "life").style, site(generate(rows.slice(0, 10)), "life").style);
    assert.equal(new Set(w.items.map((e) => e.island + "/" + e.index)).size, 1000);
  }
});
test("a player can only act on the current event, with no map destination accepted", () => {
  const story = makeStory(generate(samples(10)));
  let j;
  const state = () => frame(story, j);
  const reply = (choice) => {
    const before = state().index;
    const next = respond(story, j, choice);
    assert.ok(next.journey);
    j = next.journey;
    assert.equal(state().index, before + 1);
  };
  assert.equal(state().island, "home");
  for (const key of ["indie", "beacon", "night", "lantern", "late", "end"])
    assert.ok(respond(story, j, key).retry);
  for (const key of ["letter", "tool", "translated", "signal"]) {
    reply("continue");
    assert.equal(state().moment.id, key);
    assert.equal(state().lit, false);
  }
  assert.match(respond(story, j, "pier").retry, /浅/);
  assert.equal(state().moment.id, "signal");
  reply("beacon");
  assert.ok(state().lit);
  assert.equal(state().moment.id, "docked");
  assert.equal(state().distance, 3);
  reply("continue");
  assert.equal(state().distance, 3.5);
  assert.equal(state().moment.id, "crossing");
  assert.ok(respond(story, j, "early").retry);
  reply(state().moment.actions[0].id);
  assert.equal(state().distance, 4);
  assert.equal(state().island, "study");
  assert.match(respond(story, j, "late").retry, /更小/);
  assert.equal(state().shelf, false);
  reply("early");
  assert.ok(state().shelf);
  reply("continue");
  assert.equal(state().island, "life");
  const alternative = respond(story, j, "firefly").journey;
  reply("lantern");
  assert.equal(state().decor, "lantern");
  assert.equal(frame(story, alternative).decor, "firefly");
  assert.equal(state().moment.id, "end");
  assert.ok(respond(story, j, "continue").retry);
  const data = initial(10);
  data.progress.journey = j;
  assert.deepEqual(frame(story, parseSave(JSON.stringify(data)).progress.journey), state());
});
test("the voyage owns its encounter, restores it on reload and varies it on replay", () => {
  const data = initial(10);
  const w = generate(data.records, data.ledger);
  const first = makeStory(w).moments.find((m) => m.crossing);
  data.progress.journey = { at: first.key, decor: "" };
  const encountered = [];
  for (const day of [1, 2]) {
    data.progress.day = day;
    const save = parseSave(JSON.stringify(data));
    const story = makeStory(generate(save.records, save.ledger), save.progress.day);
    const { moment } = frame(story, save.progress.journey);
    encountered.push(moment.crossing);
    assert.deepEqual(
      moment,
      makeStory(w, day).moments.find((m) => m.crossing),
    );
    const rain = moment.crossing === "rain";
    assert.ok(respond(story, save.progress.journey, rain ? "wait" : "cover").retry);
    const result = respond(story, save.progress.journey, rain ? "cover" : "wait");
    const next = frame(story, result.journey).moment;
    assert.equal(next.id, "sort");
    assert.match(next.words, rain ? /油布/ : /小鸭/);
  }
  assert.deepEqual(encountered.sort(), ["ducks", "rain"]);
  const samePort = [0, 3, 6, 9].map(sample);
  samePort[2].published.zh.category = "@seo";
  assert.ok(!makeStory(generate(samePort)).moments.some((m) => m.crossing));
  assert.ok(!makeStory(generate([0, 3].map(sample))).moments.some((m) => m.crossing));
});
test("story bindings follow published relationships, chapter order and note withdrawal", () => {
  const rows = samples(10);
  const world = generate(rows);
  const before = makeStory(world);
  const progress = { ...freshProgress(), lit: before.mailToken };
  assert.equal(beacon(world, progress), "seo");
  const checkpoint = { at: before.moments.at(-1).key, decor: "lantern" };
  rows[0].published.name = "新名字";
  assert.equal(frame(makeStory(generate(rows, world.ledger)), checkpoint).moment.id, "end");
  rows[0].published.status = "Archived";
  const changed = generate(rows, world.ledger);
  assert.equal(beacon(changed, progress), "");
  const next = makeStory(changed);
  assert.equal(next.harbor, undefined);
  assert.equal(frame(next, checkpoint).moment.id, "parcel");
  assert.ok(!JSON.stringify(next).includes("新名字"));
  rows[6].published.zh.chapter = 2;
  assert.equal(makeStory(generate(rows)).library, undefined);
  rows[5].published = null;
  assert.equal(makeStory(generate(rows)).garden, undefined);
  assert.equal(makeStory(generate(rows)).moments[0].id, "delivery");
  assert.equal(frame(makeStory(generate([]))).island, "home");
});
test("single or combined stories have a valid ending at any sample size", () => {
  for (const list of [[0, 3], [6, 9], [5], [0, 3, 5], [0, 3, 6, 9], [5, 6, 9], [1]]) {
    const scenario = makeStory(generate(list.map(sample)));
    assert.equal(frame(scenario).island, "home");
    assert.equal(scenario.moments.at(-1).id, "end");
    for (const m of scenario.moments.slice(0, -1)) assert.ok(m.actions.some((a) => !a.retry));
  }
  for (const n of [10, 100, 1000]) {
    const rows = samples(n),
      w = generate(rows);
    const a = makeStory(w),
      b = makeStory(generate(rows.reverse(), w.ledger));
    assert.deepEqual(
      a.moments.map((m) => m.key),
      b.moments.map((m) => m.key),
    );
    for (let i = 1; i < a.moments.length; i++)
      assert.ok(itinerary(w, a.moments[i - 1].island, a.moments[i].island).length);
  }
});
test("archive round-trip, withdrawn rows retained, no forged addresses or duplicate IDs", () => {
  const data = initial(1000);
  data.log.push({ what: "拿起译镜", why: "晶石工坊 · 工作台上的译镜" });
  data.progress = { mirror: "sample-00004/sample-00001", lit: "", day: 3, found: ["压花"] };
  data.records[1].previous = data.records[1].published;
  data.records[1].published = null;
  const raw = JSON.stringify(data);
  assert.deepEqual(parseSave(raw), data);
  for (const breakIt of [
    (d) => (d.format = "v0"),
    (d) => (d.ledger.seed = NaN),
    (d) => (d.records[0].id = '"><img>'),
    (d) => (d.ledger.slots[2].index = 200000),
    (d) => (d.records[1].id = d.records[2].id),
    (d) => (d.records[3].published.zh.tags = Array(32).fill("tag")),
  ]) {
    const unsafe = JSON.parse(raw);
    breakIt(unsafe);
    assert.throws(() => parseSave(JSON.stringify(unsafe)));
  }
  assert.throws(() =>
    generate(samples(2), { ...data.ledger, slots: [data.ledger.slots[0], data.ledger.slots[0]] }),
  );
});
test("batch growth retains edits, withdrawn samples and custom projects", () => {
  const rows = samples(10);
  rows[1].published.zh.title = "My edit";
  rows[2].published = null;
  rows.push({ ...sample(0), id: "my-project", slug: "my-project" });
  const grown = grow(rows, 90);
  assert.equal(grown.length, 101);
  assert.deepEqual(grown.slice(0, rows.length), rows);
  const w = generate(grown);
  assert.equal(w.items.length, 100);
  assert.equal(entry(w, rows[1].id).title, "My edit");
  assert.equal(entry(w, rows[2].id), undefined);
});
test("remote colonies can reconnect after all inner islands are withdrawn", () => {
  const rows = samples(2000);
  const { ledger } = generate(rows);
  for (let seed = 1; seed <= 32; seed++) {
    validateRoutes(generate(rows.slice(1370), { ...ledger, seed }));
  }
});

function play(w, run, action) {
  const id = action || run.current.moment.actions.find((a) => !a.retry)?.id;
  const result = advance(w, run, id);
  assert.ok(result.next, id + " at " + run.current.moment.id);
  return result.next;
}
function finishOpening(w, initial = freshProgress()) {
  let run = voyage(w, initial);
  for (let i = 0; i < 20 && !run.progress.book; i++) run = play(w, run);
  assert.ok(run.progress.book);
  return run;
}
function completeLetter(w, run, pick = "cool") {
  run = play(w, run, "letter");
  run = play(w, run, "accept");
  if (run.current.moment.crossing) run = play(w, run, "collect");
  return play(w, run, pick);
}
test("original ending is migrated lazily, choice survives reload and replay keeps only prizes", () => {
  const rows = samples(10),
    w = generate(rows);
  const final = finishOpening(w).progress;
  const old = { ...freshProgress(), journey: final.journey, found: final.found };
  const run = voyage(w, old);
  assert.equal(run.job.theme, "shop");
  assert.ok(advance(w, run, "accept").retry);
  const shop = completeLetter(w, run);
  assert.equal(old.book, undefined);
  const slot = { ...initial(10), progress: shop.progress };
  const resumed = voyage(w, parseSave(JSON.stringify(slot)).progress);
  assert.equal(resumed.current.island, "seo");
  assert.ok(resumed.current.lit);
  assert.match(resumed.current.moment.words, /蓝棚/);
  assert.equal(resumed.current.visits[0].pick, "cool");
  assert.ok(resumed.progress.found.includes("开店铜钥匙"));
  const fresh = replay(resumed.progress);
  assert.equal(fresh.book, undefined);
  assert.deepEqual(fresh.found, resumed.progress.found);
  assert.equal(voyage(w, fresh).current.island, "home");
  for (const patch of [
    { port: "free-jump" },
    { distance: -1 },
    { visits: [{ ...resumed.current.visits[0], pick: "<script>" }] },
    { pending: { ...resumed.job, step: "crossing", surprise: "script" } },
    { pending: { ...resumed.job, step: "jump" } },
  ]) {
    assert.throws(() => parseProgress({ ...slot.progress, book: { ...slot.progress.book, ...patch } }));
  }
});
test("first delivery stays pinned when new chapters arrive, accepted work cannot be displaced", () => {
  const rows = samples(10),
    w = generate(rows);
  let r = play(w, voyage(w, freshProgress()));
  const extra = sample(13);
  Object.assign(extra.published.zh, {
    category: "@study",
    series: "读研的第一年",
    chapter: 3,
    title: "第三章",
    note: false,
  });
  const grown = generate([...rows, extra], w.ledger);
  assert.equal(voyage(grown, r.progress).current.moment.key, r.current.moment.key);
  r = finishOpening(grown, r.progress);
  assert.equal(r.job.id, extra.id);
  assert.match(r.current.moment.actions[0].label, /新内容/);
  r = play(grown, r, "letter");
  assert.match(r.current.moment.words, /第 3 章/);
  const later = sample(15);
  const expanded = generate([...rows, extra, later], grown.ledger);
  assert.equal(voyage(expanded, r.progress).job.id, extra.id);
  assert.ok(voyage(w, r.progress).interrupted);
  assert.equal(voyage(w, r.progress).current.moment.id, "end");
  assert.equal(voyage(grown, r.progress).current.moment.id, "invite");
  const moved = structuredClone(extra);
  moved.published.zh.category = "@seo";
  assert.ok(voyage(generate([...rows, moved], grown.ledger), r.progress).interrupted);
  r = play(expanded, voyage(expanded, r.progress), "accept");
  if (r.current.moment.crossing) r = play(expanded, r, "collect");
  r = play(expanded, r, "warm");
  assert.equal(r.job.id, later.id);
  assert.ok(!voyage(w, r.progress).current.visits.length);
  extra.published.zh.title = "重命名章节";
  assert.notEqual(voyage(generate([...rows, extra], grown.ledger), r.progress).job.id, extra.id);
});
test("bookshop memories, half crossings and reader-specific draws are stable until arrival", () => {
  const w = generate(samples(10));
  const orders = new Set(),
    crossings = new Set();
  for (let trail = 1; trail <= 24; trail++) {
    let r = finishOpening(w, { ...freshProgress(), trail });
    const first = completeLetter(w, r);
    r = first;
    for (let step = 0; r.job && step < 36; step++) {
      const m = r.current.moment;
      if (m.crossing) {
        crossings.add(m.crossing);
        assert.equal(r.current.distance % 1, 0.5);
        if (m.crossing === "paper") assert.match(m.words, /蓝雨棚/);
        assert.ok(advance(w, r, "accept").retry);
        const same = voyage(w, parseProgress(JSON.parse(JSON.stringify(r.progress))));
        assert.equal(same.current.moment.key, m.key);
        assert.equal(same.current.moment.crossing, m.crossing);
        const next = play(w, same, "collect");
        assert.equal(next.current.distance, r.current.distance + 0.5);
        assert.equal(next.current.moment.id, "task");
      }
      r = play(w, r);
    }
    assert.equal(r.job, undefined);
    assert.equal(r.current.visits.length, 6);
    assert.equal(new Set(r.current.visits.map((v) => v.id)).size, 6);
    assert.equal(first.current.visits.length, 1);
    orders.add(r.current.visits.map((v) => v.id).join("/"));
    assert.equal(voyage(w, r.progress).job, undefined);
    const home = play(w, r, "homecoming");
    assert.equal(home.current.island, "home");
    assert.equal(home.current.moment.key, "festival");
    assert.match(home.current.moment.words, /蓝布/);
    const saved = parseProgress(JSON.parse(JSON.stringify(home.progress)));
    assert.equal(voyage(w, saved).current.moment.actions.length, 0);
    const extra = generate(samples(11), w.ledger);
    const open = voyage(extra, saved);
    assert.equal(open.current.island, "home");
    assert.equal(open.job.id, sample(10).id);
    assert.equal(open.current.moment.actions[0].id, "letter");
  }
  assert.deepEqual([...crossings].sort(), ["meteor", "paper"]);
  assert.ok(orders.size > 1);
});
test("release and retirement trigger once, article edits do not create another event", () => {
  const work = sample(0);
  work.published.status = "Building";
  const w = generate([work]);
  let r = finishOpening(w);
  assert.equal(r.job, undefined);
  for (const status of ["Live", "Archived"]) {
    work.published.status = status;
    const next = generate([work], w.ledger);
    r = voyage(next, r.progress);
    assert.equal(r.job.theme, "press");
    assert.equal(r.job.status, status);
    r = completeLetter(next, r);
    assert.equal(r.job, undefined);
  }
  work.published.status = "Live";
  work.published.name = "新名字";
  const relaunch = voyage(generate([work], w.ledger), r.progress);
  assert.equal(relaunch.job, undefined);
  assert.equal(relaunch.current.visits.length, 2);
  assert.equal(relaunch.progress.found.filter((s) => s === "工坊灯芯").length, 1);
});
test("all nine commissions and every opening have localized labels and valid sources", () => {
  const rows = samples(10);
  const w = generate(rows);
  const types = new Set(["shop"]);
  for (const e of w.items) {
    types.add(themeFor(e));
    for (const theme of themes) {
      const script = commission({ theme }, e, true, true);
      assert.ok(script.warm && script.cool && script.outcome);
      assert.ok(!script.intro.includes("undefined"));
    }
  }
  types.add(themeFor({ ...w.items[0], kind: "post", ability: "留影" }));
  types.add(themeFor({ ...w.items[0], kind: "post", zone: "study", ability: "" }));
  assert.deepEqual([...types].sort(), [...themes].sort());
  for (const set of [rows, [rows[0]], [rows[5]], [rows[6], rows[9]], [rows[0], rows[3]]]) {
    const model = generate(set);
    const english = voyage(model, freshProgress(), true);
    for (const m of english.opening.moments) {
      const localized = translate(m, english.opening, model);
      assert.doesNotMatch(localized.words, /undefined/);
      assert.deepEqual(
        localized.actions.map((a) => a.id),
        m.actions.map((a) => a.id),
      );
    }
  }
});
