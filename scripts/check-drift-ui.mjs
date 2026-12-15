import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import { article, change, fixture } from "./lake-ai-fixture.mjs";
import { testInbox } from "./reader-inbox.mjs";
import { fromPublished } from "../src/lib/world/engine.ts";
import { begin, slot, encode } from "../src/lib/world/open/save.ts";
import { launch, basin, dock, canWalk, point } from "../src/lib/world/open/geography.ts";
import { climate } from "../src/lib/world/open/climate.ts";
import { tide } from "../src/lib/world/open/tides.ts";
import { bottleAction } from "../src/lib/drift/store.ts";

const socket = createServer();
socket.listen(0, "127.0.0.1");
await once(socket, "listening");
const port = socket.address().port,
  origin = "http://127.0.0.1:" + port;
await new Promise((r) => socket.close(r));
const { stop, fake } = await fixture();
let server, browser, where, inbox;
const errors = [];
async function shot(p, name) {
  if (!p || !process.env.WORLD_SHOTS || (await p.locator(".reader-otp").count())) return;
  await wait(340);
  await p.screenshot({ path: process.env.WORLD_SHOTS + "/bottle-" + name + ".png" });
}
const username = "moderator",
  password = randomUUID(),
  url = "/api/world/bottles",
  admin = "/api/admin/lake/bottles";
const btn = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" });
const click = async (p, name) => {
  where = p;
  await btn(p, name).first().click();
};
const says = (p, text) => p.getByText(text, { exact: false }).first().waitFor();
async function sign(p, email, name) {
  const field = p.locator(".reader-signin input[name=code]");
  await p.locator(".reader-signin input[name=email]").fill(email);
  await narrow(p);
  await shot(p, name);
  await click(p, "发送验证码");
  await field.waitFor();
  const value = inbox.get(email.toLowerCase());
  assert.ok(value?.length === 6);
  await field.fill(value);
  await click(p, "验证并登录");
  await field.waitFor({ state: "hidden" });
}
async function windowFor(width, height) {
  const ctx = await browser.newContext({
    baseURL: origin,
    viewport: { width, height },
    extraHTTPHeaders: { Origin: origin },
    reducedMotion: "reduce",
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errors.push(e.message.slice(0, 90)));
  return p;
}
async function journal(p) {
  where = p;
  await p.keyboard.press("j");
  await p
    .locator(".o-choice")
    .filter({ hasText: /旅人漂流瓶|Bottle post/ })
    .click();
  await p.locator(".drift fieldset").waitFor();
}
async function close(p) {
  await p.keyboard.press("Escape");
  await p.locator("dialog[open]").waitFor({ state: "hidden" });
}
async function view(p, path = "/zh/world") {
  await p.goto(path);
  await p.locator(".o-world[data-ready=true]").waitFor();
  await wait(270);
}
async function place(p, s, path) {
  await p.goto("/icon");
  await p.evaluate(([k, raw]) => localStorage.setItem(k, raw), [slot, encode(s)]);
  await view(p, path);
}
async function interactWith(p, target) {
  for (let i = 0; i < 12; i++) {
    if ((await p.locator(".o-world").getAttribute("data-target")) === target) {
      await p.keyboard.press("e");
      return;
    }
    await p.keyboard.press("q");
    await wait(110);
  }
  throw Error("No nearby target " + target);
}
const narrow = async (p) =>
  assert.ok(
    await p.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth + 1 &&
        [...document.querySelectorAll("dialog[open]")].every((d) => d.scrollWidth <= d.clientWidth + 1),
    ),
  );
