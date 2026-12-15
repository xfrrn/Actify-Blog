import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import { testDatabase } from "./postgres-test.mjs";
import { database } from "../src/lib/cms-db.ts";
import { createContent, updateContent, publishDue } from "../src/lib/cms-store.ts";
import { emptyTranslation, emptyProject } from "../src/lib/cms-types.ts";
import { samples, sample } from "../world-lab/samples.mjs";
import { initLake, publishedLake } from "../src/lib/world/published.ts";
import { fromPublished } from "../src/lib/world/engine.ts";
import { blankCategory } from "../src/lib/categories.ts";
import { basin } from "../src/lib/world/open/geography.ts";
import { issueLogin, redeem } from "../src/lib/readers.ts";
import { slot } from "../src/lib/world/open/save.ts";

const preview = process.argv[2] === "--preview";
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
}
const connection = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!connection || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(connection).hostname))
  throw Error("Set TEST_DATABASE_URL to a local PostgreSQL instance with CREATEDB.");
const socket = createServer();
socket.listen(preview ? Number(process.argv[3] || 3229) : 0, "127.0.0.1");
await once(socket, "listening");
const port = socket.address().port;
await new Promise((r) => socket.close(r));
const origin = "http://127.0.0.1:" + port;
const temp = await testDatabase();
let server, browser;
const username = "test-reader",
  password = randomUUID();
const change = (c, action, params = {}) =>
  updateContent(c.kind, c.id, { version: c.version, action, ...params });
async function write(row, publish = true) {
  const data =
    row.kind === "projects"
      ? { ...emptyProject(), ...row.published, description: { zh: "湖畔工具", en: "A lakeside tool" } }
      : {
          zh: {
            ...emptyTranslation(),
            description: "湖畔旅人投递的一封信",
            content: "## 星落湖\n\n这是一篇用于本机试玩的示例文章。",
            ...row.published.zh,
          },
        };
  const c = await change(await createContent(row.kind), "save", { slug: row.slug, data });
  return publish ? change(c, "publish", row.kind === "posts" ? { locale: "zh" } : {}) : c;
}

