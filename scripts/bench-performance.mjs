// Node 24, after next build. Only disposable local databases and local browser traffic.
import { testDatabase } from "./postgres-test.mjs";
import { database } from "../src/lib/cms-db.ts";
import { emptyTranslation } from "../src/lib/cms-types.ts";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir, cpus } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const diagnostic = process.argv[2] === "diagnostic";
const phone = process.argv[2] === "phone";
const touch = process.argv[2] === "touch";
const narrow = phone || touch || process.argv[2] === "narrow";
const rounds = diagnostic ? 1 : narrow ? Number(process.argv[4] || 3) : Number(process.argv[2] || 4),
  output = process.argv[3];
assert.ok(Number.isInteger(rounds) && rounds > 0, "Expected a positive number of rounds");
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
if (
  !["localhost", "127.0.0.1", "[::1]"].includes(
    new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL).hostname,
  )
)
  throw Error("Local PostgreSQL only");
const db = await testDatabase();
const root = await mkdtemp(join(tmpdir(), "actify-perf-"));
let browser,
  server,
  phase = "seed";
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const vitals = await readFile(
  "node_modules/next/dist/compiled/web-vitals/web-vitals.js",
  "utf8",
);
const init = `(()=>{
 const module={exports:{}},__dirname="";
 ${vitals}
 const out=window.__bench={frames:[],long:[],scores:{},resets:0,shifts:[]};
 new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)out.shifts.push([e.value,e.sources.slice(0,2).map(a=>a.node?.nodeName+"."+a.node?.className?.toString().slice(0,30))])}).observe({type:"layout-shift",buffered:true});
 for(const key of ["LCP","INP","CLS","FCP","TTFB"])module.exports["on"+key](m=>{out.scores[key]=m.value},{reportAllChanges:true});
 new PerformanceObserver(l=>{for(const e of l.getEntries())out.long.push(Math.round(e.duration))}).observe({type:"longtask",buffered:true});
 const prop=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,"width");
 Object.defineProperty(HTMLCanvasElement.prototype,"width",{...prop,set(v){if(this.id==="lake")out.resets++;prop.set.call(this,v)}});
 let last=0;
 function frame(t){if(last)out.frames.push(t-last);last=t;requestAnimationFrame(frame)}
 requestAnimationFrame(frame);
 document.addEventListener("click",()=>out.clicked=performance.now(),true);
})();`;
const result = { runs: [], cpu: cpus()[0].model, mode: process.argv[2] || "default" };
const ms = (n) => Math.round(n * 10) / 10;
try {
  const pool = await database();
  for (let i = 0; i < 24; i++) {
    const text = Array.from({ length: i === 0 ? 48 : 8 }, (_, j) =>
      [
        "## 第 " + (j + 1) + " 节 · 性能与阅读",
        "段落 " +
          i +
          "-" +
          j +
          "。为一篇真实的长文章留出空间，记录页面的渲染、搜索和阅读过程。**性能测试** 与 [链接](/blog) 的对照。".repeat(
            3,
          ),
        j % 3 === 0
          ? '~~~js title="metrics.js"\nconst sample = [1, 2, 3];\nconsole.log(sample.map(n => n * ' +
            (j + 1) +
            "));\n~~~"
          : "",
        j === 0 ? "![插图](/projects/actify-portfolio.png)" : "",
        j === 6 && !i ? "onlyneedle" : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
    ).join("\n\n");
    const value = {
      zh: {
        ...emptyTranslation(),
        date: "2026-11-" + (28 - i),
        title: "湖畔手记 " + i,
        description: "交互与排版测试 " + i,
        category: i % 2 ? "@indie" : "@seo",
        tags: ["PerfLab", "tag" + i],
        content: text,
      },
    };
    if (!i) result.slug = "lab-0";
    await pool.query(
      "INSERT INTO content(id,kind,slug,data,published,updated_at) VALUES($1,'posts',$2,$3,$3,$4)",
      [randomUUID(), "lab-" + i, value, new Date().toISOString()],
    );
  }
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  socket.close();
  const origin = "http://127.0.0.1:" + port;
  const env = {
    ...process.env,
    NODE_ENV: "production",
    SITE_ORIGIN: origin,
    MEDIA_STORAGE: "local",
    DATA_DIR: root,
    PLAUSIBLE_DOMAIN: "",
    PLAUSIBLE_ORIGIN: "",
    ADMIN_USERNAME: "local-bench",
    ADMIN_PASSWORD: randomUUID(),
  };
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    { env, stdio: "ignore", windowsHide: true },
  );
  phase = "warm";
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(origin + "/sitemap.xml")).ok) break;
    } catch {}
    await sleep(200);
  }
  async function measure(path) {
    const start = performance.now(),
      r = await fetch(origin + path, {
        headers: { cookie: "site-language=zh" },
      }),
      ttfb = performance.now() - start;
    const body = await r.arrayBuffer();
    assert.equal(r.status, 200, path);
    return {
      ttfb: ms(ttfb),
      end: ms(performance.now() - start),
      bytes: body.byteLength,
    };
  }
  const routes = [
    "/",
    "/zh/blog",
    "/zh/blog/lab-0",
    "/api/discover?q=onlyneedle",
    "/zh/blog/category/seo",
    "/zh/blog?tag=PerfLab",
    "/sitemap.xml",
  ];
  async function network() {
    const stats = {};
    for (const path of routes) stats[path] = await measure(path);
    return stats;
  }
  result.first = await network();
  console.log(
    "first responses ms",
    Object.values(result.first).map((v) => v.end),
  );
  browser = await chromium.launch({
    channel: process.env.PERF_CHANNEL || "msedge",
  });
  result.browser = browser.version();
  for (let i = 0; i < rounds; i++) {
    const slow = narrow || i === 3,
      run = { throttle: slow && !phone ? 4 : 1, http: await network(), errors: [] };
    const ctx = await browser.newContext({
      viewport: { width: slow ? 390 : 1360, height: 880 },
      deviceScaleFactor: touch ? 2 : 1,
      isMobile: touch,
      hasTouch: touch,
    });
    await ctx.addCookies([{ url: origin, name: "site-language", value: "zh" }]);
    if (!diagnostic) await ctx.addInitScript({ content: init });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => {
      run.errors.push(e.name + " " + e.message.slice(0, 90));
      console.log(e.stack?.slice(0, 200));
    });
    let searches = 0,
      documents = 0;
    page.on("request", (r) => {
      if (r.resourceType() === "document") documents++;
      if (r.url().includes("/api/discover")) searches++;
    });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Performance.enable");
    if (run.throttle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: run.throttle });
    const snap = async () => {
      const { metrics } = await cdp.send("Performance.getMetrics");
      return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
    };
    const heap = async () => {
      await cdp.send("HeapProfiler.collectGarbage");
      const m = await snap();
      return [ms(m.JSHeapUsedSize / 1048576), m.Nodes, m.JSEventListeners];
    };
    const stats = async () =>
      page.evaluate(() => {
        const { scores, long, resets } = window.__bench;
        const res = performance.getEntriesByType("resource");
        const bytes = (xs) => xs.reduce((s, e) => s + e.encodedBodySize, 0);
        return {
          scores,
          long,
          resets,
          shifts: window.__bench.shifts,
          dom: document.getElementsByTagName("*").length,
          js: bytes(res.filter((e) => e.name.includes(".js"))),
          css: bytes(res.filter((e) => e.name.includes(".css"))),
          fonts: bytes(res.filter((e) => e.name.includes("woff"))),
          requests: res.length,
          nav: performance.getEntriesByType("navigation")[0].responseStart,
        };
      });
    async function segment(fn) {
      const before = await snap();
      await page.evaluate(() => (window.__bench.frames = []));
      await fn();
      await sleep(100);
      const frames = await page.evaluate(() => window.__bench.frames.slice(1));
      const after = await snap();
      const delta = (k) => ms((after[k] - before[k]) * 1000);
      const sorted = frames.slice().sort((a, b) => a - b);
      return {
        fps: ms((1000 * frames.length) / frames.reduce((a, b) => a + b, 0)),
        p95: ms(sorted[Math.floor(0.95 * frames.length)] || 0),
        over33: frames.filter((n) => n > 33.5).length,
        script: delta("ScriptDuration"),
        layout: delta("LayoutDuration"),
        style: delta("RecalcStyleDuration"),
        task: delta("TaskDuration"),
        layouts: after.LayoutCount - before.LayoutCount,
      };
    }
    const activate = (target) => (touch ? target.tap() : target.click());
    const close = async () => {
      const b = page.locator('dialog[open] [aria-label="关闭"]');
      if (await b.count()) await activate(b.first());
      else await page.keyboard.press("Escape");
      await page.locator("dialog[open]").first().waitFor({ state: "hidden" });
    };
    const click = (sel) => activate(page.locator(sel).first());
    const nav = async (sel, target) => {
      await click(sel);
      await page.waitForFunction((s) => !!document.querySelector(s), target);
      return page.evaluate(async () => {
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
        return Math.round(performance.now() - window.__bench.clicked);
      });
    };
    if (diagnostic) {
      const sample = async () => {
        await cdp.send("HeapProfiler.collectGarbage");
        const m = await snap();
        return {
          mb: ms(m.JSHeapUsedSize / 1048576),
          nodes: m.Nodes,
          listeners: m.JSEventListeners,
        };
      };
      await page.goto(origin + "/zh/blog/lab-0");
      await page.waitForSelector("code.shiki", { state: "attached" });
      await sleep(600);
      const progress = async (percent) =>
        page.evaluate(async (percent) => {
          scrollTo({
            top:
              (document.documentElement.scrollHeight - innerHeight) * percent,
            behavior: "instant",
          });
          await new Promise((done) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => requestAnimationFrame(done)),
            ),
          );
          const bar = document.querySelector(".lake-progress");
          return Number(
            new DOMMatrix(getComputedStyle(bar).transform).a.toFixed(3),
          );
        }, percent);
      const readings = [
        await progress(0),
        await progress(0.5),
        await progress(1),
      ];
      console.log("progress", readings);
      assert.ok(Math.abs(readings[1] - 0.5) < 0.035);
      await page.emulateMedia({ reducedMotion: "reduce" });
      const fallback = await progress(0.3);
      console.log("reduced motion", fallback);
      assert.ok(Math.abs(fallback - 0.3) < 0.035);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await progress(0);
      const memory = [await sample()];
      for (let n = 0; n < 10; n++) {
        for (let j = 0; j < 10; j++) {
          await page.keyboard.press("Control+k");
          await page.locator("dialog[open] input").first().waitFor();
          await page.keyboard.press("Escape");
          await page
            .locator("dialog[open]")
            .first()
            .waitFor({ state: "hidden" });
        }
        await sleep(600);
        memory.push(await sample());
      }
      await sleep(2400);
      memory.push(await sample());
      const workers = page.workers().length;
      console.log("memory", memory, "workers", workers);
      const path = "/api/admin/posts";
      const login = await ctx.request.post(origin + "/api/admin/login", {
        data: { username: env.ADMIN_USERNAME, password: env.ADMIN_PASSWORD },
        headers: { Origin: origin },
      });
      assert.equal(login.status(), 200);
      const sizes = [];
      for (const q of ["", "?view=cards"]) {
        const response = await ctx.request.get(origin + path + q);
        assert.equal(response.status(), 200);
        sizes.push((await response.body()).length);
      }
      console.log("admin bytes", sizes);
      const deliveries = new Map();
      ctx.on("requestfinished", async (req) => {
        if (req.resourceType() === "script" || req.url().includes(".js")) {
          try {
            const size = (await req.sizes()).responseBodySize;
            if (size > 0) deliveries.set(req.url(), size);
          } catch {}
        }
      });
      await page.goto(origin + "/zh/blog/lab-0");
      await page.waitForSelector("code.shiki span", { state: "attached" });
      await sleep(600);
      const workerScripts = await Promise.all(
        page.workers().map((w) =>
          w.evaluate(() =>
            performance.getEntriesByType("resource").map((r) => ({
              name: r.name.split("/").at(-1),
              bytes: r.encodedBodySize,
            })),
          ),
        ),
      );
      const resources = await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .filter((e) => e.name.includes(".js"))
          .map((e) => e.name.split("/").at(-1)),
      );
      const extra = workerScripts
        .flat()
        .filter((e) => !resources.includes(e.name))
        .reduce((a, e) => a + e.bytes, 0);
      console.log(
        "worker resources not in main",
        extra,
        workerScripts.flat().length,
        "script requests",
        deliveries.size,
      );
      const data = {
        memory,
        readings,
        fallback,
        sizes,
        workers,
        extra,
        workerScripts,
        errors: run.errors,
      };
      phase = "map";
      await page.goto(origin);
      await page.waitForFunction(
        () => document.querySelector("#spot-home")?.style.left,
      );
      for (const width of [1360, 390, 768, 390, 1360]) {
        await page.setViewportSize({ width, height: 880 });
        await sleep(200);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth),
          width,
        );
        const btn = page
          .locator(".lake-nav button:visible,.actions .mobile:visible")
          .last();
        await btn.click();
        await page.locator("dialog[open] .lake-map canvas").first().waitFor();
        await page.keyboard.press("Escape");
        await page.waitForSelector("dialog[open]", { state: "hidden" });
      }
      phase = "theme";
      await click('[aria-label="湖畔场景"]');
      const isLight = () =>
        page.evaluate(() =>
          document.querySelector(".lake").classList.contains("day"),
        );
      const old = await isLight();
      for (let k = 0; k < 10; k++) {
        await click('dialog[open] .appearance button:not(.chosen):not(:last-child)');
        // Native view transitions commit the change asynchronously.
        await page.waitForFunction(
          (light) => document.querySelector(".lake").classList.contains("day") === light,
          k % 2 ? old : !old,
        );
        assert.equal(await isLight(), k % 2 ? old : !old);
      }
      await page.getByRole("button", { name: "暂停动画" }).click();
      const pixel = () =>
        page.evaluate(() => document.getElementById("lake").toDataURL());
      await sleep(120);
      const st = await pixel();
      await sleep(300);
      assert.ok(st === (await pixel()));
      await page.getByRole("button", { name: "播放动画" }).click();
      await sleep(300);
      assert.ok(st !== (await pixel()));
      await close();
      phase = "typeahead";
      await page.keyboard.press("Control+k");
      const box = page.locator("dialog[open] input[type=search]");
      for (const q of ["none", "only", "not-in-the-post", "onlyneedle"])
        await box.fill(q);
      await page.waitForSelector("dialog[open] mark");
      await sleep(250);
      assert.equal(await page.locator("dialog[open] .hit").count(), 1);
      await close();
      phase = "rapid route";
      await click('a[href="/zh/blog"]:visible,a[href="/blog"]:visible');
      for (let i = 0; i < 5; i++) {
        await click('a[href$="/blog/lab-0"]');
        await page.waitForSelector("code.shiki span", { state: "attached" });
        assert.equal(page.workers().length, 1);
        await page.goBack();
        await page.waitForSelector(".archive-categories");
        await sleep(120);
        assert.equal(page.workers().length, 0);
      }
      phase = "no worker";
      await page.addInitScript(() =>
        Object.defineProperty(window, "Worker", { value: undefined }),
      );
      await page.goto(origin + "/zh/blog/lab-0");
      await page.waitForSelector("code.shiki span", { state: "attached" });
      assert.equal(page.workers().length, 0);
      assert.deepEqual(run.errors, []);
      console.log(
        "Map, widths, theme, pause, rapid search, 5 consecutive navigations, worker cleanup and fallback passed",
      );
      if (output) await writeFile(output, JSON.stringify(data, null, 2));
      await ctx.close();
      continue;
    }
    phase = "home";
    await page.goto(origin);
    await page.waitForFunction(
      () => document.querySelector("#spot-home")?.style.left,
    );
    await sleep(slow ? 1300 : 800);
    run.home = await stats();
    console.log("home", i, run.home.scores, run.home.long, run.home.resets);
    run.idle = await segment(() => sleep(1000));
    phase = "theme";
    if (!slow) {
      run.resize = await segment(async () => {
        for (let j = 0; j < 16; j++) {
          await page.setViewportSize({
            width: 1360 - (j % 8) * 50,
            height: 880,
          });
          await sleep(24);
        }
        await page.setViewportSize({ width: 1360, height: 880 });
        await sleep(220);
      });
      run.resized = (await stats()).resets;
      await click('[aria-label="湖畔场景"]');
      for (let j = 0; j < 4; j++)
        await click('dialog[open] .appearance button:not(.chosen):not(:last-child)');
      await close();
    }
    phase = "search";
    if (touch) await click('.bar [aria-label="站内搜索"]');
    else await page.keyboard.press("Control+k");
    const search = page.locator('dialog[open] input[type="search"]');
    await search.waitFor();
    const t = performance.now();
    await search.fill("onlyneedle");
    await page.locator("dialog[open] mark").first().waitFor();
    run.search = ms(performance.now() - t);
    run.searches = searches;
    await close();
    phase = "tag";
    if (!slow) {
      const tag = page.locator('a[href*="tag=PerfLab"]');
      if (await tag.count()) {
        run.tag = await nav('a[href*="tag=PerfLab"]', ".archive-categories");
        await page.goBack();
        await page.waitForFunction(
          () => document.querySelector("#spot-home")?.style.left,
        );
      }
    }
    phase = "archive";
    run.toList = await nav(
      'a[href="/zh/blog"]:visible,a[href="/blog"]:visible',
      ".archive-categories",
    );
    run.category = await nav(
      '.archive-categories a[href*="/category/seo"]',
      '.archive-categories a[href*="/category/seo"][aria-current="page"]',
    );
    phase = "detail";
    run.toPost = await nav('a[href$="/blog/lab-0"]', "main#blog article");
    // On narrow screens, do not require a grammar to load before reading.
    await page
      .locator(slow ? "article pre code" : "code.shiki")
      .first()
      .waitFor({ state: "attached" });
    await sleep(slow ? 1300 : 600);
    run.routeStats = await stats();
    run.highlightedBeforeScroll = await page.locator("code.shiki").count();
    run.documents = documents;
    console.log(
      "route",
      run.toList,
      run.category,
      run.toPost,
      "search",
      run.search,
      "doc",
      documents,
    );
    phase = "scroll";
    run.scroll = await segment(async () => {
      await page.evaluate(async () => {
        const top = document.documentElement.scrollHeight - innerHeight;
        let start = performance.now();
        await new Promise((done) => {
          function step(t) {
            const p = Math.min(1, (t - start) / 1800);
            window.scrollTo({ top: top * p, behavior: "instant" });
            if (p === 1) done();
            else requestAnimationFrame(step);
          }
          requestAnimationFrame(step);
        });
      });
    });
    run.highlighted = await page.locator("code.shiki").count();
    await page
      .locator("code.shiki span")
      .first()
      .waitFor({ state: "attached" });
    phase = "image and toc";
    await click("main#blog article img");
    await page.locator("dialog[open] img").first().waitFor();
    await close();
    const outline = page.locator("details.read-outline");
    if (!(await outline.evaluate((el) => el.open))) await activate(outline.locator("summary"));
    await activate(outline.locator("a").first());
    await page.waitForFunction(() => location.hash.startsWith("#section-"));
    await sleep(550);
    run.article = await stats();
    run.highlightedAfterSettling = await page.locator("code.shiki").count();
    if (touch) {
      // Outside the measured sequence, revisit skipped code in both directions.
      phase = "revisit code";
      const blocks = page.locator("article pre");
      assert.equal(await blocks.count(), 16);
      assert.equal(await page.locator("article [node]").count(), 0);
      for (const index of [15, 8, 0]) {
        const block = blocks.nth(index);
        await block.scrollIntoViewIfNeeded();
        await block.locator("code.shiki span").first().waitFor({ state: "attached" });
        assert.match(await block.textContent(), new RegExp("n \\* " + (index * 3 + 1) + "\\)"));
      }
      await page.locator("#para-4 [data-paragraph]").tap();
      await page.waitForFunction(() => location.hash === "#para-4");
      assert.equal(await page.locator("#para-4").count(), 1);
      assert.equal(documents, 1);
    }
    phase = "memory";
    if (i === 0 && !slow) {
      run.heap = [await heap()];
      for (let cycle = 0; cycle < 3; cycle++) {
        for (let k = 0; k < 5; k++) {
          await page.keyboard.press("Control+k");
          await search.waitFor();
          await close();
        }
        await sleep(430);
        run.heap.push(await heap());
      }
    }
    phase = "direct article";
    await page.goto(origin + "/zh/blog/lab-0");
    // Keep the direct visit comparable to the client navigation above.
    await page
      .locator(slow ? "article pre code" : "code.shiki")
      .first()
      .waitFor({ state: "attached" });
    await sleep(slow ? 1400 : 900);
    run.direct = await stats();
    phase = "admin";
    if (!slow) {
      const login = await ctx.request.post(origin + "/api/admin/login", {
        data: { username: env.ADMIN_USERNAME, password: env.ADMIN_PASSWORD },
        headers: { Origin: origin },
      });
      assert.equal(login.status(), 200);
      const aStart = performance.now();
      await page.goto(origin + "/admin/posts");
      await page.waitForSelector('a[href*="/admin/posts/"]');
      run.adminList = ms(performance.now() - aStart);
      await sleep(300);
      run.admin = await stats();
      run.toEditor = await nav('a[href*="/admin/posts/"]', ".cm-editor");
      await sleep(600);
      run.editor = await stats();
    }
    await ctx.close();
    assert.deepEqual(run.errors, []);
    result.runs.push(run);
    if (output) await writeFile(output, JSON.stringify(result, null, 2));
    console.log(
      i,
      "resize",
      run.resize?.task,
      "scroll",
      run.scroll.fps,
      "vitals",
      run.article.scores,
      "editor",
      run.toEditor,
      "errors",
      run.errors,
    );
  }
} catch (e) {
  console.error(phase, e.name, e.message.slice(0, 360));
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const exit = once(server, "exit");
    server.kill();
    await exit;
  }
  await db.cleanup();
  await rm(root, { recursive: true, force: true });
}
