import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { testDatabase } from "./postgres-test.mjs";
import { database } from "../src/lib/cms-db.ts";
import { requestCode, verifyCode, reader, readerIdentity, revoke } from "../src/lib/readers.ts";
import { mailSettings, editMail, mailEnabled } from "../src/lib/reader-mail.ts";

const test = await testDatabase();
try {
  const db = await database();
  const email = "lantern@example.test";
  let code = "";
  const capture = async (to, _subject, body) => {
    assert.equal(to, email);
    code = body.match(/\d{6}/)?.[0];
    assert.ok(code?.length === 6);
  };
  const count = async () =>
    Number((await db.query("SELECT count(*) FROM reader_challenges")).rows[0].count);
  const hash = (ticket) => createHash("sha256").update(ticket).digest("hex");
  const failure = (status) => (e) => e.status === status;
  await assert.rejects(
    requestCode(email, "zh", async () => {
      throw Error("failed");
    }),
    failure(503),
  );
  assert.equal(await count(), 0);
  const ticket = await requestCode(email, "zh", capture);
  assert.equal((await db.query("SELECT count(*) FROM readers")).rows[0].count, "0");
  const challenge = (await db.query("SELECT ticket,proof,expires FROM reader_challenges")).rows[0];
  assert.ok(
    challenge.ticket === hash(ticket) &&
      challenge.proof === hash(ticket + "/" + email + "/" + code),
  );
  assert.ok(Math.abs(challenge.expires.getTime() - Date.now() - 600000) < 10000);
  await assert.rejects(verifyCode("another", email, code), failure(400));
  await assert.rejects(verifyCode(ticket, "leaf@example.test", code), failure(400));
  const wrong = code === "000000" ? "000001" : "000000";
  for (let i = 1; i < 5; i++) await assert.rejects(verifyCode(ticket, email, wrong), failure(400));
  await assert.rejects(verifyCode(ticket, email, code), failure(400));
  const expired = await requestCode(email, "en", capture);
  await db.query("UPDATE reader_challenges SET expires=now()-interval '1 second'");
  await assert.rejects(verifyCode(expired, email, code), failure(400));
  const fresh = await requestCode(email, "zh", capture);
  assert.equal(await count(), 1);
  const results = await Promise.allSettled([
    verifyCode(fresh, email, code),
    verifyCode(fresh, email, code),
  ]);
  const ok = results.filter((r) => r.status === "fulfilled");
  assert.equal(ok.length, 1);
  assert.equal(await count(), 0);
  const first = ok[0].value;
  await assert.rejects(verifyCode(fresh, email, code), failure(400));
  const user = await reader(first);
  assert.equal(user.email, "la***@example.test");
  assert.equal(user.subscribed, false);
  await db.query("UPDATE readers SET subscribed=true,topic='SEO' WHERE id=$1", [user.id]);
  const again = await requestCode(email, "en", capture);
  const second = await verifyCode(again, email, code);
  const profile = await reader(second);
  assert.ok(
    profile.id === user.id &&
      profile.locale === "zh" &&
      profile.subscribed &&
      profile.topic === "SEO",
  );
  assert.equal((await readerIdentity(second)).id, user.id);
  await revoke(first);
  assert.equal(await readerIdentity(first), null);
  assert.ok(await reader(second));
  await db.query("UPDATE reader_keys SET expires=now()-interval '1 second'");
  assert.equal(await readerIdentity(second), null);
  console.log(
    "PASS credentials bound to requester and email, failed delivery, 5 errors, expiry, parallel redemption, profile continuity and revocation",
  );

  // Exercise persistence only. No connection or delivery to an external provider.
  for (const k of [
    "SMTP_URL",
    "MAIL_FROM",
    "ACTIFY_MAIL_ENABLED",
    "LAKE_AI_MASTER_KEY",
    "READER_MAIL_MASTER_KEY",
  ])
    delete process.env[k];
  process.env.SITE_ORIGIN = "https://reader.example.test";
  const saved = {
    action: "save",
    version: 0,
    sender: "lantern@qq.com",
    secret: randomBytes(12).toString("hex"),
    enabled: false,
  };
  await assert.rejects(editMail(saved), failure(503));
  const key = randomBytes(32).toString("base64");
  process.env.READER_MAIL_MASTER_KEY = key;
  assert.equal(await mailEnabled(), false);
  await assert.rejects(editMail({ ...saved, sender: "lantern@example.test" }));
  const current = await editMail(saved);
  assert.ok(
    current.stored &&
      current.usable &&
      !current.enabled &&
      !JSON.stringify(current).includes(saved.secret),
  );
  const encrypted = (await db.query("SELECT secret FROM reader_mail")).rows[0].secret;
  assert.ok(
    encrypted && !encrypted.includes(saved.secret) && !JSON.stringify(current).includes(encrypted),
  );
  await assert.rejects(editMail(saved), failure(409));
  const enable = { ...saved, version: current.version, secret: "", enabled: true };
  await assert.rejects(editMail({ ...enable, sender: "leaf@qq.com" }), failure(400));
  const live = await editMail(enable);
  assert.ok(live.enabled && (await mailEnabled()));
  process.env.ACTIFY_MAIL_ENABLED = "0";
  assert.equal(await mailEnabled(), false);
  await assert.rejects(editMail({ ...enable, version: live.version }), failure(403));
  delete process.env.ACTIFY_MAIL_ENABLED;
  process.env.READER_MAIL_MASTER_KEY = randomBytes(32).toString("base64");
  const mismatch = await mailSettings();
  assert.ok(mismatch.stored && !mismatch.usable && !mismatch.enabled);
  delete process.env.READER_MAIL_MASTER_KEY;
  process.env.LAKE_AI_MASTER_KEY = key;
  assert.ok(await mailEnabled());
  await db.query("UPDATE studio_owner SET reader_id=$1,generation=1 WHERE id=1", [user.id]);
  await assert.rejects(editMail({ action: "clear", version: live.version }), failure(409));
  await assert.rejects(
    editMail({ ...enable, version: live.version, enabled: false }),
    failure(409),
  );
  assert.ok(await mailEnabled());
  await db.query("UPDATE studio_owner SET reader_id=null,generation=0 WHERE id=1");
  const clear = await editMail({ action: "clear", version: live.version });
  assert.ok(!clear.stored && !clear.enabled && !clear.sender);
  console.log(
    "PASS encrypted QQ SMTP configuration, key mismatch, conflict, change of sender, disable and clear",
  );
} finally {
  await test.cleanup();
}
