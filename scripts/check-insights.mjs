import assert from "node:assert/strict";
import { testDatabase } from "./postgres-test.mjs";
import { database } from "../src/lib/cms-db.ts";
import { insights, periodFor } from "../src/lib/insights.ts";
import { issueLogin, redeem, requestCode, verifyCode } from "../src/lib/readers.ts";

const test = await testDatabase();
try {
  const db = await database();
  assert.equal(periodFor("7"), 7);
  for (const day of [undefined, ["90"], "-1", "999"]) assert.equal(periodFor(day), 28);
  const empty = await insights(90);
  assert.equal(empty.days.length, 180);
  assert.ok(empty.days.every((d) => d.reads === 0 && d.readers === 0));
  assert.deepEqual(empty.top, []);
  await db.query(`
 INSERT INTO content(id,slug,kind,updated_at,data,published) VALUES
 ('a','same','posts','now','{"title":"private"}','{"zh":{"title":"Article","tags":[]},"en":{"title":"Duplicate"}}'),
 ('b','same','projects','now','{}','{"name":"Tool"}'),
 ('c','daily','posts','now','{}','{"en":{"title":"Note","tags":["Notes"]}}'),
 ('d','removed','posts','now','{"title":"private"}',null);
 INSERT INTO article_stats SELECT id, (now() AT TIME ZONE 'Asia/Shanghai')::date-offset_days,action,n FROM
 (VALUES ('a',0,'read',20),('b',0,'read',9),('a',0,'project',4),('c',0,'read',3),('d',0,'read',1),
 ('a',1,'helpful',2),('a',7,'read',10),('b',13,'read',5),('a',14,'read',500),('a',-1,'read',20)) s(id,offset_days,action,n);
 INSERT INTO comments (id,content_id,locale,author,body,status,by_owner,parent) VALUES
 (1,'a','zh','Guest','secret message','published',false,NULL),
 (2,'a','zh','Guest','x','published',false,1),(3,'a','zh','Owner','x','published',true,1),
 (4,'a','zh','Guest','x','pending',false,NULL),(5,'a','zh','Guest','x','hidden',false,NULL),
 (6,'a','zh','Guest','x','published',false,5),(7,'c','en','Guest','x','reported',false,NULL);
 INSERT INTO readers(email,locale,subscribed) VALUES ('old@example.test','zh',true);
 INSERT INTO bookmarks SELECT id,'same' FROM readers;
 `);
  const login = async (email) => {
    let code;
    const ticket = await requestCode(email, "zh", async (_to, _subject, body) => {
      code = body.match(/\d{6}/)?.[0];
    });
    await verifyCode(ticket, email, code);
  };
  await login("old@example.test");
  await login("fresh@example.test");
  await login("fresh@example.test");
  let token;
  await issueLogin("legacy@example.test", "zh", async (_to, _subject, body) => {
    token = body.split("#login=")[1];
  });
  let r = await insights(7);
  assert.equal(r.days.length, 14);
  assert.equal(r.days[13].reads, 24);
  assert.equal(r.days[13].visits, 9);
  assert.equal(r.days[13].jumps, 4);
  assert.equal(r.days[13].comments, 2);
  assert.equal(r.days[13].replies, 1);
  assert.equal(r.days[12].likes, 2);
  assert.equal(r.days[6].reads, 10);
  assert.equal(r.days[0].visits, 5);
  assert.equal(r.days[13].readers, 1);
  assert.deepEqual(r.audience, { total: 2, legacy: 1, subscribed: 1, saved: 1, queue: 2 });
  assert.deepEqual(
    r.top.map((t) => [t.type, t.url, t.views]),
    [
      ["article", "/zh/blog/same", 20],
      ["project", "/projects/same", 9],
      ["note", "/blog/daily", 3],
    ],
  );
  assert.equal(r.top[0].comments, 2);
  assert.doesNotMatch(JSON.stringify(r), /Duplicate|private|secret|@example/);
  await redeem(token);
  await issueLogin("another@example.test", "zh", async () => {});
  await login("another@example.test");
  r = await insights(28);
  assert.equal(r.days.at(-1).readers, 3);
  assert.equal(r.audience.total, 4);
  console.log(
    "PASS analytics: bounded periods, zero days, content IDs, replies, lifecycle, privacy, first verification and existing accounts",
  );
} finally {
  await test.cleanup();
}
