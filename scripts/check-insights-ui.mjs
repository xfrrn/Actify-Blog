// Compare production builds against the same local, fictional archive. No live CMS or network.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { testDatabase } from "./postgres-test.mjs";
import { emptyTranslation, emptyProject } from "../src/lib/cms-types.ts";
import { database } from "../src/lib/cms-db.ts";
import { readingStats } from "../src/lib/markdown.ts";
const baseline = process.argv.includes("--baseline");
const studio = process.argv.includes("--studio");
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
}
assert.ok(
  ["localhost", "127.0.0.1", "[::1]"].includes(
    new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL).hostname,
  ),
  "Local PostgreSQL only",
);
const socket = createServer();
socket.listen(0, "127.0.0.1");
await once(socket, "listening");
const port = socket.address().port,
  origin = "http://127.0.0.1:" + port;
await new Promise((resolve) => socket.close(resolve));
const test = await testDatabase();
const username = "insight-check",
  password = randomUUID();
let server, browser;
try {
  const db = await database();
  const titles = [
    "我把博客做成了一座会生长的小岛",
    "做一个会记住进度的书架",
    "湖边小屋的第一个冬天",
    "夜航笔记的离线模式",
    "和朋友一起布置工作室",
    "在浏览器里画一场雨",
    "四个像素也能点亮一盏灯",
    "从草稿到发布的一天",
    "给自己做一个翻译插件",
    "听雨的时候写代码",
  ];
  for (let i = 0; i < 120; i++) {
    const date = new Date(Date.UTC(2026, 11, 12) - i * 86400000 * 8).toISOString().slice(0, 10);
    const zh = {
      ...emptyTranslation(),
      date,
      title: i < 10 ? titles[i] : "旅行日记 · 第 " + (i + 1) + " 期",
      content:
        "## 又一次出发 · " +
        i +
        "\n\n" +
        "在湖边看日出，记下今天遇到的问题。**一点小想法**，把网页上的星空串起来。\n\n".repeat(30),
      description:
        "在湖边搭一座小屋，试着让写下来的内容一点点改变这片风景。" + (i === 8 ? "灯塔标记" : ""),
      category: i % 2 ? "@life" : "@indie",
      note: i % 4 === 2,
      tags: ["日记", i % 2 ? "生活" : "像素画"],
    };
    await db.query(
      "INSERT INTO content(id,slug,kind,updated_at,data,published,reading_stats) VALUES($1,$1,'posts',$2,$3,$3,$4)",
      ["book-" + i, date, { zh }, i === 0 ? null : readingStats({ zh })],
    );
  }
  const app = {
    ...emptyProject(),
    name: "夜航笔记 · Nightlog",
    description: { zh: "为长文章保存阅读进度。", en: "A reading journal." },
  };
  await db.query(
    "INSERT INTO content(id,slug,kind,updated_at,data,published) VALUES('nightlog','nightlog','projects','now',$1,$1)",
    [app],
  );
  await db.query(`
 INSERT INTO article_stats
 SELECT id,(now() AT TIME ZONE 'Asia/Shanghai')::date - i,'read',
   greatest(1,((70-i/2+sin(i/2.1)*16+cos(i)*7+(i*17)%13+CASE WHEN i in (4,10,11,17,22,39) THEN 41 ELSE 0 END)*weight)::int)
 FROM (VALUES ('book-0',1.0),('book-1',0.7),('book-2',0.85),('book-3',0.5),('book-4',0.4),('book-5',0.35),('book-6',0.58),('book-7',0.3),('book-8',0.2),('book-9',0.1),('nightlog',0.92))x(id,weight)
 CROSS JOIN generate_series(0,55) i;
 INSERT INTO article_stats SELECT content_id,day,'helpful',n/30 FROM article_stats WHERE event='read' AND n>30;
 INSERT INTO article_stats SELECT 'book-0',day,'project',n/8 FROM article_stats WHERE content_id='book-0' AND event='read';
 INSERT INTO readers(email,locale,registered_at,subscribed) SELECT 'a'||i||'@example.test','zh',now()-((i*i+3*i+1)%49)*INTERVAL '1 day',i%3=0 FROM generate_series(1,147) i;
 INSERT INTO bookmarks SELECT id,'book-1' FROM readers WHERE id%3=0;
 INSERT INTO comments(content_id,locale,author,body,status,created_at)
 SELECT 'book-'||((i*i)%7),'zh','读者','fixture-private',CASE WHEN i%17=0 THEN 'pending' ELSE 'published' END,now()-((i*11)%39)*INTERVAL '1 day' FROM generate_series(1,50) i;
 `);
  const { PATH, Path, SystemRoot, TEMP, TMP, HOME, DATABASE_URL } = process.env;
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      cwd: process.env.WORLD_TEST_BUILD || process.cwd(),
      windowsHide: true,
      stdio: "ignore",
      env: {
        PATH: PATH || Path,
        SystemRoot,
        TEMP,
        TMP,
        HOME,
        DATABASE_URL,
        SITE_ORIGIN: origin,
        ADMIN_USERNAME: username,
        ADMIN_PASSWORD: password,
        MEDIA_STORAGE: "local",
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw Error("Local server failed");
    if ((await fetch(origin + "/icon").catch(() => null))?.ok) break;
    await wait(120);
  }
  browser = await chromium.launch({
    channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
  });
  const ctx = await browser.newContext({
    baseURL: origin,
    viewport: { width: 1440, height: 960 },
    extraHTTPHeaders: { Origin: origin },
    reducedMotion: studio ? "no-preference" : "reduce",
  });
  await ctx.addCookies([{ url: origin, name: "site-language", value: "zh" }]);
  await ctx.route("**/*", (r) =>
    new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
  );
  const p = await ctx.newPage(),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.name));
  p.setDefaultTimeout(6000);
  const shot = async (name) => {
    if (process.env.WORLD_SHOTS) {
      await p.evaluate(() => document.fonts.ready);
      await wait(260);
      await p.screenshot({ path: join(process.env.WORLD_SHOTS, name + ".png"), fullPage: true });
    }
  };
  const fits = async () =>
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      true,
      "overflow",
    );
  const median = (arr) => arr.toSorted((a, b) => a - b)[Math.floor(arr.length / 2)];
  async function measure(path) {
    const samples = [];
    for (let i = 0; i < 6; i++) {
      const res = await p.goto(path, { waitUntil: "load" });
      assert.equal(res.status(), 200, path);
      await p.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      );
      samples.push(
        await p.evaluate(() => {
          const nav = performance.getEntriesByType("navigation")[0];
          return {
            nodes: document.querySelectorAll("*").length,
            htmlKiB: Math.round((nav.decodedBodySize / 1024) * 10) / 10,
            ttfb: Math.round(nav.responseStart),
            dcl: Math.round(nav.domContentLoadedEventEnd),
          };
        }),
      );
    }
    console.log(
      "PASS",
      path,
      JSON.stringify({
        first: samples[0].ttfb,
        ...Object.fromEntries(
          Object.keys(samples[0]).map((key) => [key, median(samples.slice(1).map((s) => s[key]))]),
        ),
      }),
    );
  }
  if (!studio) {
    await measure("/");
    await measure("/zh/blog");
    await measure("/notes");
  }
  const anon = await ctx.request.get("/admin/insights", { maxRedirects: 0 });
  assert.ok([303, 307].includes(anon.status()));
  assert.equal(
    (await ctx.request.post("/api/admin/login", { data: { username, password } })).status(),
    200,
  );
  if (studio) {
    const { benchStudio } = await import("./bench-studio.mjs");
    await benchStudio(p, db, baseline);
    assert.equal(errors.length, 0);
  } else await measure("/admin/insights");
  if (!baseline && !studio) {
    await p.locator(".insight-metric").first().waitFor();
    assert.equal(await p.locator(".insight-ranks tbody tr").count(), 10);
    assert.doesNotMatch(await p.content(), /fixture-private|@example\.test|SEO-Worker/);
    await fits();
    await shot("insight-night");
    await p.getByRole("button", { name: "近 7 天" }).click();
    await p.locator('.insight-scrub[max="6"]').waitFor({ state: "attached" });
    await p.locator(".insight-scrub").press("Home");
    assert.equal(await p.locator(".insight-scrub").inputValue(), "0");
    await p.getByRole("button", { name: "作品访问", exact: true }).click();
    await p.getByRole("heading", { name: "作品访问趋势" }).waitFor();
    await p.getByRole("checkbox", { name: "对比上期" }).uncheck();
    assert.equal(await p.locator(".insight-key span").count(), 1);
    await p.locator(".insight-ranks").getByRole("button", { name: "作品", exact: true }).click();
    assert.equal(
      await p.locator(".insight-ranks tbody a").getAttribute("href"),
      "/projects/nightlog",
    );
    await p.getByRole("button", { name: "近 90 天" }).click();
    await p.locator('.insight-scrub[max="89"]').waitFor({ state: "attached" });
    await p.evaluate(() => localStorage.setItem("actify-studio-theme", "1"));
    await p.goto("/admin/insights?days=7");
    await p.locator('.cabin-studio[data-theme="light"]').waitFor();
    await shot("insight-day");
    await p.setViewportSize({ width: 375, height: 812 });
    await wait(250);
    await fits();
    await shot("insight-mobile");
    await p.locator(".insight-people a").click();
    await p.waitForURL("**/admin/feedback?comments=review");
    await p.goto("/notes");
    assert.equal(await p.locator(".note-entry").count(), 12);
    await p.locator("a[rel=next]").click();
    await p.waitForURL("**/notes?page=2");
    await fits();
    await p.goto("/zh/blog");
    await p.locator("#blog h3").first().waitFor();
    assert.equal(await p.locator("#blog h3").count(), 12);
    await p.keyboard.press("Control+k");
    const search = p.locator('dialog[open] input[type="search"]');
    const results = p.locator("dialog[open] a.hit");
    await results.nth(10).waitFor();
    const searchTop = (await search.boundingBox()).y;
    await search.fill("灯塔标记");
    await p.waitForFunction(() => document.querySelectorAll("dialog[open] a.hit").length === 1);
    await wait(300);
    assert.ok(Math.abs((await search.boundingBox()).y - searchTop) < 2);
    await search.fill("NoMatchingSearchResult");
    await p.locator("dialog[open]").getByText("没有匹配的内容", { exact: true }).waitFor();
    assert.ok(Math.abs((await search.boundingBox()).y - searchTop) < 2);
    // Chromium consumes Escape to clear non-empty native search inputs first.
    await search.fill("");
    await p.keyboard.press("Escape");
    await search.waitFor({ state: "hidden" });
    await p.locator("a[rel=next]").click();
    await p.waitForURL("**/zh/blog?page=2");
    await p.getByText("旅行日记 · 第 13 期", { exact: true }).first().waitFor();
    await fits();
    await p.goto("/zh/blog/category/indie?tag=" + encodeURIComponent("像素画"));
    await p.locator("#blog [name=q]").fill("灯塔标记");
    await p.locator("#blog [name=year]").selectOption("2026");
    await p.locator("#blog button[type=submit]").click();
    await p.waitForURL(/q=.+year=2026/);
    await p.getByText(titles[8], { exact: true }).first().waitFor();
    assert.equal(await p.locator("#blog h3").count(), 1);
    await fits();
    await shot("insight-archive-phone");
    await p.setViewportSize({ width: 1320, height: 920 });
    await p.goto("/zh/blog?year=2025&q=" + encodeURIComponent("日记"));
    await shot("insight-archive");
    await p.locator("a[rel=next]").click();
    await p.waitForURL(/page=2/);
    const url = new URL(p.url());
    assert.equal(url.searchParams.get("year"), "2025");
    assert.equal(url.searchParams.get("q"), "日记");
    assert.equal(await p.locator('#blog time:not([datetime^="2025"])').count(), 0);
    await p.goto("/zh/blog?q=NoMatchingPosts");
    await p.getByText("没有匹配的文章", { exact: true }).waitFor();
    await p.goto("/zh/blog?page=2");
    assert.match(
      await p.locator('link[rel="canonical"]').getAttribute("href"),
      /\/zh\/blog\?page=2$/,
    );
    await p.goto("/zh/blog/book-1");
    await p.locator("[data-paragraph]").first().waitFor({ state: "attached" });
    await p.evaluate(() => scrollTo(0, 700));
    await p.waitForFunction(() => scrollY > 630);
    await wait(120);
    await p.goto("/zh/reader");
    const localBooks = p.getByRole("button", { name: "本机收藏", exact: true });
    await localBooks.click();
    const shelf = p.locator('dialog[data-lake-panel="saved"]');
    await shelf.getByRole("button", { name: "最近阅读" }).click();
    await shelf.locator("a.hit").first().waitFor();
    assert.equal(await shelf.locator("a.hit").count(), 1);
    await shot("insight-bookshelf");
    await shelf.locator("a.hit").click();
    await p.waitForURL("**/zh/blog/book-1#resume");
    await p.waitForFunction(() => scrollY > 630 && scrollY < 760);
    await p.goto("/zh/reader");
    await localBooks.click();
    await shelf.getByRole("button", { name: "最近阅读" }).click();
    await shelf.getByRole("button", { name: "清空记录" }).click();
    await shelf.getByRole("button", { name: "确认清空进度" }).click();
    assert.equal(await p.evaluate(() => localStorage.getItem("reading:book-1:zh")), null);
    await db.query("TRUNCATE article_stats,comments");
    await p.goto("/admin/insights");
    await p.locator(".insight-quiet").waitFor();
    assert.equal(errors.length, 0);
    console.log(
      "PASS desktop mobile privacy admin periods chart navigation empty state archive filters notes and local resume",
    );
  }
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const end = once(server, "exit");
    server.kill();
    await end;
  }
  await test.cleanup();
}
