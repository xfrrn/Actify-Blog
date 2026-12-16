import assert from "node:assert/strict";
import { fixture, article, change, sample, settings } from "./lake-ai-fixture.mjs";
import { database } from "../src/lib/cms-db.ts";
import { publishDue } from "../src/lib/cms-store.ts";
import { editStories, desk } from "../src/lib/lake-ai/service.ts";
import { processStory } from "../src/lib/lake-ai/worker.ts";
import { localModel } from "../src/lib/lake-ai/model.ts";
import { blueprint, finishStory } from "../src/lib/lake-ai/blueprint.ts";
import { publishedLake } from "../src/lib/world/published.ts";
import { defaultCategories } from "../src/lib/categories.ts";
import { refreshStories } from "../src/lib/lake-ai/source.ts";
import { fromPublished } from "../src/lib/world/engine.ts";
import { basin, canWalk, launch } from "../src/lib/world/open/geography.ts";
import { begin, decode, encode } from "../src/lib/world/open/save.ts";
import { Lake } from "../src/lib/world/open/simulation.ts";
import { advanceTale, progress, waypoint } from "../src/lib/world/open/legends.ts";
import { inspect } from "../src/lib/world/open/supplies.ts";

// Use the actual public entries and their berths. Only the choice of tool varies.
function playLinkedStories(rows, ref) {
  for (const [tool, site] of [
    ["lens", "ruin"],
    ["compass", "reef"],
    ["lantern", "mist"],
  ]) {
    const b = basin(fromPublished(rows.map((e) => ({ ...e, legend: { ...e.legend, tool } }))));
    let g = new Lake(b, begin(b, 123, Date.now()));
    const sequel = rows.find((e) => e.legend.previous === ref).legend.ref;
    for (const id of [ref, sequel]) {
      const tale = g.legends.get(id);
      const s = g.s;
      assert.equal(advanceTale(g, tale, 0), false);
      s.bag.wood = 1;
      const coins = s.bag.coin;
      for (const n of [0, 1, 2]) {
        const { l, pos } = waypoint(g, tale);
        assert.ok(canWalk(l, pos));
        if (n === 2) assert.equal(l.key, site);
        Object.assign(s, { room: false, sailing: false, port: l.key, at: pos, boat: launch(l) });
        assert.ok(advanceTale(g, tale, n));
        assert.equal(advanceTale(g, tale, n), false);
      }
      assert.equal(s.bag.coin, coins + 3);
      assert.equal(s.bag.wood, 0);
      assert.equal(s.bag.shell || 0, id === sequel ? 1 : 0);
      g = new Lake(b, decode(JSON.parse(encode(s))));
      assert.equal(progress(g.s, tale.story), 3);
      assert.equal(g.s.flags["gift." + tool], 1);
      assert.equal(g.s.mail.errand, undefined);
    }
    const before = g.s.bag.coin;
    assert.ok(inspect(g.s, g.legends.get(ref).entry));
    assert.equal(inspect(g.s, g.legends.get(ref).entry), false);
    assert.equal(g.s.bag.coin, before + (tool === "lens" ? 2 : 1));
    g.arrive(b.lookup.get("life"));
    g.arrive(b.lookup.get("life"));
    assert.equal(g.s.bag.shell, tool === "compass" ? 2 : 1);
  }
  console.log("PASS three tool routes, saved sequel reward, first reading and landing effects");
}

