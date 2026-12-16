import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { database, closeDatabase } from "../src/lib/cms-db.ts";
import { createContent, updateContent, lockMediaReferences } from "../src/lib/cms-store.ts";
import { emptyTranslation } from "../src/lib/cms-types.ts";
import { uploadImage, listMedia, deleteMedia } from "../src/lib/media.ts";
import { mediaStorage } from "../src/lib/r2.ts";
import { createBackup, restoreBackup } from "./admin.mjs";
import { testDatabase } from "./postgres-test.mjs";

const testDb = await testDatabase();
const root = await mkdtemp(join(tmpdir(), "actify-r2-test-"));
process.env.DATA_DIR = join(root, "data");
process.env.MEDIA_STORAGE = "r2";
process.env.R2_ENDPOINT = "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com";
process.env.R2_BUCKET = "test-media";
process.env.R2_PUBLIC_URL = "https://images.example.com";
process.env.R2_ACCESS_KEY_ID = "test-access-key";
process.env.R2_SECRET_ACCESS_KEY = "test-secret-key";
const originalFetch = globalThis.fetch;
const objects = new Map();
let failure = 0, calls = 0, duringBackup;
globalThis.fetch = async (request, init) => {
  calls++;
  assert.equal(init.redirect, "error");
  const url = new URL(request.url);
  assert.equal(url.origin, process.env.R2_ENDPOINT);
  assert.match(url.pathname, /^\/test-media\/media\/[a-f0-9-]{36}\.png$/);
  assert.match(request.headers.get("authorization"), /^AWS4-HMAC-SHA256 Credential=test-access-key\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=.+, Signature=[a-f0-9]{64}$/);
  assert.ok(request.headers.has("x-amz-date"));
  if (failure) return new Response("upstream failure", { status: failure });
  if (request.method === "DELETE") {
    objects.delete(url.pathname);
    return new Response(null, { status: 204 });
  }
  if (request.method === "PUT") {
    assert.equal(request.headers.get("content-type"), "image/png");
    assert.match(request.headers.get("cache-control"), /immutable/);
    assert.equal(request.headers.get("if-none-match"), "*");
    if (objects.has(url.pathname)) return new Response(null, { status: 412 });
    const bytes = Buffer.from(await request.arrayBuffer());
    assert.equal(request.headers.get("content-length"), String(bytes.byteLength));
    objects.set(url.pathname, bytes);
    return new Response(null, { status: 200 });
  }
  assert.equal(request.method, "GET");
  if (duringBackup) await duringBackup();
  return objects.has(url.pathname) ? new Response(objects.get(url.pathname)) : new Response(null, { status: 404 });
};

