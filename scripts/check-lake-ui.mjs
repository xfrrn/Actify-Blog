import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import { article, change, fixture, sample } from "./lake-ai-fixture.mjs";
import { processStory } from "../src/lib/lake-ai/worker.ts";
import { desk } from "../src/lib/lake-ai/service.ts";
import { fromPublished } from "../src/lib/world/engine.ts";
import { begin, slot, decode, encode } from "../src/lib/world/open/save.ts";
import { launch, basin, canWalk } from "../src/lib/world/open/geography.ts";
import { Lake } from "../src/lib/world/open/simulation.ts";
import { advanceTale, progress, waypoint } from "../src/lib/world/open/legends.ts";

const preview = process.argv[2] === "--preview";
const server = createServer();
server.listen(preview ? Number(process.argv[3] || 3231) : 0, "127.0.0.1");
await once(server, "listening");
const port = server.address().port;
await new Promise((resolve) => server.close(resolve));
const origin = "http://127.0.0.1:" + port;
const { key, fake, setup, stop } = await fixture();
const username = preview ? process.env.ADMIN_USERNAME : "local-operator",
  password = preview ? process.env.ADMIN_PASSWORD : randomUUID();
const publish = (post) => change(post, "publish", { locale: "zh" });
let next, br, current;
const shot = async (name, page = current) => {
  if (!process.env.WORLD_SHOTS) return;
  await wait(300);
  await page.screenshot({ path: process.env.WORLD_SHOTS + "/story-" + name + ".png", fullPage: true });
};
async function start() {
  const { Path, PATH, SystemRoot, TEMP, TMP, HOME, LAKE_AI_MASTER_KEY, LAKE_AI_BASE_URL, DATABASE_URL } =
    process.env;
  next = spawn(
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
        LAKE_AI_MASTER_KEY,
        LAKE_AI_BASE_URL,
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
    if (next.exitCode !== null) throw Error("Local Next.js server exited");
    if ((await fetch(origin + "/icon").catch(() => null))?.ok) return;
    await wait(150);
  }
  throw Error("Server timeout");
}
async function run() {
  await setup();
  const post = await publish(await article("lost-card"));
  if (preview) {
    await processStory();
    const job = (await desk()).jobs[0];
    assert.equal(job.status, "review");
    const { editStories } = await import("../src/lib/lake-ai/service.ts");
    await editStories({ action: "approve", id: job.id, version: job.version });
    await publish(
      await article("next-page", "借书簿里消失的第七个名字", {
        content: "我想找出借阅记录里被擦掉的那一行。",
      }),
    );
    await processStory();
  }
  await start();
  if (preview) {
    console.log("Loopback only · simulated provider · 1 playable, 1 awaiting review", origin);
    await new Promise((resolve) => {
      process.once("SIGINT", resolve);
      process.once("SIGTERM", resolve);
      next.once("exit", resolve);
    });
    return;
  }
  br = await chromium.launch({
    channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
  });
  const errors = [];
  const ctx = await br.newContext({
    baseURL: origin,
    viewport: { width: 1400, height: 920 },
    extraHTTPHeaders: { Origin: origin },
  });
  const p = (current = await ctx.newPage());
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.name));
  assert.equal((await ctx.request.get("/api/admin/lake")).status(), 401);
  const login = await ctx.request.post("/api/admin/login", { data: { username, password } });
  assert.equal(login.status(), 200);
  assert.equal(
    (
      await ctx.request.post("/api/admin/lake", {
        headers: { Origin: "https://invalid.example" },
        data: {},
      })
    ).status(),
    403,
  );
  const status = await ctx.request.get("/api/admin/lake");
  assert.equal(status.status(), 200);
  assert.ok(!(await status.text()).includes(key));
  for (let i = 0; i < 80 && (await desk()).jobs[0].status !== "review"; i++) await wait(250);
  assert.equal((await desk()).jobs[0].status, "review");
  assert.equal(fake.requests.length, 1);
  const list = async () => await (await fetch(origin + "/api/world?lang=zh")).json();
  assert.ok(!(await list())[0].legend);
  const nav = await p.goto("/admin/lake");
  assert.equal(nav.status(), 200);
  assert.ok(!(await nav.text()).includes(key));
  p.on("dialog", (dialog) => dialog.accept());
  await p.locator(".tale-job summary").first().click();
  await p.getByText("审核通过并入湖", { exact: true }).waitFor();
  await shot("review");
  await p.getByText("English", { exact: true }).first().click();
  await p.getByText("Tang the scribe", { exact: false }).first().waitFor();
  const beforeEdit = (await desk()).jobs[0];
  await p.getByRole("button", { name: "修订英文" }).click();
  const updatedThread = "An old brass ticket fell out of the ledger.";
  await p.getByLabel("后续线索").fill(updatedThread);
  assert.ok(await p.getByRole("button", { name: "刷新", exact: true }).isDisabled());
  await shot("edit");
  await p.setViewportSize({ width: 390, height: 844 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.getByRole("button", { name: "保存修订" }).click();
  await p.getByText("修订已保存，仍需审核后入湖。").waitFor();
  const afterEdit = (await desk()).jobs[0];
  assert.deepEqual(afterEdit.result.zh, beforeEdit.result.zh);
  assert.equal(afterEdit.result.en.thread, updatedThread);
  assert.equal(afterEdit.status, "review");
  assert.equal(fake.requests.length, 1);
  assert.ok(!(await list())[0].legend);
  await p.setViewportSize({ width: 1400, height: 920 });
  await p.getByText("审核通过并入湖", { exact: true }).click();
  await p.locator('[data-state="live"]').waitFor();
  await p.getByRole("button", { name: "生成设置" }).click();
  await p.getByLabel("创作自由度").selectOption("wild");
  await p.getByRole("button", { name: "保存设置" }).click();
  await p.getByText("生成设置已保存。").waitFor();
  assert.equal((await desk()).settings.creativity, "wild");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByRole("button", { name: "生成设置" }).click();
  await shot("admin-phone");
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await p.getByRole("button", { name: "取消", exact: true }).click();
  await p.setViewportSize({ width: 1160, height: 750 });
  const rows = await list(),
    b = basin(fromPublished(rows)),
    ref = rows[0].legend.ref;
  const g = new Lake(b, begin(b, 98, Date.now()));
  const tale = g.legends.get(ref);
  assert.ok(tale);
  assert.equal(advanceTale(g, tale, 0), false, "No remote acceptance");
  console.log(
    "PASS session, origin, secret masking, real queue, browser approval, translated preview and settings",
  );
  const root = ".o-world[data-ready=true]",
    dialog = "dialog[open]";
  const press = async (k) => {
    await p.keyboard.press(k);
    await wait(130);
  };
  const open = async (path = "/zh/world") => {
    await p.goto(path);
    await p.locator(root).waitFor();
    await wait(320);
  };
  const choose = async (text) => {
    await p
      .locator(dialog + " .o-choice")
      .filter({ hasText: text })
      .first()
      .click();
    await wait(150);
  };
  async function read() {
    return decode(
      await p.evaluate((k) => {
        window.dispatchEvent(new Event("blur"));
        return JSON.parse(localStorage.getItem(k));
      }, slot),
    );
  }
  async function checkpoint(save) {
    g.s = save;
    const { pos, l } = waypoint(g, tale);
    assert.ok(canWalk(l, pos), "walkable");
    Object.assign(save, {
      room: false,
      sailing: false,
      port: l.key,
      at: pos,
      boat: launch(l),
      stamp: Date.now(),
    });
    await p.goto("/icon");
    await p.evaluate(([k, raw]) => localStorage.setItem(k, raw), [slot, encode(save)]);
    await open();
  }
  async function interact() {
    for (let i = 0; i < 12; i++) {
      if ((await p.getAttribute(root, "data-target")) === "legend") {
        await press("e");
        return;
      }
      await press("q");
    }
    throw Error("No story marker");
  }
  await open();
  await press("j");
  await choose("湖上奇遇");
  await choose("看不懂的借书证");
  assert.equal(await p.locator(dialog).getByText("接下委托").count(), 0);
  await choose("标记方向");
  let s = await read();
  assert.equal(s.mail.errand, ref);
  await checkpoint(s);
  await shot("shore");
  await interact();
  await shot("request");
  await choose("接下委托");
  await choose("沿金色方向标出发");
  s = await read();
  assert.equal(progress(s, tale.story), 1);
  await checkpoint(s);
  await interact();
  assert.equal(
    await p
      .locator(dialog + " .o-choice")
      .filter({ hasText: "制作" })
      .first()
      .isDisabled(),
    true,
  );
  s.bag.wood = 2;
  await checkpoint(s);
  await interact();
  await choose("制作松脂译文镜");
  await choose("沿金色方向标出发");
  await p.reload();
  await p.locator(root).waitFor();
  s = await read();
  assert.equal(progress(s, tale.story), 2);
  assert.equal(s.bag.wood, 1);
  assert.equal(s.flags["gift.lens"], 1);
  await press("b");
  await p
    .locator(dialog)
    .getByText(/松脂译文镜/)
    .first()
    .waitFor();
  await press("Escape");
  await checkpoint(s);
  await interact();
  await choose("读出碑文");
  await choose("刻着船锚的那面");
  assert.equal(progress(await read(), tale.story), 2);
  await shot("puzzle");
  await choose("刻着铜钟的那面");
  await p
    .locator(dialog)
    .getByText(/六户人家/)
    .first()
    .waitFor();
  await shot("ending");
  const final = await read();
  assert.equal(progress(final, tale.story), 3);
  assert.equal(final.bag.coin, s.bag.coin + 3);
  assert.equal(advanceTale(g, tale, 0), false);
  await open("/world");
  await p.setViewportSize({ width: 375, height: 740 });
  await press("j");
  await choose("Lake tales");
  await choose("A library card");
  await p
    .locator(dialog)
    .getByText(/Six families/)
    .first()
    .waitFor();
  await shot("phone");
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(fake.requests.length, 1, "visits never regenerate");
  await change(post, "unpublish", { locale: "zh" });
  assert.equal((await list()).length, 0);
  await open();
  await press("j");
  assert.equal(
    await p
      .locator(dialog)
      .getByText(/湖上奇遇/)
      .count(),
    0,
  );
  assert.equal((await read()).flags["gift.lens"], 1);
  fake.respond = () => ({ ...sample(), zh: { ...sample().zh, title: "旧".repeat(60) } });
  await publish(await article("broken-tale"));
  for (let i = 0; i < 3; i++) await processStory();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto("/admin/lake");
  const broken = p.locator(".tale-job").filter({ hasText: "待修订" }).first();
  await broken.locator("summary").click();
  await broken.getByText(/中文 · 标题超过 55/).waitFor();
  await broken.getByText("查看并修订失败稿").click();
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const contrast = await p.locator(".story-policy").evaluate((el) => {
    const fg = getComputedStyle(el).color;
    const secondary = getComputedStyle(document.querySelector(".tale-job summary small")).color;
    return fg === secondary;
  });
  assert.ok(contrast, "use the admin secondary foreground, not the muted surface");
  await shot("repair-phone");
  const beforeSave = fake.requests.length;
  await broken.locator('[name="zh.title"]').fill("旧书修复记");
  await broken.getByText("校验并送审").click();
  await p
    .locator(".tale-job")
    .filter({ hasText: "旧书修复记" })
    .getByText("待审核", { exact: true })
    .waitFor();
  assert.equal(fake.requests.length, beforeSave);
  assert.ok(!(await list())[0].legend);
  console.log("PASS mobile repair form, specific error, validation and review without model calls");
  assert.deepEqual(errors, []);
  console.log(
    "PASS journal, walkable checkpoints, material gate, craft, reload, item, inscription, EN mobile, unpublish",
  );
}
try {
  await run();
} catch (e) {
  if (current) await shot("failure").catch(() => {});
  console.error(
    e.name,
    e.message.split("\\n")[0].slice(0, 165),
    e.stack?.split("\\n").find((x) => x.includes("check-lake-ui.mjs") && x.includes("at ")),
  );
  process.exitCode = 1;
} finally {
  if (br) await br.close();
  if (next && next.exitCode === null) {
    next.kill();
    await once(next, "exit").catch(() => {});
  }
  await stop();
}