try {
  inbox = await testInbox();
  const { PATH, Path, SystemRoot, TEMP, TMP, HOME, DATABASE_URL } = process.env;
  await change(await article("drift-1", "星星为什么总在开船时亮起来"), "publish", { locale: "zh" });
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      cwd: process.env.WORLD_TEST_BUILD || process.cwd(),
      windowsHide: true,
      stdio: "ignore",
      env: {
        ...inbox.env,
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
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw Error("Local server exited");
    if ((await fetch(origin + "/icon").catch(() => null))?.ok) break;
    await wait(150);
  }
  browser = await chromium.launch({ channel: process.env.WORLD_LAB_CHANNEL || "msedge" });
  const a = await windowFor(1380, 940),
    b = await windowFor(390, 844),
    m = await windowFor(1366, 940);
  const read = { action: "box", view: "sent", page: 1 };
  assert.equal((await a.request.get(admin)).status(), 401);
  assert.equal(
    (
      await a.request.post(url, { data: read, headers: { Origin: "https://example.invalid" } })
    ).status(),
    403,
  );
  assert.equal((await a.request.post(url, { data: { action: "pick" } })).status(), 401);
  const login = await m.request.post("/api/admin/login", { data: { username, password } });
  assert.equal(login.status(), 200);
  assert.equal((await a.request.get("/api/admin/reader-mail")).status(), 401);
  await m.goto("/admin/settings/email");
  await says(m, "本机代收");
  await shot(m, "settings");
  const policy = "/api/admin/lake/bottle-rules";
  assert.equal((await a.request.get(policy)).status(), 401);
  assert.equal(
    (
      await m.request.patch(policy, { data: {}, headers: { Origin: "https://example.invalid" } })
    ).status(),
    403,
  );
  await m.goto("/admin/lake/bottles");
  await says(m, "关键词机审已开启");
  const terms = m.getByLabel("拦截关键词");
  const before = await terms.inputValue();
  await terms.fill(before + "\n湖上代购");
  await m.getByLabel("试测内容").fill("湖上 · 代 购");
  await click(m, "检查样例");
  await says(m, "将拦截 · 命中「湖上代购」");
  assert.equal((await (await m.request.get(policy)).json()).stats.blocked, 0);
  await click(m, "保存词库");
  await says(m, "已保存，新提交");
  await m.reload();
  assert.ok((await terms.inputValue()).includes("湖上代购"));
  const entries = await (await a.request.get("/api/world?lang=zh")).json();
  const world = basin(fromPublished(entries));
  function atPier(key) {
    const l = world.lookup.get(key),
      s = begin(world, 46, Date.now()),
      pos = dock(l);
    Object.assign(s, { room: false, boat: launch(l), at: { x: pos.x - 9, y: pos.y - 27 }, port: key });
    assert.ok(canWalk(l, s.at));
    return s;
  }
  const body = "下一位靠岸的旅人，你在藏书林读到的第一句话是什么？";
  const answer = "我读到一行小字，写着「愿你每一次出发，都有灯等你回来」。";
  await view(a);
  await journal(a);
  assert.ok(await btn(a, "捞一只").isDisabled());
  for (const data of [
    read,
    { action: "cast", body, shore: "seo", locale: "zh", nonce: randomUUID(), seal: "moon" },
    {
      action: "reply",
      body: answer,
      id: randomUUID(),
      locale: "zh",
      nonce: randomUUID(),
      view: "caught",
      page: 1,
    },
  ]) {
    assert.equal((await a.request.post(url, { data })).status(), 401);
  }
  await click(a, "写信投瓶");
  await sign(a, "lantern@example.test", "login");
  await a.getByLabel("纸条内容").fill("离开房间前的草稿");
  await click(a, "收好纸条，去栈桥投瓶");
  await close(a);
  await journal(a);
  await click(a, "续写纸条");
  assert.equal(await a.getByLabel("纸条内容").inputValue(), "离开房间前的草稿");
  await close(a);
  await place(a, atPier("study"));
  await shot(a, "pier");
  await interactWith(a, "bottles");
  await click(a, "写信投瓶");
  await click(a, "嫩芽");
  await a.getByLabel("纸条内容").fill("这是我的新网站 https://reader.example.test");
  await click(a, "封瓶放漂");
  await says(a, "请移除网址或联系方式");
  const blocked = "有人需要湖上，代购吗";
  await a.getByLabel("纸条内容").fill(blocked);
  const denied = a.waitForResponse((r) => r.url() === origin + url && r.status() === 422);
  await click(a, "封瓶放漂");
  await says(a, "未通过关键词检查");
  const denial = await (await denied).json();
  assert.ok(denial.reason === "keyword" && !JSON.stringify(denial).includes("湖上代购"));
  assert.equal(await a.getByLabel("纸条内容").inputValue(), blocked);
  await shot(a, "blocked");
  const empty = await (await a.request.post(url, { data: read })).json();
  assert.equal(empty.casts, 3);
  assert.equal(empty.items.length, 0);
  await a.getByLabel("纸条内容").fill(body);
  await shot(a, "write");
  await click(a, "封瓶放漂");
  await says(a, "瓶子已随水漂走");
  assert.equal(await a.evaluate(() => document.cookie.includes("actify-drift")), false);
  const check = await a.request.post(url, { data: read });
  assert.equal(check.headers()["cache-control"], "no-store");
  const letter = (await check.json()).items[0];
  assert.equal(letter.status, "live");
  assert.equal(letter.seal, "sprout");
  assert.ok(!JSON.stringify(await (await a.request.get("/api/world")).json()).includes(body));
  await place(b, atPier("seo"));
  await interactWith(b, "bottles");
  await click(a, "捞一只");
  await says(a, "这次不扣次数");
  await click(b, "捞一只");
  await says(b, body);
  await narrow(b);
  await shot(b, "caught");
  assert.equal((await b.request.post(url, { data: read })).status(), 401);
  await click(b, "登录后回信");
  await sign(b, "leaf@example.test", "phone-login");
  await b.getByLabel("纸条内容").fill("加.微 信");
  await click(b, "寄出回信");
  await says(b, "未通过关键词检查");
  await shot(b, "blocked-phone");
  await narrow(b);
  await b.getByLabel("纸条内容").fill(answer);
  await click(b, "寄出回信");
  await says(b, "回信已送达");
  await click(a, /我投的/);
  await says(a, "漂流中");
  await says(a, answer);
  await click(m, "刷新");
  await says(m, answer);
  await says(m, "机审 v2");
  const overview = await (await m.request.get(policy)).json();
  assert.equal(overview.stats.passed, 2);
  assert.equal(overview.stats.blocked, 3);
  assert.ok(!JSON.stringify(overview).includes(blocked));
  await shot(m, "review");
  await m.getByRole("link", { name: /今日拦截/ }).click();
  await m.locator("#bottle-hits").getByText("湖上代购").waitFor();
  await shot(m, "hits");
  await m.evaluate(() => window.scrollTo(0, 0));
  await m.setViewportSize({ width: 390, height: 844 });
  await narrow(m);
  await shot(m, "board-phone");
  await m.setViewportSize({ width: 1366, height: 940 });
  await terms.fill(before + "\n本机未保存");
  const newer = await m.request.patch(policy, {
    data: { version: overview.version, terms: [...overview.terms, "另一窗口"] },
  });
  assert.equal(newer.status(), 200);
  await click(m, "刷新");
  await says(m, "其他窗口已更新词库");
  assert.ok(await btn(m, "保存词库").isDisabled());
  assert.ok((await terms.inputValue()).includes("本机未保存"));
  await click(m, "放弃修改");
  assert.ok((await terms.inputValue()).includes("另一窗口"));
  await click(a, "刷新瓶簿");
  await says(a, answer);
  await shot(a, "reply");
  const other = await (await b.request.post(url, { data: read })).json();
  assert.ok(!other.answers && !other.items.length && !JSON.stringify(other).includes("lantern"));
  assert.equal((await b.request.post(url, { data: { ...read, owner: "someone" } })).status(), 400);
  const c = await windowFor(390, 844);
  await c.goto("/zh/reader");
  await sign(c, "LANTERN@example.test", "reader-login");
  await says(c, "la***@example.test");
  assert.equal(await c.locator("input[name=subscribe]").isChecked(), false);
  const tab = await c.context().newPage();
  await tab.goto("/zh/reader");
  await says(tab, "la***@example.test");
  await view(c);
  await journal(c);
  await click(c, /我投的/);
  await says(c, answer);
  const oldMarker = (await (await c.request.post(url, { data: read })).json()).marker;
  const limited = await c.request.post("/api/reader", {
    data: { action: "code", email: "lantern@example.test", locale: "zh" },
  });
  assert.equal(limited.status(), 429);
  assert.ok(Number(limited.headers()["retry-after"]) > 0);
  await click(tab, "退出登录");
  await says(c, "登录 / 注册");
  assert.equal(await c.getByText(answer).count(), 0);
  assert.equal((await c.request.post(url, { data: read })).status(), 401);
  assert.equal(
    (
      await c.request.post(url, {
        data: { ...read, view: "caught" },
        headers: { "x-bottle-context": oldMarker },
      })
    ).status(),
    401,
  );
  await tab.close();
  console.log(
    "PASS TLS inbox, account recovery on another device, guest restriction, logout across tabs",
  );
  console.log(
    "PASS origin, login, draft, rule dry run and save, hit counters, immediate delivery, private reply on phone",
  );
  await close(b);
  const progress = await b.evaluate((key) => JSON.parse(localStorage.getItem(key)), slot);
  assert.equal(progress.stats.travelerBottles, 1);
  assert.equal(progress.flags["bottle.sprout"], 1);
  assert.equal(progress.stats["saw.bottle"], 1);
  assert.ok(!JSON.stringify(progress).includes(body) && !JSON.stringify(progress).includes(answer));
  await view(b, "/world");
  await journal(b);
  await says(b, body);
  await narrow(b);
  await shot(b, "english");
  await close(b);
  await click(a, "举报");
  await click(a, "确认举报");
  await says(a, "已送交复核");
  assert.equal(await a.getByText(answer).count(), 0);
  await click(m, /举报待审/);
  await says(m, answer);
  await click(m, "隐藏");
  await says(m, "已隐藏。");
  await click(a, "撤回");
  await click(a, "确认撤回");
  await says(a, "正文已清除");
  await view(b);
  await journal(b);
  assert.equal(await b.getByText(body).count(), 0);
  await close(b);
  for (const seal of ["sun", "moon"]) {
    await bottleAction(randomUUID(), {
      action: "cast",
      body: "小屋灯光测试 " + seal,
      locale: "zh",
      seal,
      shore: "home",
      nonce: randomUUID(),
    });
    await journal(b);
    await click(b, "捞一只");
    await says(b, "小屋灯光测试 " + seal);
    await close(b);
  }
  await view(b);
  const checked = await b.evaluate((key) => JSON.parse(localStorage.getItem(key)), slot);
  for (const k of ["sun", "moon", "sprout"]) assert.equal(checked.flags["bottle." + k], 1);
  await b.setViewportSize({ width: 1200, height: 780 });
  const home = atPier("home");
  home.flags = checked.flags;
  await place(b, home);
  await shot(b, "lights");
  console.log("PASS all three pier lanterns saved and reloaded");
  const s = begin(world, 3, Date.now());
  s.sailing = true;
  s.room = false;
  s.age = 128;
  const bottle = tide(world, s, climate(s), point()).find((x) => x.type === "bottle");
  assert.ok(bottle);
  s.at = s.boat = point(bottle.x + 16, bottle.y);
  await place(b, s);
  await interactWith(b, "drift");
  await says(b, "手稿");
  await click(b, /捞一封旅人来信/);
  await says(b, "湖心");
  await close(b);
  await interactWith(b, "drift");
  await click(b, "打捞");
  await says(b, "海图上已标出");
  assert.deepEqual(errors, []);
  assert.equal(fake.requests.length, 0);
  console.log(
    "PASS refresh, save privacy, report, hide, recall, EN mobile, original manuscript pickup at sea",
  );
} catch (e) {
  await shot(where, "failure").catch(() => {});
  console.error(
    e.name,
    e.message.split("\n")[0].slice(0, 160),
    e.stack
      ?.split("\n")
      .filter((l) => l.includes("check-drift-ui.mjs"))
      .slice(0, 3),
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
