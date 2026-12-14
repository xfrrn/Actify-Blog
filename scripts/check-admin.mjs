import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import { Client } from "pg";
import { database, closeDatabase } from "../src/lib/cms-db.ts";
import { emptyTranslation } from "../src/lib/cms-types.ts";
import { testDatabase } from "./postgres-test.mjs";

const testDb = await testDatabase();
process.env.DATA_DIR = await mkdtemp(join(tmpdir(), "actify-http-test-"));
process.env.MEDIA_STORAGE = "local";
const password = "isolated-http-check-password";
const username = "http-admin";
process.env.ADMIN_USERNAME = username;
process.env.ADMIN_PASSWORD = password;
process.env.PLAUSIBLE_DOMAIN = "actify.example";
process.env.PLAUSIBLE_ORIGIN = "https://analytics.example/";
const probe = new Client({ connectionString: process.env.DATABASE_URL });
const socket = createServer(); await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
const port = socket.address().port; await new Promise((resolve) => socket.close(resolve));
const origin = `http://127.0.0.1:${port}`;
let output = "", cookie = "";
const start = () => {
output = "";
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
  windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, NODE_ENV: "production", SITE_ORIGIN: origin, TRUST_PROXY: "0" },
});
child.stdout.on("data", (data) => { output += data; }); child.stderr.on("data", (data) => { output += data; });
return child;
};
let server = start();
const request = (path, method = "GET", body, auth = true, headers = {}) => fetch(origin + path, {
  method, redirect: "manual", headers: { Origin: origin, ...(auth && cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(20000),
});
const json = async (response, status = 200) => { assert.equal(response.status, status, await response.clone().text()); return response.json(); };
async function ready() {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error(output);
    // Observe PostgreSQL directly; an HTTP probe could trigger lazy table creation.
    if ((await probe.query("SELECT to_regclass('public.rate_limits') AS name")).rows[0].name) return;
    if (i === 99) throw new Error(`Server startup timed out\n${output}`);
    await delay(200);
  }
}
try {
  await probe.connect();
  await ready();
  const tables = await probe.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
  assert.deepEqual(tables.rows.map(({ tablename }) => tablename), ["content", "feedback", "media", "rate_limits", "sessions"], "Startup creates all tables before any request");
  assert.equal((await request("/api/admin/posts", "GET", undefined, false)).status, 401);
  assert.match((await request("/admin/posts", "GET", undefined, false)).headers.get("location"), /\/admin\/login/);
  const loginPage = await (await request("/admin/login", "GET", undefined, false)).text();
  assert.match(loginPage, /name="username"/); assert.doesNotMatch(loginPage, new RegExp(`${username}|${password}`));
  assert.equal((await request("/api/admin/login", "POST", { username, password }, false, { Origin: "https://attacker.invalid" })).status, 403);
  assert.equal((await request("/api/admin/login", "POST", { password }, false)).status, 400);
  const wrongPassword = await json(await request("/api/admin/login", "POST", { username, password: "wrong" }, false), 401);
  assert.deepEqual(await json(await request("/api/admin/login", "POST", { username: "wrong", password }, false), 401), wrongPassword);
  for (let i = 0; i < 7; i++) assert.equal((await request("/api/admin/login", "POST", { username, password: "wrong" }, false)).status, 401);
  const limited = await request("/api/admin/login", "POST", { username, password }, false, { "X-Real-IP": "203.0.113.2", "X-Forwarded-For": "203.0.113.3" });
  assert.equal(limited.status, 429, "A correct password and spoofed IP headers cannot bypass the login limit");
  assert.ok(Number(limited.headers.get("retry-after")) > 0 && Number(limited.headers.get("retry-after")) <= 600);
  await probe.query("UPDATE rate_limits SET expires=0 WHERE key='login:direct'");
  await probe.query("UPDATE rate_limits SET count=100 WHERE key='login:global'");
  assert.equal((await request("/api/admin/login", "POST", { username, password }, false)).status, 429, "Global login limit covers requests across IPs");
  await probe.query("UPDATE rate_limits SET expires=0 WHERE key LIKE 'login:%'");
  const login = await request("/api/admin/login", "POST", { username, password }, false); assert.equal(login.status, 200);
  const setCookie = login.headers.get("set-cookie"); assert.match(setCookie, /HttpOnly/); assert.match(setCookie, /Secure/); assert.match(setCookie, /SameSite=Strict/);
  cookie = setCookie.split(";")[0];
  assert.equal((await request("/admin/posts")).status, 200);
  const trackedHome = await (await request("/")).text();
  assert.ok(trackedHome.includes("https://analytics.example/js/script.exclusions.js"), "Public pages load the configured self-hosted tracker");
  assert.ok(trackedHome.includes("actify.example") && trackedHome.includes("/admin,/admin/**"), "Tracker uses the configured site and excludes admin navigation");
  // The RSC payload includes the unused root 404 layout; inspect executable/resource tags.
  const trackerResource = /<(?:script|link)\b[^>]*(?:src|href)="https:\/\/analytics\.example\/js\/script\.exclusions\.js"[^>]*>/;
  assert.match(trackedHome, trackerResource, "Public pages preload the tracker for hydration");
  for (const path of ["/admin/login", "/admin/posts"]) {
    assert.doesNotMatch(await (await request(path)).text(), trackerResource, "Admin pages do not load or preload the tracker");
  }
  const initial = await json(await request("/api/admin/posts")); assert.equal(initial.total, 0);
  assert.equal((await request("/blog")).status, 200);
  const discover = async () => json(await request("/api/discover", "GET", undefined, false));
  assert.deepEqual(await discover(), []);
  let entry = await json(await request("/api/admin/posts", "POST"), 201);
  const edit = async (action, rest = {}, status = 200) => json(await request(`/api/admin/posts/${entry.id}`, "PATCH", { version: entry.version, action, ...rest }), status);
  const draft = { ...emptyTranslation(), category: "Notes", tags: ["SEO"], title: "HTTP 发布测试", description: "动态内容检查", content: '## 实际正文\n\n草稿正文一\n\n<script>alert("bad")</script>\n\n[unsafe](javascript:alert(1))' };
  entry = await edit("save", { slug: "http-publish-check", data: { zh: draft } });
  assert.equal((await request("/blog/http-publish-check")).status, 404);
  assert.equal((await request(`/admin/posts/${entry.id}/preview`, "GET", undefined, false)).status, 307);
  assert.match(await (await request(`/admin/posts/${entry.id}/preview`)).text(), /草稿正文一/);
  assert.doesNotMatch(await (await request(`/admin/posts/${entry.id}/preview`)).text(), trackerResource, "Private draft previews do not load or preload the tracker");
  assert.deepEqual(await discover(), [], "Draft must stay out of discovery");
  entry = await edit("publish", { locale: "zh" });
  for (const url of ["/notes", "/lab"]) assert.match(await (await request(url)).text(), /http-publish-check/);
  const [found] = await discover();
  assert.equal(found.title, draft.title);
  assert.deepEqual(Object.keys(found).sort(), ["keywords", "slug", "title", "type"]);
  let body = await (await request("/blog/http-publish-check")).text();
  assert.match(body, /section-实际正文/);
  assert.match(body, /草稿正文一/); assert.doesNotMatch(body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, ""), /<script|href="javascript:/);
  assert.match(await (await request("/rss.xml")).text(), /HTTP 发布测试/);
  assert.match(await (await request("/sitemap.xml")).text(), /http-publish-check/);
  assert.equal((await request("/blog/http-publish-check/opengraph-image")).status, 200);
  const oldVersion = entry.version;
  entry = await edit("save", { slug: entry.slug, data: { zh: { ...draft, content: "新正文二" }, en: { ...draft, title: "English published title", content: "English body" } } });
  assert.match(await (await request("/blog/http-publish-check")).text(), /草稿正文一/);
  assert.equal((await request(`/api/admin/posts/${entry.id}`, "PATCH", { version: oldVersion, action: "publish", locale: "zh" })).status, 409);
  entry = await edit("publish", { locale: "en" });
  body = await (await request("/blog/http-publish-check", "GET", undefined, false, { Cookie: "site-language=en" })).text(); assert.match(body, /English body/);
  body = await (await request("/blog/http-publish-check", "GET", undefined, false, { Cookie: "site-language=zh" })).text(); assert.match(body, /草稿正文一/);
  entry = await edit("unpublish", { locale: "en" });
  assert.match(await (await request("/blog/http-publish-check")).text(), /草稿正文一/);
  entry = await edit("publish", { locale: "zh" }); assert.match(await (await request("/blog/http-publish-check")).text(), /新正文二/);
  entry = await edit("trash"); assert.equal((await request("/blog/http-publish-check")).status, 404);
  entry = await edit("restore"); assert.equal((await request("/blog/http-publish-check")).status, 404);
  entry = await edit("publish", { locale: "zh" });
  assert.equal((await request(`/api/admin/posts/${entry.id}`, "PATCH", { version: entry.version, action: "trash" }, true, { Origin: "https://other.invalid" })).status, 403);
  const image = await sharp({ create: { width: 4, height: 3, channels: 3, background: "white" } }).png().toBuffer();
  const media = await json(await fetch(`${origin}/api/admin/media`, { method: "POST", headers: { Origin: origin, Cookie: cookie, "Content-Type": "image/png", "X-Filename": "test.png" }, body: image }), 201);
  const imageResponse = await request(media.url); assert.equal(imageResponse.status, 200); assert.match(imageResponse.headers.get("cache-control"), /immutable/);
  assert.equal((await request("/api/admin/media", "POST", {}, false)).status, 401);
  await probe.query("UPDATE rate_limits SET count=20 WHERE key='admin:upload'");
  assert.equal((await fetch(`${origin}/api/admin/media`, { method: "POST", headers: { Origin: origin, Cookie: cookie, "Content-Type": "image/png" }, body: image })).status, 429);
  await probe.query("UPDATE rate_limits SET expires=0 WHERE key='admin:upload'");
  await probe.query("UPDATE rate_limits SET count=120 WHERE key='admin:write'");
  const writeLimit = await request("/api/admin/posts", "POST"); assert.equal(writeLimit.status, 429);
  assert.ok(Number(writeLimit.headers.get("retry-after")) > 0 && Number(writeLimit.headers.get("retry-after")) <= 60);
  assert.equal((await request("/api/admin/posts")).status, 200, "Write limits do not block reading drafts");
  await probe.query("UPDATE rate_limits SET expires=0 WHERE key='admin:write'");
  const r2Filename = "22222222-2222-4222-8222-222222222222.png";
  const r2Url = `https://images.example.com/media/${r2Filename}`;
  await (await database()).query("INSERT INTO media(id,filename,name,mime,size,width,height,created_at,storage,url) VALUES ('r2-link',$1,'r2.png','image/png',20,1,1,$2,'r2',$3)", [r2Filename, new Date().toISOString(), r2Url]);
  const r2Redirect = await request(`/media/${r2Filename}`);
  assert.equal(r2Redirect.status, 302); assert.equal(r2Redirect.headers.get("location"), r2Url);
  assert.ok((await json(await request("/api/admin/media"))).items.some((item) => item.url === r2Url));
  let project = await json(await request("/api/admin/projects", "POST"), 201);
  const projectChange = async (action, data) => project = await json(await request(`/api/admin/projects/${project.id}`, "PATCH", { action, version: project.version, slug: "http-project", data }));
  await projectChange("save", { ...project.data, name: "HTTP project", description: { zh: "动态作品中文简介", en: "Live project summary" }, image: media.url, featured: true });
  assert.doesNotMatch(await (await request("/projects")).text(), /id="http-project"/);
  assert.equal((await request("/projects/http-project")).status, 404);
  await projectChange("publish");
  assert.equal((await request("/projects/http-project")).status, 200);
  assert.match(await (await request("/sitemap.xml")).text(), /projects\/http-project/);
  assert.match(await (await request("/")).text(), /id="http-project"/);
  assert.match(await (await request("/projects")).text(), new RegExp(media.filename));
  await projectChange("save", { ...project.data, name: "Unpublished project change", featured: false });
  assert.doesNotMatch(await (await request("/projects")).text(), /Unpublished project change/);
  assert.ok((await discover()).some((item) => item.type === "projects" && item.title === "HTTP project"));
  assert.doesNotMatch(await (await request("/projects/http-project")).text(), /Unpublished project change/);
  await projectChange("publish");
  assert.doesNotMatch(await (await request("/")).text(), /id="http-project"/);
  assert.match(await (await request("/projects")).text(), /Unpublished project change/);
  await projectChange("unpublish");
  assert.equal((await request("/projects/http-project")).status, 404);
  assert.ok(!(await discover()).some((item) => item.type === "projects"));
  assert.doesNotMatch(await (await request("/projects")).text(), /id="http-project"/);
  assert.equal((await fetch(`${origin}/api/admin/media`, { method: "POST", headers: { Origin: origin, Cookie: cookie, "Content-Type": "image/png" }, body: '<svg onload="alert(1)"/>' })).status, 400);
  const feedback = { painPoint: "测试反馈内容足够长 <script>bad</script>", searchQuery: "PRIVATE-SEARCH-MARKER", locale: "zh", website: "" };
  assert.equal((await request("/api/feedback", "POST", feedback, false)).status, 201);
  const queue = await json(await request("/api/admin/feedback")); const item = queue.items[0];
  assert.ok(item); assert.doesNotMatch(await (await request("/")).text(), /测试反馈内容足够长/);
  await json(await request("/api/admin/feedback", "PATCH", { id: item.id, status: "published" }));
  const home = await (await request("/")).text(); assert.match(home, /测试反馈内容足够长/); assert.doesNotMatch(home, /PRIVATE-SEARCH-MARKER/);
  assert.doesNotMatch(home, /Invalid Date|NaN/, "PostgreSQL feedback timestamps must render as valid dates");
  assert.ok(home.includes(`dateTime="${item.created_at}"`), "ISO timestamps must not gain a second Z suffix");
  await json(await request("/api/admin/feedback", "PATCH", { id: item.id, status: "hidden" }));
  assert.doesNotMatch(await (await request("/")).text(), /测试反馈内容足够长/);
  for (let i = 0; i < 2; i++) assert.equal((await request("/api/feedback", "POST", feedback, false)).status, 201);
  assert.equal((await request("/api/feedback", "POST", feedback, false)).status, 429);
  assert.equal((await request("/api/feedback", "POST", { ...feedback, painPoint: "short" }, false)).status, 400);
  for (let i = 0; i < 21; i++) await json(await request("/api/admin/posts", "POST"), 201);
  const firstPage = await json(await request("/api/admin/posts"));
  const secondPage = await json(await request("/api/admin/posts?page=2"));
  assert.equal(firstPage.total, 22); assert.equal(firstPage.items.length, 20); assert.equal(secondPage.items.length, 2);
  assert.equal(new Set([...firstPage.items, ...secondPage.items].map((item) => item.id)).size, 22);
  const search = await json(await request("/api/admin/posts?q=HTTP&status=published&locale=zh")); assert.deepEqual(search.items.map((item) => item.id), [entry.id]);
  for (const path of ["/", "/blog", "/projects", "/rss.xml", "/sitemap.xml", "/admin/posts", `/admin/posts/${entry.id}/preview`, "/api/admin/posts", "/blog/http-publish-check/opengraph-image"]) {
    assert.match((await request(path)).headers.get("cache-control") || "", /no-store|private/, `${path} must bypass shared caches`);
  }
  const exited = once(server, "exit"); server.kill(); await exited;
  await probe.query("DROP TABLE rate_limits");
  process.env.PLAUSIBLE_DOMAIN = "";
  process.env.PLAUSIBLE_ORIGIN = "";
  await closeDatabase(); server = start(); await ready();
  assert.doesNotMatch(await (await request("/")).text(), /plausible-analytics/, "Tracking stays disabled when configuration is empty");
  assert.equal((await probe.query("SELECT to_regclass('public.rate_limits') AS name")).rows[0].name, "rate_limits", "Restart recreates a missing table before any request");
  assert.match(await (await request("/blog/http-publish-check")).text(), /新正文二/);
  assert.deepEqual(Buffer.from(await (await request(media.url)).arrayBuffer()), Buffer.from(await imageResponse.arrayBuffer()));
  assert.equal((await request(`/api/admin/posts/${entry.id}`)).status, 200, "Session and content survive process restart");
  const siteCheck = spawn(process.execPath, ["scripts/check-site.mjs", origin], { windowsHide: true, stdio: "inherit", env: process.env });
  assert.equal((await once(siteCheck, "exit"))[0], 0, "Published site regression checks");
  await probe.query("INSERT INTO rate_limits(key,count,expires) VALUES ('admin:write',120,$1) ON CONFLICT(key) DO UPDATE SET count=120, expires=EXCLUDED.expires", [Date.now() + 60000]);
  assert.equal((await request("/api/admin/posts", "POST")).status, 429);
  assert.equal((await request("/api/admin/logout", "POST")).status, 200);
  assert.equal((await request("/api/admin/posts")).status, 401);
  assert.equal((await (await database()).query("SELECT slug FROM content WHERE id=$1", [entry.id])).rows[0].slug, "http-publish-check");
  console.log("Production HTTP checks passed: startup table creation and repair, auth, origin checks, live publication, draft isolation, translations, RSS/sitemap/share images, projects, uploads, moderation, pagination, cache headers, optional public-only analytics and restart persistence.");
} catch (error) { console.error(output.slice(-6000)); throw error; }
finally { if (server.exitCode === null) { const exited = once(server, "exit"); server.kill(); await exited; } await probe.end(); await testDb.cleanup(); }