try {
  // Existing local assets remain usable alongside newly uploaded R2 objects.
  await mkdir(join(process.env.DATA_DIR, "uploads"), { recursive: true });
  const png = await sharp({ create: { width: 8, height: 6, channels: 3, background: "white" } }).png().toBuffer();
  const oldFilename = "11111111-1111-4111-8111-111111111111.png";
  await writeFile(join(process.env.DATA_DIR, "uploads", oldFilename), png);
  await (await database()).query("INSERT INTO media(id,filename,name,mime,size,width,height,created_at) VALUES ('legacy',$1,'legacy.png','image/png',$2,8,6,$3)", [oldFilename, png.length, new Date().toISOString()]);
  assert.equal((await listMedia()).items[0].storage, "local");
  assert.equal((await listMedia()).items[0].url, `/media/${oldFilename}`);

  const media = await uploadImage(png, "new.png", "image/png");
  assert.equal(media.storage, "r2");
  assert.equal(media.url, `https://images.example.com/media/${media.filename}`);
  assert.equal((await listMedia()).items.find((item) => item.id === media.id).url, media.url);
  assert.ok(objects.has(`/test-media/media/${media.filename}`));
  await assert.rejects(readFile(join(process.env.DATA_DIR, "uploads", media.filename)), { code: "ENOENT" });
  const beforeInvalid = calls;
  await assert.rejects(uploadImage(Buffer.from("<svg/>"), "fake.png", "image/png"));
  assert.equal(calls, beforeInvalid, "Invalid images never reach R2");

  failure = 403;
  await assert.rejects(uploadImage(png, "denied.png", "image/png"), /403/);
  assert.equal((await listMedia()).total, 2, "Failed R2 uploads do not create phantom media records");
  failure = 0;
  const secret = process.env.R2_SECRET_ACCESS_KEY;
  delete process.env.R2_SECRET_ACCESS_KEY;
  await assert.rejects(uploadImage(png, "missing-config.png", "image/png"), /配置/);
  process.env.R2_SECRET_ACCESS_KEY = secret;
  delete process.env.MEDIA_STORAGE;
  assert.equal(mediaStorage(), "r2", "Partial R2 setup never silently falls back to disk");

  const backup = await createBackup(join(root, "backup"));
  assert.equal((await readdir(join(backup, "uploads"))).length, 2);
  assert.deepEqual(await readFile(join(backup, "uploads", media.filename)), objects.get(`/test-media/media/${media.filename}`));
  assert.ok(!JSON.stringify(await listMedia()).includes(secret), "Credentials never appear in media responses");
  await testDb.next();
  await restoreBackup(backup, join(root, "restored-existing"));
  objects.clear();
  await testDb.next();
  await restoreBackup(backup, join(root, "restored-missing"));
  assert.deepEqual(objects.get(`/test-media/media/${media.filename}`), await readFile(join(backup, "uploads", media.filename)));
  await closeDatabase(); process.env.DATA_DIR = join(root, "restored-missing");
  assert.equal((await listMedia()).total, 2);
  assert.equal((await listMedia()).items.find((item) => item.id === media.id).url, media.url);
  assert.ok((await readFile(join(process.env.DATA_DIR, "uploads", oldFilename))).length);
  objects.set(`/test-media/media/${media.filename}`, Buffer.from("different"));
  await testDb.next();
  await assert.rejects(restoreBackup(backup, join(root, "conflict")), /未覆盖/);
  assert.equal(objects.get(`/test-media/media/${media.filename}`).toString(), "different");
  assert.equal((await (await database()).query("SELECT count(*)::int AS n FROM media")).rows[0].n, 0, "Failed restore must not import the database");
  delete process.env.DATA_DIR;
  process.env.NODE_ENV = "production";
  const r2Only = await uploadImage(png, "r2-only.png", "image/png");
  assert.equal(r2Only.storage, "r2");
  let backupGuardChecked = false;
  duringBackup = async () => {
    await assert.rejects(deleteMedia(r2Only.id), /正在备份/);
    backupGuardChecked = true;
  };
  const r2OnlyBackup = await createBackup(join(root, "r2-only-backup"));
  duringBackup = undefined;
  assert.equal(backupGuardChecked, true);
  assert.deepEqual(await readFile(join(r2OnlyBackup, "uploads", r2Only.filename)), objects.get(`/test-media/media/${r2Only.filename}`), "Production R2 upload and backup work without DATA_DIR");
  const pool = await database();
  const key = "/test-media/media/" + r2Only.filename;
  const noDelete = calls;
  const asset = async () => (await listMedia()).items.find(item => item.id === r2Only.id);
  const protectedBy = async (source) => {
    assert.ok((await asset()).sources.includes(source), source);
    assert.equal((await listMedia(1, "", true)).total, 0);
    await assert.rejects(deleteMedia(r2Only.id), { status: 409 });
    assert.equal(calls, noDelete, "In-use assets must never send DELETE to storage");
  };
  const entry = await createContent("posts");
  const draft = { ...emptyTranslation(), content: "![sample](" + r2Only.url + "?v=2)" };
  const save = content => updateContent("posts", entry.id, { version: entry.version, action: "save", slug: "media-test", data: { zh: content } });
  const writer = await pool.connect();
  try {
    await writer.query("BEGIN");
    await lockMediaReferences(writer, draft);
    await writer.query("UPDATE content SET data=$1 WHERE id=$2", [{ zh: draft }, entry.id]);
    const racingDelete = assert.rejects(deleteMedia(r2Only.id), { status: 409 });
    // A writer that already acquired its share lock must win the race.
    for (let i = 0; i < 100; i++) {
      if ((await pool.query("SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM media%FOR UPDATE'")).rowCount) break;
      if (i === 99) assert.fail("Delete did not wait for the pending save");
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    await writer.query("COMMIT");
    await racingDelete;
  } finally {
    await writer.query("ROLLBACK");
    writer.release();
  }
  await protectedBy("文章草稿");
  await pool.query("UPDATE content SET published=data, data='{}' WHERE id=$1", [entry.id]);
  await protectedBy("已发布文章");
  await pool.query("UPDATE content SET deleted_at='2026-12-14' WHERE id=$1", [entry.id]);
  await protectedBy("回收站");
  await pool.query("UPDATE content SET published=NULL,deleted_at=NULL WHERE id=$1", [entry.id]);
  await pool.query("INSERT INTO schedule(content_id,locale,due,slug,snapshot) VALUES($1,'en',now()+interval '1 day','media-test',$2)", [entry.id, draft]);
  await protectedBy("预约发布");
  await pool.query("DELETE FROM schedule WHERE content_id=$1", [entry.id]);
  await pool.query("INSERT INTO revisions(content_id,locale,version,reason,snapshot) VALUES($1,'en',1,'publish',$2)", [entry.id, draft]);
  await protectedBy("版本历史");
  await pool.query("DELETE FROM revisions WHERE content_id=$1", [entry.id]);
  await pool.query("INSERT INTO experiments(details) VALUES($1)", [draft]);
  await protectedBy("实验记录");
  await pool.query("DELETE FROM experiments WHERE details=$1", [draft]);
  assert.equal((await asset()).uses, 0);
  const publicUrl = process.env.R2_PUBLIC_URL;
  process.env.R2_PUBLIC_URL = "https://unrelated.example.com";
  await assert.rejects(deleteMedia(r2Only.id), { status: 503 });
  process.env.R2_PUBLIC_URL = publicUrl;
  process.env.MEDIA_STORAGE = "local";
  await assert.rejects(deleteMedia(r2Only.id), { status: 503 });
  process.env.MEDIA_STORAGE = "r2";
  assert.equal(calls, noDelete);
  failure = 403;
  await assert.rejects(deleteMedia(r2Only.id), /403/);
  assert.ok(await asset());
  assert.ok(objects.has(key));
  failure = 0;
  const results = await Promise.allSettled([deleteMedia(r2Only.id), deleteMedia(r2Only.id)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(results.find(r => r.status === "rejected").reason.status, 404);
  assert.equal(calls, noDelete + 2, "Only the failed attempt and one successful delete reached R2");
  assert.equal(await asset(), undefined);
  assert.ok(!objects.has(key));
  assert.equal(objects.get("/test-media/media/" + media.filename).toString(), "different");
  await assert.rejects(save(draft), { status: 409 });
  await save({ ...draft, content: draft.content.replace(publicUrl, "https://external.example.org") });
  console.log("R2 checks passed: protected and concurrent deletes, local assets, signed uploads, public links, validation, failure isolation, PostgreSQL backups, remote restore, overwrite protection and production without DATA_DIR (mocked S3 transport).");
} finally { globalThis.fetch = originalFetch; await testDb.cleanup(); }