for (const tool of blueprint.shape.tool.options) {
  for (const mark of blueprint.shape.mark.options) {
    const result = finishStory({ ...sample(), tool, mark }, "修复一本旧书");
    for (const lang of ["zh", "en"]) {
      assert.notEqual(result[lang].answer, result[lang].other);
      assert.ok(result[lang].question);
      assert.ok(result[lang].discovery.includes(result[lang].item));
    }
    if (mark === "bell") {
      for (const field of ["discovery", "answer"]) {
        assert.match(result.zh[field], /铜钟/);
        assert.match(result.en[field], /bronze bell/);
      }
      assert.doesNotMatch(result.zh.other, /铜钟/);
      assert.doesNotMatch(result.en.other, /bronze bell/);
    }
  }
}
assert.throws(() => finishStory(sample(), "薄荷叶断成两半"), /Missing source detail/);
const shortened = sample();
shortened.zh.request = "我翻到旧手册，蓝色月亮旁有一条批注被裁掉了。";
shortened.detail = "蓝色月亮旁有一条手写的批注";
assert.ok(finishStory(shortened, "蓝色月亮旁有一条手写的批注。"));
assert.throws(() => finishStory(shortened, "薄荷叶断成两半"), /Missing source detail/);
assert.throws(() => finishStory({ ...sample(), detail: "蓝月" }, "蓝月"), /Missing source detail/);
assert.throws(() => finishStory({ ...sample(), zh: { ...sample().zh, answer: "a" } }, "旧书"));
console.log("PASS source anchoring and 42 bilingual symbol puzzles");
const { key, fake, setup, stop } = await fixture();
try {
  const db = await database();
  const view = () => publishedLake(db);
  const publish = (c) => change(c, "publish", { locale: "zh" });
  const config = async (opts) => {
    const d = await desk();
    await editStories({ action: "configure", settings: { ...d.settings, ...opts }, version: d.version });
  };
  const act = (action, job) => editStories({ action, id: job.id, version: job.version });
  const first = async () => (await desk()).jobs[0];
  const manual = (c) => editStories({ action: "generate", source: c.id, version: c.version });
  const original = await publish(await article("before"));
  assert.equal((await desk()).total, 0);
  await setup();
  assert.ok(!JSON.stringify(await desk()).includes(key));
  const secret = (await db.query("SELECT secret FROM lake_ai_config")).rows[0].secret;
  assert.ok(secret && !secret.includes(key));
  await assert.rejects(setup());
  const post = await article("lens");
  await assert.rejects(manual(post));
  await publish(await article("private", "Hidden post", { hideFromBlog: true }));
  assert.equal((await desk()).total, 0);
  let entry = await publish(post);
  entry = await change(entry, "save", {
    slug: entry.slug,
    data: { zh: { ...entry.data.zh, content: "private-version" } },
  });
  await Promise.all([processStory(), processStory(), processStory()]);
  assert.equal(fake.requests.length, 1);
  assert.ok(fake.requests[0].input.excerpt.includes("松脂"));
  assert.doesNotMatch(JSON.stringify(fake.requests), /private-version|hidden-draft|Hidden post/);
  assert.equal((await desk()).spent, 0.00258);
  const job = await first();
  assert.equal(job.status, "review");
  assert.ok(!(await view()).some((e) => e.legend));
  const { title, npc, request, ending, thread } = job.result.zh;
  const revise = {
    action: "revise",
    locale: "zh",
    version: job.version,
    id: job.id,
    text: { title, npc, request, ending, thread: "船尾还有另一枚印章。" },
  };
  await assert.rejects(editStories({ ...revise, text: { ...revise.text, answer: "改答案" } }));
  await assert.rejects(editStories({ ...revise, text: { ...revise.text, thread: "<script>" } }));
  await editStories(revise);
  await assert.rejects(editStories(revise));
  const revised = await first();
  assert.equal(revised.result.zh.thread, revise.text.thread);
  assert.deepEqual(revised.result.en, job.result.en);
  assert.equal(revised.ref, job.ref);
  assert.equal(revised.status, "review");
  assert.equal(fake.requests.length, 1);
  assert.ok(!(await view()).some((e) => e.legend));
  await act("approve", revised);
  await assert.rejects(editStories({ ...revise, version: (await first()).version }));
  await assert.rejects(act("approve", job));
  const ref = (await view()).find((e) => e.slug === "lens").legend.ref;
  assert.ok(!JSON.stringify(await view()).includes("private-version"));
  await act("withdraw", await first());
  assert.ok(!(await view()).some((e) => e.legend));
  await act("approve", await first());
  await assert.rejects(manual(entry));
  console.log(
    "PASS disabled, credentials, drafts, hidden editions, concurrency, usage, review and withdrawal",
  );
  await config({ review: false });
  await manual(original);
  await processStory();
  assert.equal((await first()).result.previous, ref);
  assert.equal((await first()).status, "live");
  playLinkedStories(await view(), ref);
  entry = await change(entry, "unpublish", { locale: "zh" });
  assert.equal((await view()).length, 1);
  assert.equal((await view())[0].legend.previous, null);
  await change(original, "trash");
  assert.equal((await view()).length, 0);
  const rev = await publish(entry);
  await processStory();
  assert.equal((await first()).status, "live");
  const dedup = await publish(rev);
  assert.equal(await processStory(), false);
  assert.equal(fake.requests.length, 3);
  const updated = await change(dedup, "save", {
    slug: dedup.slug,
    data: { zh: { ...dedup.data.zh, content: "new version" } },
  });
  await publish(updated);
  assert.ok(!(await view())[0].legend);
  await config({ monthly: 0.008 });
  await processStory();
  assert.equal((await first()).status, "budget");
  assert.equal(fake.requests.length, 3);
  await config({ monthly: 1 });
  const beforeRepair = fake.requests.length;
  fake.respond = () => ({ ...sample(), destination: "study" });
  for (let i = 0; i < 3; i++) await processStory();
  assert.equal((await first()).status, "failed");
  await act("retry", await first());
  assert.equal(fake.requests.length, beforeRepair + 3);
  assert.match(fake.requests.at(-1).input.correction.faults.join(""), /制作地点/);
  assert.equal(fake.requests.at(-1).input.correction.draft.zh.item, sample().zh.item);
  fake.respond = () => ({ ...sample(), unexpected: "<script>" });
  for (let i = 0; i < 3; i++) await processStory();
  assert.equal((await first()).status, "failed");
  await act("retry", await first());
  fake.respond = () => null;
  await processStory();
  assert.equal((await first()).status, "failed");
  assert.ok((await desk()).held > 0);
  assert.equal(await processStory(), false);
  console.log("PASS sequel, edits, deduplication, budget stop, invalid output and failed provider");
  await act("retry", await first());
  const bad = () => ({
    ...sample(),
    zh: { ...sample().zh, npc: "客".repeat(45), item: "https://invalid.example" },
  });
  fake.respond = bad;
  const startBill = await desk();
  await Promise.all([processStory(), processStory()]);
  const fix = await first();
  assert.equal(fix.status, "queued");
  assert.equal(fix.repair.round, 1);
  assert.equal(fix.repair.draft.zh.item, "");
  assert.match(fix.repair.faults.join(""), /中文 · 居民姓名超过 32/);
  assert.doesNotMatch(JSON.stringify(fix), /invalid.example/);
  fake.respond = () => sample();
  await processStory();
  assert.equal((await first()).status, "live");
  assert.equal((await first()).repair, null);
  assert.ok(Math.abs((await desk()).spent - startBill.spent - 0.00516) < 1e-8);
  assert.equal(fake.requests.at(-1).input.correction.draft.zh.item, "");
  assert.equal(await processStory(), false);
  await act("withdraw", await first());
  await act("reject", await first());
  await act("retry", await first());
  fake.respond = bad;
  for (let i = 0; i < 3; i++) await processStory();
  const failed = await first();
  assert.equal(failed.status, "failed");
  assert.equal(failed.repair.round, 3);
  assert.equal(failed.result, null);
  assert.equal(await processStory(), false);
  assert.ok(!(await view())[0].legend);
  const count = fake.requests.length;
  const repair = { action: "repair", id: failed.id, version: failed.version, draft: sample() };
  await assert.rejects(editStories({ ...repair, draft: bad() }), /居民姓名/);
  await assert.rejects(
    editStories({ ...repair, draft: { ...sample(), destination: "study" } }),
    /制作地点/,
  );
  await editStories(repair);
  await assert.rejects(editStories(repair));
  assert.equal((await first()).status, "review");
  assert.equal((await first()).result.zh.item, sample().zh.item);
  assert.equal(fake.requests.length, count);
  assert.ok(!(await view())[0].legend);
  await act("reject", await first());
  await act("retry", await first());
  fake.respond = () => ({ ...sample(), zh: { ...sample().zh, npc: key } });
  await processStory();
  assert.equal((await first()).status, "failed");
  assert.ok(!JSON.stringify(await desk()).includes(key));
  assert.equal(await processStory(), false);
  await act("retry", await first());
  fake.respond = bad;
  await processStory();
  await config({ monthly: 2 });
  assert.equal(await processStory(), false);
  assert.equal((await first()).status, "failed");
  assert.match((await first()).message, /设置已变化/);
  await act("retry", await first());
  await processStory();
  const size = fake.requests.length;
  await db.query("INSERT INTO lake_ai_usage(month,reserved,cost) VALUES($1,2000000,2000000)", [
    (await desk()).month,
  ]);
  assert.equal(await processStory(), false);
  assert.equal(fake.requests.length, size);
  assert.match((await first()).message, /预算不足/);
  assert.ok((await first()).repair.draft);
  await config({ monthly: 5 });
  await act("retry", await first());
  fake.raw = '{"zh":';
  await processStory();
  const incomplete = await first();
  assert.equal(incomplete.status, "queued");
  assert.equal(incomplete.repair.draft, null);
  assert.match(incomplete.repair.faults[0], /JSON/);
  delete fake.raw;
  fake.omitUsage = true;
  const held = (await desk()).held;
  await processStory();
  assert.equal((await first()).status, "failed");
  assert.ok((await desk()).held > held);
  assert.match((await first()).message, /缺少用量/);
  assert.equal(await processStory(), false);
  delete fake.omitUsage;
  await act("retry", await first());
  fake.raw = "```json\n" + JSON.stringify(sample()) + "\n```";
  await processStory();
  assert.equal((await first()).status, "live");
  delete fake.raw;
  await act("withdraw", await first());
  await act("reject", await first());
  console.log("PASS truncated JSON, missing usage halts retries, fenced valid result");
  console.log(
    "PASS targeted retries, cap, per-attempt billing, safe draft, stale edits, forced review and budget/config stops",
  );
  const due = await article("due");
  await change(due, "schedule", { locale: "zh", due: new Date(Date.now() + 600000).toISOString() });
  assert.equal(await processStory(), false);
  await db.query("UPDATE schedule SET due=now()-interval '1 second'");
  assert.equal(await publishDue(), 1);
  const lock = Promise.withResolvers(),
    done = Promise.withResolvers();
  fake.respond = async () => {
    lock.resolve();
    await done.promise;
    return sample();
  };
  const flight = processStory();
  await lock.promise;
  await db.query("INSERT INTO site_config(id,version,settings) VALUES(1,1,$1)", [
    { categories: defaultCategories.map((c) => ({ ...c, visible: false })) },
  ]);
  await refreshStories(db);
  done.resolve();
  await flight;
  assert.equal((await view()).length, 0);
  assert.equal((await desk()).jobs.filter((j) => j.current).length, 0);
  await db.query("UPDATE site_config SET settings='{}'");
  await refreshStories(db);
  assert.ok(!(await view()).some((e) => e.legend));
  const cfg = await desk();
  await assert.rejects(
    editStories({
      action: "configure",
      settings: { ...settings, provider: "deepseek" },
      version: cfg.version,
    }),
  );
  console.log("PASS scheduling, hide while in flight, budget held, provider-bound keys");
  await config({ auto: false, review: true });
  const one = await publish(await article("opt-in"));
  const two = await publish(await article("opt-in-too"));
  assert.equal(await processStory(), false);
  const before = fake.requests.length;
  await Promise.all([manual(one), manual(two)]);
  fake.respond = () => sample();
  await Promise.all([processStory(), processStory()]);
  await processStory();
  assert.equal(fake.requests.length, before + 2);
  assert.equal((await desk()).jobs.filter((j) => j.status === "review" && j.current).length, 2);
  assert.ok(!(await view()).some((e) => e.legend));
  console.log("PASS manual mode and review for two independent submissions");
  await assert.rejects(config({ monthly: 0, input: 0, output: 0 }));
  process.env.LAKE_AI_LOCAL_MODEL = "test-gguf";
  const base = process.env.LAKE_AI_BASE_URL;
  process.env.LAKE_AI_BASE_URL = "https://example.invalid/v1";
  assert.equal(localModel(), "", "No free mode for an HTTPS provider");
  process.env.LAKE_AI_BASE_URL = base;
  assert.equal(localModel(), "test-gguf");
  const prefs = { auto: true, review: true, model: "test-gguf", input: 0, output: 0, monthly: 0 };
  await assert.rejects(config({ ...prefs, review: false }));
  await assert.rejects(config({ ...prefs, model: "different" }));
  await config(prefs);
  fake.respond = ({ prior }) => sample(prior[0]?.ref);
  const prev = (await desk()).spent;
  await publish(await article("offline"));
  await processStory();
  const local = await desk();
  assert.equal(local.localRequests, 1);
  assert.equal(local.spent, prev);
  assert.equal(local.jobs[0].status, "review");
  const req = fake.requests.at(-1);
  const schema = req.body.response_format.json_schema.schema.properties;
  assert.ok(!schema.destination.enum.includes(req.input.origin));
  assert.deepEqual(schema.previous.enum, [null]);
  assert.equal(schema.zh.properties.npc.type, "string");
  assert.equal(schema.zh.properties.npc.maxLength, undefined);
  await act("approve", local.jobs[0]);
  await publish(await article("offline-next"));
  await processStory();
  assert.deepEqual(
    fake.requests.at(-1).body.response_format.json_schema.schema.properties.previous.enum,
    [null, local.jobs[0].ref],
  );
  assert.equal((await first()).result.previous, local.jobs[0].ref);
  await publish(await article("new-arc", "修补旧书的那天", { series: "装帧笔记", chapter: 1 }));
  await processStory();
  const start = await first();
  await act("approve", start);
  fake.respond = ({ prior }) => ({
    ...sample(prior[0]?.ref),
    tool: prior[0]?.sameSeries ? "compass" : "lens",
  });
  await publish(await article("next-chapter", "修补旧书的第二天", { series: "装帧笔记", chapter: 2 }));
  await processStory();
  const recent = fake.requests.at(-1);
  assert.deepEqual(recent.body.response_format.json_schema.schema.properties.previous.enum, [start.ref]);
  assert.equal(recent.input.prior[0].sameSeries, true);
  assert.equal((await first()).result.tool, "compass");
  assert.deepEqual(recent.body.response_format.json_schema.schema.properties.tool.enum, [
    "compass",
    "lantern",
  ]);
  assert.equal((await first()).result.previous, start.ref);
  await publish(await article("unrelated", "新海岸的旧书", { category: "@life", tags: ["水獭"] }));
  await processStory();
  assert.deepEqual(fake.requests.at(-1).input.prior, []);
  assert.equal((await first()).result.previous, null);
  const requests = fake.requests.length;
  await publish(await article("lost-local-model"));
  delete process.env.LAKE_AI_LOCAL_MODEL;
  assert.equal(await processStory(), false);
  assert.equal((await first()).status, "failed");
  assert.equal(fake.requests.length, requests);
  console.log(
    "PASS local-only model lock, mandatory review, zero price, bounded grammar and fail-closed mode",
  );
} finally {
  await stop();
}
