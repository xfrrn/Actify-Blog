import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { testDatabase } from "./postgres-test.mjs";
import { bottleAction as act, moderate, reviewQueue } from "../src/lib/drift/store.ts";
import { database } from "../src/lib/cms-db.ts";
import { bottleDesk, saveRules, testNote } from "../src/lib/drift/rules.ts";
const { cleanup } = await testDatabase();
const box = (view = "sent") => ({ action: "box", view, page: 1 });
const seal = (body = "给下一艘船留一盏灯") => ({
  action: "cast",
  body,
  shore: "study",
  nonce: randomUUID(),
  seal: "moon",
  locale: "zh",
});
const pick = () => ({ action: "pick", shore: "seo", nonce: randomUUID(), locale: "zh" });
const decide = (id, version = 1, status = "live") => moderate({ id, version, status });
const only = async (who, view) => (await act(who, box(view))).items[0];
const reply = (id) => ({
  action: "reply",
  body: "灯已经看到了，谢谢你。",
  id,
  nonce: randomUUID(),
  locale: "zh",
  view: "caught",
  page: 1,
});
const mark = (id, action = "report", view = "caught") => ({ action, id, view, page: 1 });
const conflict = (fn) => assert.rejects(fn, (e) => e.status === 409);
try {
  const a = "first-private-digest",
    b = "second-private-digest",
    c = "third-private-digest";
  const db = await database();
  for (const text of [" ", "a".repeat(181), "abc\u0000"]) {
    await assert.rejects(act(a, seal(text)), { name: "ZodError" });
  }
  const baseline = await bottleDesk();
  const candidate = { version: baseline.version, terms: [...baseline.terms, "港口代购", "港 口.代购"] };
  const block = (fn) => assert.rejects(fn, (e) => e.status === 422);
  await assert.rejects(saveRules({ ...candidate, terms: [] }));
  await assert.rejects(saveRules({ ...candidate, terms: ["...."] }));
  await assert.rejects(saveRules({ ...candidate, terms: Array(301).fill("词语") }));
  const updated = await saveRules(candidate);
  assert.equal(updated.terms.length, baseline.terms.length + 1);
  await conflict(() => saveRules(candidate));
  assert.equal((await testNote({ text: "港。口 代购" })).term, "港口代购");
  assert.ok((await testNote({ text: "港口代购", terms: baseline.terms })).pass);
  assert.equal((await bottleDesk()).stats.blocked, 0);
  const attempts = [
    "你好 https://example.org",
    "hi＠here",
    "电话 １３３ ３３３３ ３３３３",
    "港·口 代\n购",
    "加。微 信吧",
    "ＯＮＬＩＮＥ 🌙 CaSinO",
  ];
  for (const text of attempts) await block(() => act(a, seal(text)));
  assert.equal((await bottleDesk()).stats.blocked, attempts.length);
  assert.equal((await act(a, box())).casts, 3);
  assert.equal((await reviewQueue()).count, 0);
  assert.ok(
    !JSON.stringify((await db.query("SELECT * FROM lake_bottle_hits")).rows).includes("example.org"),
  );
  const cast = seal(),
    { landed: id } = await act(a, cast);
  assert.equal((await act(a, cast)).landed, id);
  assert.equal((await act(a, box())).casts, 2);
  assert.equal((await reviewQueue()).count, 1);
  assert.equal((await reviewQueue()).items[0].ruleVersion, updated.version);
  assert.equal((await bottleDesk()).stats.passed, 1);
  assert.equal((await reviewQueue("pending")).count, 0);
  await conflict(() => decide(id, 2, "hidden"));
  assert.equal((await act(a, pick())).landed, undefined);
  await conflict(() => act(c, reply(id)));
  await conflict(() => act(c, mark(id)));
  await conflict(() => act(c, mark(id, "withdraw")));
  const p = pick();
  const twins = await Promise.all([act(b, p), act(b, p)]);
  for (const catchBook of twins) {
    assert.equal(catchBook.landed, id);
    assert.equal(catchBook.picks, 4);
    assert.equal(catchBook.items[0].body, cast.body);
    assert.ok(!JSON.stringify(catchBook).includes(a));
  }
  assert.equal((await act(b, pick())).landed, undefined);
  assert.equal((await act(c, pick())).landed, id);
  const ans = reply(id);
  await block(() => act(b, { ...ans, body: "港口 代购" }));
  assert.equal((await only(a)).replies.length, 0);
  assert.equal((await only(b, "caught")).replies.length, 0);
  await act(b, ans);
  const message = (await only(b, "caught")).replies[0];
  assert.equal(message.status, "live");
  const summary = await bottleDesk();
  assert.equal(summary.stats.passed, 2);
  assert.equal(summary.stats.hits.find((h) => h.term === "港口代购").replies, 1);
  await saveRules({ version: updated.version, terms: [...baseline.terms, "灯已经看到"] });
  await act(b, ans);
  assert.equal((await bottleDesk()).stats.passed, 2);
  assert.equal((await reviewQueue()).items[0].original, cast.body);
  assert.equal((await only(a)).replies[0].body, ans.body);
  assert.equal((await only(c, "caught")).replies.length, 0);
  assert.equal((await act(a, box())).answers, 1);
  await conflict(() => act(c, mark(message.id)));
  await conflict(() => act(b, reply(id)));
  await act(a, mark(message.id, "report", "sent"));
  assert.equal((await only(a)).replies.length, 0);
  assert.equal((await reviewQueue("reported")).count, 1);
  await decide(message.id, 2);
  await conflict(() => act(a, mark(message.id, "report", "sent")));
  await act(c, mark(id));
  assert.equal((await only(b, "caught")).body, "");
  assert.equal(await only(c, "caught"), undefined);
  await act(b, mark(message.id, "withdraw"));
  await conflict(() => decide(message.id, 5));
  await decide(id, 2);
  assert.equal((await only(a)).replies.length, 0);
  await act(a, mark(id, "withdraw", "sent"));
  assert.equal(await only(b, "caught"), undefined);
  assert.equal((await only(a)).body, "");
  await conflict(() => decide(id, 5));
  assert.ok(!JSON.stringify(await act(a, box())).includes(cast.body));
  console.log(
    "PASS keyword matching, stats, immediate delivery, retry without quota loss, private replies, replay, reports and recall",
  );
  const gift = (await act(a, seal("半夜听见了远灯港的钟声"))).landed;
  await db.query("UPDATE lake_letters SET status='pending',rule_version=NULL WHERE id=$1", [gift]);
  assert.equal((await reviewQueue("pending")).count, 1);
  assert.equal((await act(b, pick())).landed, undefined);
  await decide(gift);
  const users = Array.from({ length: 14 }, () => randomUUID());
  await Promise.all(users.map((k) => act(k, pick())));
  for (const k of users) await act(k, pick());
  const readers = (await db.query("SELECT catcher FROM lake_catches WHERE letter=$1", [gift])).rows;
  assert.equal(readers.length, 5);
  assert.equal((await only(a)).journey.length, 5);
  await act(a, seal("第三封手稿"));
  await assert.rejects(act(a, seal()), (e) => e.status === 429);
  await db.query("UPDATE lake_letters SET created=now()-interval '25 hours' WHERE owner=$1", [a]);
  assert.equal((await act(a, box())).casts, 3);
  for (let i = 0; i < 7; i++) await act(randomUUID(), seal("第 " + i + " 夜"));
  await saveRules({ version: (await bottleDesk()).version, terms: baseline.terms });
  const v = randomUUID();
  await Promise.all(Array.from({ length: 5 }, () => act(v, pick())));
  assert.equal((await act(v, box("caught"))).items.length, 5);
  await assert.rejects(act(v, pick()), (e) => e.status === 429);
  await db.query("UPDATE lake_catches SET created=now()-interval '25 hours' WHERE catcher=$1", [v]);
  await act(v, pick());
  await act(v, pick());
  const page2 = await act(v, { ...box("caught"), page: 2 });
  assert.equal(page2.items.length, 1);
  assert.equal((await act(v, box("caught"))).more, true);
  console.log("PASS five distinct travelers, simultaneous attempts, rolling allowances and pagination");
  const guest = "guest:" + randomUUID(),
    account = "reader:" + randomUUID();
  await assert.rejects(act(guest, seal()), (e) => e.status === 401);
  await assert.rejects(act(guest, box()), (e) => e.status === 401);
  const found = (await act(guest, pick())).landed;
  assert.ok(found);
  const adopt = { action: "adopt", id: found };
  await assert.rejects(act(guest, reply(found)), (e) => e.status === 401);
  await conflict(() => act(account, adopt, "guest:" + randomUUID()));
  // Keep the original catch time when moving an old letter into a busy account.
  await db.query("UPDATE lake_catches SET created=now()-interval '3 days' WHERE catcher=$1", [guest]);
  await db.query(
    "UPDATE lake_catches SET catcher=$1,created=now()-interval '2 days' WHERE catcher=$2 AND letter<>$3",
    [account, v, found],
  );
  const moved = await act(account, adopt, guest);
  assert.equal(moved.page, 2);
  assert.ok(moved.items.some((m) => m.id === found));
  assert.equal((await act(guest, box("caught"))).items.length, 0);
  assert.equal((await act(account, adopt, guest)).page, 2);
  await conflict(() => act("reader:" + randomUUID(), adopt, guest));
  await act(account, { ...reply(found), page: 2 });
  await conflict(() => act(account, reply(found)));
  console.log("PASS guest restrictions, selected letter only, correct journal page, reply after login");
} finally {
  await cleanup();
}