async function start() {
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      cwd: process.env.WORLD_TEST_BUILD || process.cwd(),
      windowsHide: true,
      stdio: "ignore",
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        TEMP: process.env.TEMP,
        TMP: process.env.TMP,
        HOME: process.env.HOME,
        DATABASE_URL: process.env.DATABASE_URL,
        SITE_ORIGIN: origin,
        NODE_ENV: "production",
        MEDIA_STORAGE: "local",
        TRUST_PROXY: "0",
        NEXT_TELEMETRY_DISABLED: "1",
        PLAUSIBLE_DOMAIN: "",
        PLAUSIBLE_ORIGIN: "",
        ADMIN_USERNAME: preview ? "" : username,
        ADMIN_PASSWORD: preview ? "" : password,
      },
    },
  );
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null)
      throw Error("Run pnpm build first. Next exited with code " + server.exitCode);
    const res = await fetch(origin + "/icon").catch(() => undefined);
    if (res?.ok) return;
    await wait(150);
  }
  throw Error("Startup timeout");
}
async function checkUpgrade(db) {
  // Rehearse first boot with an existing catalog inside this test DB only.
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await client.query("ALTER TABLE lake_berths RENAME TO test_old_berths");
    await initLake(client);
    const before = await publishedLake(client);
    assert.equal(before.length, 10);
    assert.equal(new Set(before.map((e) => e.zone + ":" + e.index)).size, 10);
    assert.ok(before.every((e) => !("tags" in e || "data" in e || "berths" in e)));
    await initLake(client);
    assert.deepEqual(await publishedLake(client), before);
    console.log("PASS existing catalog · transactional backfill, repeat startup, public fields");
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
}
async function checkCloud(page, profile) {
  const api = origin + "/api/reader/voyage";
  const post = (p, revision, profile, from = origin) =>
    p.request.post(api, { headers: { Origin: from }, data: { revision, profile } });
  assert.equal((await page.request.get(api)).status(), 401);
  assert.equal((await post(page, 0, profile)).status(), 401);
  async function login(p) {
    let key;
    await issueLogin(randomUUID() + "@example.invalid", "zh", async (_mail, _subject, body) => {
      key = body.split("#login=")[1];
    });
    const value = await redeem(key);
    await p.context().addCookies([{ name: "actify-reader", value, url: origin, httpOnly: true }]);
  }
  await login(page);
  const other = await browser.newPage();
  await login(other);
  assert.equal((await post(page, 0, profile, "https://example.invalid")).status(), 403);
  assert.equal((await post(page, 0, { ...profile, story: null })).status(), 400);
  assert.equal((await post(page, 0, { ...profile, admin: true })).status(), 400);
  assert.equal((await post(page, 0, profile)).status(), 200);
  assert.equal((await post(page, 0, profile)).status(), 409);
  const initial = await (await page.request.get(api)).json();
  assert.deepEqual(initial.profile, profile);
  assert.equal((await (await other.request.get(api)).json()).profile, null);
  assert.equal((await post(other, initial.revision, profile)).status(), 409);
  const writes = await Promise.all(
    [1, 2].map((n) => post(page, initial.revision, { ...profile, age: profile.age + n })),
  );
  assert.deepEqual(writes.map((r) => r.status()).sort(), [200, 409]);
  await page.locator('[data-tool="save"]').click();
  await page.getByText("查看云存档").click();
  await page.getByText("读取云端进度").click();
  await page.getByText("确认读取").click();
  await page.waitForSelector(".o-dialog[open]", { state: "hidden" });
  await page.locator('[data-tool="save"]').click();
  await page.getByText("查看云存档").click();
  await page.getByText("用本机覆盖云端").click();
  await page.getByText("确认上传").click();
  await page.getByText("已同步到书架").waitFor();
  await page.keyboard.press("Escape");
  assert.equal((await (await page.request.get(api)).json()).revision, 3);
  await other.close();
  console.log(
    "PASS cloud · anonymous, cross-origin, malformed, revision race, separate readers, upload and restore UI",
  );
}
async function verify(db, rows) {
  let p = rows[3];
  const privatePost = { ...p.data.zh, title: "PRIVATE-UNPUBLISHED" };
  p = await change(p, "save", {
    slug: p.slug,
    data: {
      zh: privatePost,
      en: { ...p.data.zh, title: "Our first reader abroad", content: "DO-NOT-SERIALIZE-MARKDOWN" },
    },
  });
  p = await change(p, "publish", { locale: "en" });
  const hidden = sample(12);
  Object.assign(hidden.published.zh, { hideFromBlog: true, title: "PRIVATE-OMITTED" });
  await write(hidden);
  const scheduled = sample(15);
  Object.assign(scheduled.published.zh, {
    title: "山脚的最后一课",
    series: "读研的第一年",
    chapter: 3,
    category: "@study",
    note: false,
  });
  const future = await write(scheduled, false);
  await change(future, "schedule", { locale: "zh", due: new Date(Date.now() + 3600000).toISOString() });
  const catalog = await publishedLake(db);
  assert.equal(catalog.length, 10);
  assert.equal(catalog.find((e) => e.slug === p.slug).title, sample(3).published.zh.title);
  assert.equal(
    (await publishedLake(db, true)).find((e) => e.slug === p.slug).title,
    "Our first reader abroad",
  );
  const expected = fromPublished(catalog).items.find((e) => e.slug === p.slug);
  assert.equal(expected.zone, "seo");
  const html = await (await fetch(origin + "/zh/world")).text();
  assert.match(html, /noindex/);
  assert.match(html, /一个小工具的第一位海外用户/);
  assert.doesNotMatch(html, /PRIVATE-|DO-NOT-SERIALIZE|山脚的最后一课|data-kind=|创作模式|slot-map/);
  for (const c of rows) assert.ok(!html.includes(c.id));
  console.log("PASS public projection · no drafts, hidden entries, bodies, UUIDs or future publications");

  const issues = [];
  browser = await chromium.launch({
    channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
    headless: true,
  });
  const open = async (width, height, mobile = false) => {
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: "reduce",
      isMobile: mobile,
      hasTouch: mobile,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    page.on("pageerror", (e) => issues.push(e.message));
    return page;
  };
  const page = await open(1440, 900);
  const shot = async (p, name) => {
    if (process.env.WORLD_SHOTS)
      await p.screenshot({ path: process.env.WORLD_SHOTS + "/" + name + ".png" });
  };
  const scene = (p, key) =>
    p.waitForSelector('#player[data-scene="' + key + '"][aria-busy=false] #dialogue');
  const choose = async (id, key) => {
    await page.click('[data-choice="' + id + '"]');
    await scene(page, key);
  };
  await page.context().addCookies([{ name: "site-language", value: "zh", url: origin }]);
  await page.goto(origin);
  await page.locator(".voyage-link").first().waitFor();
  await page.waitForTimeout(450);
  await shot(page, "Home");
  await page.locator(".voyage-link").first().click();
  await page.locator(".o-world[data-ready=true]").waitFor();
  const init = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), slot);
  assert.equal(init.port, "home");
  assert.equal(init.previous.length, 10);
  const fresh = await (await page.request.get(origin + "/api/world?lang=zh")).json();
  assert.equal(fresh.length, 10);
  assert.doesNotMatch(JSON.stringify(fresh), /PRIVATE-|DO-NOT-SERIALIZE|山脚的最后一课/);
  // Exercise a non-empty night-post profile in the production reader API.
  init.mail.pages.will = 1;
  await checkCloud(page, init);
  await page.keyboard.press("j");
  await page.locator('.o-world a[href*="storybook"]').click();
  await scene(page, "call");
  assert.equal(await page.locator("#studio,#lake,#publish,#pins").count(), 0);
  await shot(page, "Start");
  for (const key of ["letter", "tool", "translated", "signal"]) await choose("continue", key);
  await choose("beacon", "docked");
  await choose("continue", "crossing");
  await choose((await page.isVisible("[data-choice=wait]")) ? "wait" : "cover", "sort");
  await choose("early", "bound");
  await choose("continue", "party");
  await choose("lantern", "end");
  await choose("letter", "invite");
  await choose("accept", "task");
  await choose("cool", "end");
  await page.reload();
  await scene(page, "end");
  assert.match(await page.innerText(".speech"), /蓝棚/);
  await shot(page, "Harbor");
  await page.click("#journal");
  const links = await page
    .locator("#pages a")
    .evaluateAll((list) => list.map((el) => el.getAttribute("href")));
  for (const url of ["/zh/blog/p4", "/projects/p1", "/zh/blog/p7"]) {
    assert.ok(links.includes(url), url);
    assert.equal((await page.request.get(origin + url)).status(), 200);
  }
  await shot(page, "Diary");
  await page.click("#logbook .primary");
  await db.query("UPDATE schedule SET due=now()-interval '1 minute' WHERE content_id=$1", [future.id]);
  await publishDue();
  assert.equal((await publishedLake(db)).length, 11);
  await page.reload();
  await scene(page, "end");
  assert.match(await page.innerText("#dialogue"), /新内容/);
  await choose("letter", "invite");
  assert.match(await page.innerText(".speech"), /山脚的最后一课/);
  await shot(page, "Chapter");
  await page.click('[data-choice="accept"]');
  await page.waitForSelector("#player[aria-busy=false]");
  if (await page.isVisible("[data-choice=collect]")) {
    await page.reload();
    await scene(page, "crossing");
    await choose("collect", "task");
  }
  await scene(page, "task");
  await choose("warm", "end");
  await page.reload();
  await scene(page, "end");
  assert.match(await page.innerText(".speech"), /第 3 章/);
  console.log("PASS production Next · home, guided play, shop, journal links, reload, scheduled chapter 3");

  for (let i = 0; i < 6 && (await page.isVisible("[data-choice=letter]")); i++) {
    await choose("letter", "invite");
    await page.click("[data-choice=accept]");
    await page.waitForSelector("#player[aria-busy=false]");
    if (await page.isVisible("[data-choice=collect]")) await choose("collect", "task");
    await scene(page, "task");
    await choose(i % 2 ? "warm" : "cool", "end");
  }
  await choose("homecoming", "end");
  await page.reload();
  await scene(page, "end");
  assert.match(await page.innerText(".speech"), /蓝布/);
  await shot(page, "ReaderFestival");
  await page.click('.tools .back-link[href="/"]');
  await page.locator(".ctrl button").first().click();
  await page.locator("dialog summary").filter({ hasText: "湖畔护照" }).click();
  assert.match(await page.innerText("dialog"), /✦ 星落湖摆渡人/);
  await page.keyboard.press("Escape");
  await page.locator(".voyage-link").first().click();
  await page.locator(".o-world[data-ready=true]").waitFor();
  const later = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), slot);
  assert.equal(later.previous.length, 11);
  assert.equal(later.story.book.festival, true);
  assert.deepEqual(later.at, init.at);
  await page.goto(origin + "/zh/world?storybook=1");
  await scene(page, "end");
  assert.match(await page.innerText("#dialogue"), /归航灯会/);
  console.log("PASS homecoming · real homepage passport and return from the same tab");

  const phone = await open(390, 844, true);
  await phone.goto(origin);
  await phone.locator(".voyage-link").first().waitFor();
  for (const w of [320, 390, 451, 768]) {
    await phone.setViewportSize({ width: w, height: 844 });
    await phone.waitForTimeout(150);
    assert.ok(
      await phone.evaluate(() => {
        const boxes = Array.from(document.querySelectorAll("#hero .ctrl > *"), (b) =>
          b.getBoundingClientRect(),
        );
        return boxes.length === 3 && boxes[0].right <= boxes[1].left && boxes[1].right <= boxes[2].left;
      }),
      "home controls " + w,
    );
  }
  await phone.setViewportSize({ width: 390, height: 844 });
  await shot(phone, "MobileHome");
  await phone.goto(origin + "/world?storybook=1");
  await scene(phone, "call");
  assert.match(await phone.innerText("#dialogue"), /fog/);
  await shot(phone, "MobileEN");
  await phone.tap("[data-choice=continue]");
  await scene(phone, "letter");
  await phone.goto(origin + "/zh/world?storybook=1");
  await scene(phone, "letter");
  assert.match(await phone.innerText("#dialogue"), /船长/);
  await shot(phone, "MobileZH");
  const stale = await phone.context().newPage();
  await stale.goto(origin + "/zh/world?storybook=1");
  await scene(stale, "letter");
  await phone.tap("[data-choice=continue]");
  await scene(phone, "tool");
  await stale.click("[data-choice=continue]");
  await stale.locator("#unsaved").waitFor();
  assert.match(await stale.innerText("#unsaved"), /另一页/);
  await stale.close();
  for (const w of [320, 360, 620, 622, 760, 1024]) {
    await phone.setViewportSize({ width: w, height: 700 });
    await phone.waitForTimeout(100);
    assert.ok(
      await phone.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector(".dialogue").scrollWidth <=
            document.querySelector(".dialogue").clientWidth,
      ),
      String(w),
    );
  }
  await phone.click('.tools .back-link[href="/"]');
  await phone.locator("#hero .ctrl button").first().click();
  assert.equal(await phone.innerText("#lake-panel-title"), "探索地图");
  await phone.context().addCookies([{ name: "site-language", value: "en", url: origin }]);
  await phone.goto(origin + "/zh/world?storybook=1");
  await scene(phone, "tool");
  await phone.click('.tools .back-link[href="/"]');
  await phone.locator("#hero .ctrl button").first().click();
  assert.equal(await phone.innerText("#lake-panel-title"), "Explore");
  const api = await browser.newContext({ baseURL: origin, extraHTTPHeaders: { Origin: origin } });
  const request = api.request;
  assert.equal((await request.post("/api/admin/login", { data: { username, password } })).status(), 200);
  const settings = "/api/admin/settings";
  let config = await (await request.get(settings)).json();
  const edit = async (fn) => {
    fn(config.settings);
    const patch = await request.patch(settings, { data: config });
    assert.equal(patch.status(), 200);
    config = await (await request.get(settings)).json();
  };
  const seo = (s) => s.categories.find((c) => c.slug === "seo");
  await edit((s) => {
    seo(s).island = "ai";
    s.home.hidden.push("voyage");
  });
  assert.equal((await publishedLake(db)).find((e) => e.slug === p.slug).zone, "ai");
  assert.doesNotMatch(await (await fetch(origin)).text(), /class="lake-button voyage-link"/);
  await edit((s) => {
    seo(s).visible = false;
  });
  assert.ok(!(await publishedLake(db)).some((e) => e.slug === p.slug));
  await edit((s) => {
    seo(s).visible = true;
    delete seo(s).island;
    s.home.hidden = s.home.hidden.filter((k) => k !== "voyage");
  });
  assert.equal((await publishedLake(db)).find((e) => e.slug === p.slug).index, expected.index);
  await edit((s) => {
    s.categories.push({ ...blankCategory("field-books", "田野手记", "Field books"), island: "life" });
  });
  const custom = sample(37);
  custom.published.zh.category = "@field-books";
  const book = await write(custom);
  const rooms = async (en = false) => basin(fromPublished(await publishedLake(db, en))).lookup;
  const room = "room-field-books";
  assert.equal((await rooms()).get(room).name, "田野手记");
  assert.equal((await rooms(true)).get(room).name, "Field books");
  assert.equal((await rooms()).get(room).items[0].slug, book.slug);
  await edit((s) => {
    s.categories.find((c) => c.slug === "field-books").visible = false;
  });
  assert.ok(!(await rooms()).has(room));
  await change(book, "unpublish", { locale: "zh" });
  await api.close();
  const print = async () => (await publishedLake(db)).find((e) => e.slug === "p1").imprint;
  const code = await print();
  assert.match(code, /^[a-f0-9]{14}$/);
  rows[0] = await change(rows[0], "save", {
    slug: rows[0].slug,
    data: { ...rows[0].data, description: { zh: "新功能说明", en: "SECRET-CHANGES" } },
  });
  assert.equal(await print(), code);
  rows[0] = await change(rows[0], "publish");
  assert.notEqual(await print(), code);
  assert.doesNotMatch(JSON.stringify(await publishedLake(db)), /SECRET-CHANGES/);
  console.log("PASS mail · bilingual category room, hide, withdrawal, project edition and draft isolation");
  let project = await change(rows[0], "unpublish");
  assert.ok(!(await publishedLake(db)).some((e) => e.project === "p1"));
  await page.reload();
  await scene(page, "end");
  await page.click("#journal");
  assert.equal(await page.locator('#pages a[href="/projects/p1"]').count(), 0);
  project = await change(project, "publish");
  assert.equal(
    (await publishedLake(db)).find((e) => e.slug === "p1").index,
    catalog.find((e) => e.slug === "p1").index,
  );
  await Promise.all(
    samples(34)
      .slice(1)
      .map((r, i) => {
        r.slug = "concurrent-" + i;
        r.published.zh.category = "@study";
        return write(r);
      }),
  );
  const after = await publishedLake(db);
  assert.equal(new Set(after.map((e) => e.zone + ":" + e.index)).size, after.length);
  assert.ok(fromPublished(after).islands.some((i) => i.key === "study-1"));
  await page.goto(origin + "/zh/world");
  await page.locator(".o-world[data-ready=true]").waitFor();
  assert.equal(
    await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).previous.length, slot),
    after.length,
  );
  assert.equal(after.find((e) => e.slug === "p7").index, catalog.find((e) => e.slug === "p7").index);
  if (process.argv.includes("--live")) {
    // Keep one document and let the actual one-minute refresh run twice.
    const before = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), slot);
    let navigated = false;
    page.on("framenavigated", () => {
      navigated = true;
    });
    const changed = async (n) => {
      await page.waitForFunction(
        ([k, n]) => JSON.parse(localStorage.getItem(k)).previous.length === n,
        [slot, n],
        { timeout: 86000, polling: 500 },
      );
      const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), slot);
      assert.deepEqual(saved.at, before.at);
      assert.deepEqual(saved.bag, before.bag);
      assert.equal(saved.seed, before.seed);
      assert.equal(saved.story.book.festival, true);
      assert.ok(!navigated);
      return saved;
    };
    const current = await change(rows[1], "unpublish", { locale: "zh" });
    const hiddenSave = await changed(after.length - 1);
    assert.ok(!hiddenSave.previous.some((x) => x.startsWith("post-p2/")));
    await change(current, "publish", { locale: "zh" });
    const restored = await changed(after.length);
    assert.deepEqual(restored.previous, before.previous);
    console.log("PASS real-time refresh · withdrawal then republication, no navigation or progress loss");
  }
  assert.deepEqual(issues, []);
  console.log(
    "PASS touch and locale, real settings API, category override, home visibility, withdrawal, concurrent writers",
  );
}
try {
  const db = await database();
  assert.deepEqual(await publishedLake(db), []);
  const rows = [];
  for (const row of samples(10)) rows.push(await write(row));
  if (!preview) await checkUpgrade(db);
  await start();
  if (preview) {
    console.log("Local preview with 10 fictional publications · " + origin + "/zh/world");
    // Shell wrappers may terminate an entire process tree on Ctrl+C. Give
    // interactive previews a way to drain the server and clean up normally.
    const stop = (line) => {
      if (line.toString().trim() === "q") process.emit("SIGINT");
    };
    if (process.stdin.isTTY) {
      console.log("Enter q to stop and remove this temporary preview database.");
      process.stdin.on("data", stop);
    }
    await new Promise((resolve) => {
      process.once("SIGINT", resolve);
      process.once("SIGTERM", resolve);
      server.once("exit", resolve);
    });
    process.stdin.off("data", stop);
    process.stdin.pause();
  } else await verify(db, rows);
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const stopped = once(server, "exit");
    server.kill();
    await stopped;
  }
  await temp.cleanup();
}
