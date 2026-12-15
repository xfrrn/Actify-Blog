import assert from "node:assert/strict";
import { fixture, article, change } from "./lake-ai-fixture.mjs";
import { database } from "../src/lib/cms-db.ts";
import { createContent } from "../src/lib/cms-store.ts";
import { emptyProject } from "../src/lib/cms-types.ts";
import { impact } from "../src/lib/world/impact.ts";
import { fromPublished } from "../src/lib/world/engine.ts";
import { initLake, publishedLake } from "../src/lib/world/published.ts";
import { basin, add, canWalk } from "../src/lib/world/open/geography.ts";
import { hallSite } from "../src/lib/world/open/growth.ts";
import { Lake } from "../src/lib/world/open/simulation.ts";
import { begin, encode, decode } from "../src/lib/world/open/save.ts";
import {
  atEntry,
  help,
  beginRelay,
  deliver,
  collect,
  carrying,
  destination,
  location,
  stamp,
} from "../src/lib/world/open/neighbors.ts";
import { processStory } from "../src/lib/lake-ai/worker.ts";
import { desk, editStories } from "../src/lib/lake-ai/service.ts";

const { setup, stop, fake } = await fixture();
const publish = (c) => change(c, "publish", c.kind === "posts" ? { locale: "zh" } : {});
const form = (c) => ({
  kind: c.kind,
  id: c.id,
  version: c.version,
  slug: c.slug,
  ...(c.kind === "posts" ? { locale: "zh", draft: c.data.zh } : { draft: c.data }),
});
const see = (c) => impact(form(c));
const current = (c) => impact({ kind: "current", id: c.id });
const saveProject = (c, status) => change(c, "save", { slug: c.slug, data: { ...c.data, status } });
const series = "借书人手记";
try {
  const db = await database();
  const world = async () => basin(fromPublished(await publishedLake(db)));
  const counts = async () =>
    (
      await db.query(
        "SELECT (SELECT count(*) FROM lake_berths) AS berths,(SELECT count(*) FROM lake_stories) AS jobs,(SELECT count(*) FROM lake_ai_usage) AS usage, sum(version) AS versions FROM content",
      )
    ).rows[0];
  const source = await article("library", "借书人的第一卷", { series, chapter: 1, project: "glass" });
  const first = await see(source);
  assert.equal(first.end.island, "藏书林");
  assert.equal(first.start, null);
  assert.equal(first.end.position, 1);
  assert.equal((await counts()).berths, "0");
  assert.equal((await publishedLake(db)).length, 0);
  await assert.rejects(
    () => impact({ ...form(source), version: 102 }),
    (e) => e.status === 409,
  );
  let p = await publish(source);
  assert.deepEqual((await current(p)).end, first.end);
  const hidden = await impact({ ...form(p), draft: { ...p.data.zh, hideFromBlog: true } });
  assert.equal(hidden.end, null);
  const en = await impact({
    ...form(p),
    locale: "en",
    draft: { ...p.data.zh, title: "New English", category: "@seo" },
  });
  assert.deepEqual(en.end, first.end);
  const moved = await impact({ ...form(p), draft: { ...p.data.zh, category: "@startup", note: true } });
  assert.equal(moved.end.label, "花笺");
  assert.equal(moved.end.island, "风帆集市");
  const s2 = await publish(await article("library-2", "还书之夜", { series, chapter: 2 }));
  const s3 = await article("library-3", "初次点灯", { series, chapter: 3 });
  const future = await see(s3);
  assert.equal(future.end.series.stage, "装订铺");
  assert.equal(future.end.phase, "村落");
  assert.equal(future.end.series.supply, "热果茶 × 1");
  assert.deepEqual((await current(await publish(s3))).end, future.end);
  await publish(await article("library-4", "林间的脚印", { series, chapter: 4 }));
  await publish(await article("library-5", "夜间的借书人", { series, chapter: 5 }));
  assert.equal((await current(p)).end.series.stage, "装订铺 · 灯会");
  console.log(
    "PASS read-only impact, conflicts, bilingual and hidden projections, notes and series growth",
  );
  let project = await change(await createContent("projects"), "save", {
    slug: "glass",
    data: {
      ...emptyProject(),
      status: "Live",
      name: "旧书翻译工具",
      description: { zh: "译文", en: "Read" },
      technologies: ["Starlight"],
    },
  });
  const w1 = await see(project);
  assert.equal(w1.end.yield, "热果茶");
  assert.equal(w1.connections[0].name, "小禾");
  project = await publish(project);
  assert.deepEqual((await current(project)).end, w1.end);
  const tagged = await publish(
    await article("celestial", "望星", { category: "@ai", tags: ["starlight"] }),
  );
  assert.ok((await current(tagged)).connections.some((r) => r.why === "共同标签"));
  const next = await publish(
    await article("shore", "远航篇", { category: "@seo", series, chapter: 6 }),
  );
  assert.ok((await current(next)).connections.some((r) => r.why === "同一系列"));
  const b = await world(),
    s = begin(b, 4, 1000),
    g = new Lake(b, s);
  const a = g.growth.items.get("post-library"),
    z = g.growth.items.get("work-glass");
  const r = g.growth.links.get(a.id).find((r) => r.via === "project");
  function reach(game, e) {
    const { l, pos } = location(game, e);
    game.s.port = l.key;
    game.s.at = pos;
    game.s.room = game.s.sailing = false;
    assert.ok(atEntry(game, e));
  }
  assert.equal(beginRelay(g, r, a), false);
  assert.equal(help(g, a), false);
  assert.equal(collect(g, z), false);
  reach(g, a);
  s.bag.wood = 1;
  assert.ok(help(g, a));
  assert.equal(help(g, a), false);
  assert.equal(s.bag.wood, 0);
  s.at = add(g.land, hallSite);
  assert.ok(canWalk(g.land, s.at));
  assert.ok(g.targets().some((t) => t.id === "hall"));
  assert.ok(collect(g, a, true));
  assert.equal(s.bag.tea, 2);
  assert.equal(collect(g, a, true), false);
  reach(g, g.growth.items.get("post-library-2"));
  assert.equal(collect(g, g.growth.items.get("post-library-2"), true), false);
  reach(g, a);
  assert.ok(beginRelay(g, r, a));
  assert.equal(destination(g), z);
  assert.equal(deliver(g, z), false);
  const inTransit = encode(s),
    g2 = new Lake(b, decode(JSON.parse(inTransit)));
  assert.equal(carrying(g2).to, z);
  reach(g2, z);
  assert.ok(deliver(g2, z));
  assert.equal(deliver(g2, z), false);
  assert.equal(g2.s.flags[stamp(r)], 1);
  assert.ok(collect(g2, z));
  assert.equal(collect(g2, z), false);
  g2.elapse(601);
  reach(g2, z);
  assert.ok(collect(g2, z));
  console.log(
    "PASS linked residents, proximity, one-time rewards, daily stock, save/resume and delivery",
  );
  project = await saveProject(project, "Archived");
  const close = await see(project);
  assert.equal(close.end.store.workshop, "shut");
  assert.equal(close.end.yield, null);
  assert.equal(close.count, 0);
  assert.equal((await current(project)).end.store.status, "Live");
  project = await publish(project);
  const abandoned = await world(),
    retired = new Lake(abandoned, decode(JSON.parse(inTransit)));
  assert.equal(retired.s.mail.relay, undefined);
  assert.equal(retired.s.mail.find, undefined);
  const ruins = retired.growth.items.get(z.id);
  reach(retired, ruins);
  assert.equal(collect(retired, ruins), false);
  for (const [hours, stage] of [
    [25, "ivy"],
    [169, "ruin"],
  ]) {
    await db.query(
      "UPDATE lake_berths SET closed_at=now()-$2::int * interval '1 hour' WHERE content_id=$1",
      [project.id, hours],
    );
    project = await publish(project);
    assert.equal((await current(project)).end.store.workshop, stage);
  }
  project = await saveProject(project, "Live");
  const relit = await see(project);
  assert.equal(relit.end.store.workshop, "relit");
  assert.equal(relit.end.position, w1.end.position);
  project = await publish(project);
  assert.deepEqual((await current(project)).end, relit.end);
  const restored = new Lake(await world(), decode(JSON.parse(encode(g2.s))));
  const live = restored.growth.items.get(z.id);
  reach(restored, live);
  assert.equal(collect(restored, live), false);
  const session = await db.connect();
  try {
    await session.query("BEGIN");
    await session.query("ALTER TABLE lake_berths DROP COLUMN closed_at,DROP COLUMN reopened");
    await initLake(session);
    await initLake(session);
    assert.equal((await publishedLake(session)).length, b.world.items.length);
  } finally {
    await session.query("ROLLBACK");
    session.release();
  }
  console.log(
    "PASS archived / ivy / ruins / reopened, unchanged berth, no double stock on restart, migration",
  );
  const dropped = await change(s2, "unpublish", { locale: "zh" });
  const newcomer = await article("library-7", "新卷", { series, chapter: 7 });
  assert.equal((await see(newcomer)).end.position, 6);
  assert.equal((await see(dropped)).end.position, 2);
  assert.ok(!JSON.stringify(await current(p)).includes("hidden-draft"));
  await setup();
  const ai = await article("story-1", "旧书的来信", { series: "旧书" });
  const pre = await counts();
  const planned = await see(ai);
  assert.ok(planned.story.includes("人工审核"));
  assert.deepEqual(await counts(), pre);
  assert.equal(fake.requests.length, 0);
  const a1 = await publish(ai);
  await processStory();
  const job = (await desk()).jobs[0];
  assert.equal(job.status, "review");
  assert.ok((await current(a1)).story.includes("待审核"));
  await editStories({ action: "approve", id: job.id, version: job.version });
  const ai2 = await article("story-2", "旧书的后续", { series: "旧书" });
  const futureStory = await see(ai2);
  assert.ok(futureStory.prior[0].includes(job.title));
  assert.ok((await current(a1)).story.includes("已入湖"));
  assert.equal(fake.requests.length, 1);
  console.log(
    "PASS reserved gaps, story review, predecessor projection, no model or writes during preview",
  );
} finally {
  await stop();
}
