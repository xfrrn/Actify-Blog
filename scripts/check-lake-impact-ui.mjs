import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import { article, change, fixture } from "./lake-ai-fixture.mjs";
import { testInbox } from "./reader-inbox.mjs";
import { createContent } from "../src/lib/cms-store.ts";
import { emptyProject } from "../src/lib/cms-types.ts";
import { fromPublished } from "../src/lib/world/engine.ts";
import { begin, slot, decode, encode } from "../src/lib/world/open/save.ts";
import { launch, basin, canWalk } from "../src/lib/world/open/geography.ts";
import { Lake } from "../src/lib/world/open/simulation.ts";
import { location, aided, carrying, stamp } from "../src/lib/world/open/neighbors.ts";
import { hallSite } from "../src/lib/world/open/growth.ts";

const preview = process.argv[2] === "--preview";
const socket = createServer();
socket.listen(preview ? Number(process.argv[3] || 3233) : 0, "127.0.0.1");
await once(socket, "listening");
const port = socket.address().port,
  origin = "http://127.0.0.1:" + port;
await new Promise((r) => socket.close(r));
const { fake, stop } = await fixture();
const username = preview ? process.env.ADMIN_USERNAME : "lake-editor";
const password = preview ? process.env.ADMIN_PASSWORD : randomUUID();
let server, browser, page, inbox;
const shot = async (name) => {
  if (process.env.WORLD_SHOTS && page) {
    await wait(250);
    await page.screenshot({ path: process.env.WORLD_SHOTS + "/impact-" + name + ".png" });
  }
};
const publish = (c) => change(c, "publish", c.kind === "posts" ? { locale: "zh" } : {});
try {
  if (preview && process.argv.includes("--inbox")) inbox = await testInbox(port + 1);
  const series = "湖边的旧书修复室",
    project = "lake-lens";
  const bench = await publish(
    await change(await createContent("projects"), "save", {
      slug: project,
      data: {
        ...emptyProject(),
        status: "Live",
        name: "旧书翻译镜",
        description: { zh: "放大字迹，译读褪色的手稿。", en: "Read old manuscripts." },
      },
    }),
  );
  const archived = await publish(
    await change(await createContent("projects"), "save", {
      slug: "faded",
      data: {
        ...emptyProject(),
        status: "Archived",
        name: "湖上天气钟",
        description: { zh: "用一条刻度记下湖面的风向。", en: "Record the wind." },
      },
    }),
  );
  const reboot = await change(archived, "save", {
    slug: archived.slug,
    data: { ...archived.data, status: "Live" },
  });
  const book = await publish(
    await article("letters-1", "旧书里的第一张船票", { series, chapter: 1, project }),
  );
  await publish(await article("letters-2", "如何让墨水留在纸上", { series, chapter: 2 }));
  const third = await article("letters-3", "我给褪色的旧书做了一副翻译镜", {
    series,
    chapter: 3,
    project,
  });
  await publish(await article("sunset-note", "日落前在小屋喝杯茶", { category: "@life", note: true }));
  if (preview) {
    // Leave the third book and the reopening as drafts for the editor to compare.
    if (process.argv.includes("--bottles")) {
      // This branch runs only inside fixture()'s isolated preview database.
      const { bottleAction, moderate } = await import("../src/lib/drift/store.ts");
      const samples = [
        ["study", "sprout", "藏书林那本蓝皮书的第七页，夹着一片叶子。你会在书里留下什么？"],
        ["seo", "moon", "昨晚远灯港停了电，我第一次看清整条银河。你最近一次抬头看星星，是什么时候？"],
        ["ai", "sun", "观星台日出的时候，湖面变得像一大片橘子汽水。想把这一刻装进瓶子送给你。"],
        ["indie", "moon", "我在工坊里做了一盏不会熄灭的灯，想送给第一个夜航的人。"],
      ];
      for (const [shore, seal, body] of samples) {
        const { landed } = await bottleAction(randomUUID(), {
          action: "cast",
          body: "【试玩样信】" + body,
          shore,
          seal,
          nonce: randomUUID(),
          locale: "zh",
        });
        if (shore === "indie") await moderate({ id: landed, version: 1, status: "hidden" });
      }
    }
    const titles = ["第一次出海", "穿过浅滩", "沿岸的星空", "灯塔亮起来了", "雨夜的引航船"];
    for (const [i, title] of titles.entries()) {
      await publish(
        await article("harbor-" + (i + 1), title, {
          category: "@seo",
          series: "远灯航海志",
          chapter: i + 1,
        }),
      );
    }
  }
  const { PATH, Path, SystemRoot, TEMP, TMP, HOME, DATABASE_URL } = process.env;
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      cwd: process.env.WORLD_TEST_BUILD || process.cwd(),
      windowsHide: true,
      stdio: "ignore",
      env: {
        ...inbox?.env,
        PATH: PATH || Path,
        SystemRoot,
        TEMP,
        TMP,
        HOME,
        DATABASE_URL,
        SITE_ORIGIN: origin,
        ADMIN_USERNAME: username,
        ADMIN_PASSWORD: password,
        NODE_ENV: "production",
        MEDIA_STORAGE: "local",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Local server exited");
    if ((await fetch(origin + "/icon").catch(() => null))?.ok) break;
    await wait(150);
  }
  if (preview) {
    console.log(
      "Loopback only, isolated fictional content, model disabled",
      origin + "/zh/world",
      origin + "/admin/posts/" + third.id,
      origin + "/admin/projects/" + reboot.id,
    );
    await Promise.race([once(process, "SIGINT"), once(process, "SIGTERM"), once(server, "exit")]);
  } else if (process.argv.includes("--motion") || process.argv.includes("--appearance")) {
    const { checkMotion } = await import("./check-motion.mjs");
    browser = await chromium.launch({
      channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
    });
    if (process.argv.includes("--appearance")) {
      const { checkAppearance } = await import("./check-appearance.mjs");
      await checkAppearance(browser, origin, username, password, third.id);
    } else await checkMotion(browser, origin, username, password);
    assert.equal(fake.requests.length, 0);
  } else {
    browser = await chromium.launch({
      channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
    });
    const errors = [];
    const ctx = await browser.newContext({
      baseURL: origin,
      viewport: { width: 1400, height: 980 },
      extraHTTPHeaders: { Origin: origin },
      reducedMotion: "reduce",
    });
    page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 130)));
    page.setDefaultTimeout(7500);
    const endpoint = "/api/admin/lake/impact",
      data = { kind: "current", id: book.id };
    assert.equal((await ctx.request.post(endpoint, { data })).status(), 401);
    assert.equal(
      (await ctx.request.post("/api/admin/login", { data: { username, password } })).status(),
      200,
    );
    assert.equal(
      (
        await ctx.request.post(endpoint, { data, headers: { Origin: "https://example.invalid" } })
      ).status(),
      403,
    );
    const d = page.getByRole("dialog", { name: "世界影响预览" });
    const button = page.getByRole("button", { name: "世界影响预览", exact: true });
    async function openImpact(expected) {
      const result = page.waitForResponse((r) => r.url().endsWith(endpoint));
      await button.click();
      const res = await result;
      assert.equal(res.status(), 200);
      await d.getByText(expected).first().waitFor();
      assert.ok(await d.evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
      assert.equal(await d.locator("canvas").count(), 1);
      return res.json();
    }
    const close = async () => {
      await page.keyboard.press("Escape");
      await d.waitFor({ state: "hidden" });
    };
    await page.goto("/admin/posts/" + third.id);
    await page.getByLabel("文章标题", { exact: true }).fill("褪色的船票上，还藏着什么？");
    const report = await openImpact(/装订铺/);
    assert.equal(report.end.title, "褪色的船票上，还藏着什么？");
    assert.equal(report.end.position, 3);
    assert.equal(report.end.series.size, 3);
    assert.equal(report.connections[0].name, "阿川");
    assert.equal(fake.requests.length, 0);
    await shot("article");
    await close();
    await page.setViewportSize({ width: 390, height: 844 });
    await openImpact(/装订铺/);
    await shot("mobile");
    await close();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole("button", { name: "保存草稿", exact: true }).click();
    await page.locator(".draft-save").filter({ hasText: "已保存" }).waitFor();
    await page.goto("/admin/projects/" + reboot.id);
    const pc = await openImpact(/工坊复燃/);
    assert.equal(pc.end.yield, "铜矿");
    await shot("reopen-phone");
    await close();
    await page.setViewportSize({ width: 1380, height: 940 });
    await openImpact(/工坊复燃/);
    await shot("reopen");
    await close();
    await page.goto("/admin/lake");
    await page.getByLabel("选择已发布内容").selectOption(book.id);
    const existing = await openImpact(/共读书架/);
    assert.equal(existing.end.series.size, 2);
    await shot("current");
    await close();
    console.log(
      "PASS authenticated preview, origin guard, unsaved article, project reopen, published record, mobile dialog",
    );
    await page.goto("/admin/posts/" + third.id);
    assert.equal(await page.getByLabel("文章标题", { exact: true }).inputValue(), report.end.title);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "发布", exact: true }).click();
    await page.getByRole("button", { name: "发布更新", exact: true }).waitFor();
    const published = await (
      await ctx.request.post(endpoint, { data: { id: third.id, kind: "current" } })
    ).json();
    assert.deepEqual(published.end, report.end);
    assert.deepEqual(
      published.connections,
      report.connections.map((c) => ({ ...c, new: false })),
    );
    console.log(
      "PASS editor publish button, preview and published landmark, reward, chapter, resident and links match",
    );
    const entries = await (await ctx.request.get("/api/world?lang=zh")).json();
    const b = basin(fromPublished(entries)),
      s = begin(b, 46, Date.now()),
      g = new Lake(b, s);
    const e = g.growth.items.get("post-" + book.slug),
      z = g.growth.items.get("work-" + bench.slug);
    assert.equal(g.growth.items.get("post-" + third.slug).index + 1, report.end.position);
    const root = page.locator(".o-world[data-ready=true]");
    async function open(path = "/zh/world") {
      await page.goto(path);
      await root.waitFor();
      await wait(320);
    }
    async function read() {
      return decode(
        await page.evaluate((k) => {
          window.dispatchEvent(new Event("blur"));
          return JSON.parse(localStorage.getItem(k));
        }, slot),
      );
    }
    async function reach(save, target) {
      const { l, pos } =
        target === "hall"
          ? {
              l: b.lookup.get("study"),
              pos: { x: b.lookup.get("study").x + hallSite.x, y: b.lookup.get("study").y + hallSite.y },
            }
          : location(g, target);
      assert.ok(canWalk(l, pos));
      Object.assign(save, {
        room: false,
        sailing: false,
        at: { x: pos.x, y: pos.y + 10 },
        boat: launch(l),
        port: l.key,
        stamp: Date.now(),
      });
      await page.goto("/icon");
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [slot, encode(save)]);
      await open();
    }
    const press = async (k) => {
      await page.keyboard.press(k);
      await wait(160);
    };
    const choose = async (label) => {
      await page.locator("dialog[open] .o-choice").filter({ hasText: label }).first().click();
      await wait(130);
    };
    await open();
    await press("j");
    await choose("湖畔新事");
    await choose(e.title);
    await choose("标记方向");
    let active = await read();
    assert.equal(active.mail.find, e.id);
    active.bag.wood = 1;
    await reach(active, e);
    await shot("shore");
    await press("e");
    await shot("letter");
    await choose("帮一把");
    assert.ok(aided(await read(), e));
    await press("Escape");
    await reach(await read(), e);
    await press("e");
    await choose("捎口信");
    await choose(z.title);
    await choose("接下口信");
    const bag = await read();
    g.s = bag;
    const r = carrying(g);
    assert.equal(r.to, z);
    await reach(bag, z);
    await press("e");
    await choose("转达");
    await shot("delivered");
    assert.ok((await read()).flags[stamp(r.bond)]);
    await press("Escape");
    await reach(await read(), z);
    await press("e");
    await choose("工坊出品");
    assert.equal((await read()).bag.tea, 1);
    await reach(await read(), "hall");
    assert.equal(await root.getAttribute("data-target"), "hall");
    await press("e");
    await shot("bindery");
    await choose("热果茶");
    assert.equal((await read()).bag.tea, 2);
    await open("/world");
    await page.setViewportSize({ width: 375, height: 790 });
    await press("j");
    await choose("Lake life");
    await shot("journal-en");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    assert.equal(fake.requests.length, 0);
    console.log(
      "PASS game journal, bearing, resident help, carry, delivery flags, stock, reload and EN mobile",
    );
  }
} catch (e) {
  await shot("failure").catch(() => {});
  console.error(
    e.name,
    e.message.split("\n")[0].slice(0, 150),
    e.stack?.split("\n").find((l) => l.includes(" at ") && /check-(appearance|motion|lake-impact-ui)\.mjs/.test(l)),
  );
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server && server.exitCode === null) {
    server.kill();
    await once(server, "exit").catch(() => {});
  }
  await inbox?.stop();
  await stop();
}
