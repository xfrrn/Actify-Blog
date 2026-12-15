import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { serve } from "./world-lab.mjs";

const app = await serve(0);
const origin = "http://127.0.0.1:" + app.address().port;
const issues = [];
const channel = process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined);
let browser;
async function open(width, height, options = {}) {
  const page = await browser.newPage({ viewport: { width, height }, ...options });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) => issues.push(error.message));
  page.on("console", (m) => {
    if (m.type() === "error") issues.push(m.text());
  });
  page.on("request", (r) => {
    if (new URL(r.url()).origin !== origin) issues.push("external request: " + r.url());
  });
  await page.goto(origin);
  await scene(page, "call");
  return page;
}
const count = async (page, n) =>
  assert.match(await page.textContent("#count"), new RegExp("^" + n + " 条内容"));
async function current(p, name) {
  await p.locator(".card-art h2").filter({ hasText: name }).waitFor();
}
async function scene(p, id) {
  await p.waitForSelector('#player[data-scene="' + id + '"][aria-busy=false] #dialogue');
  for (const selector of ["#lake", "#pins", "#publish"]) assert.equal(await p.isVisible(selector), false);
}
async function choose(p, action, next) {
  await p.click('[data-choice="' + action + '"]');
  await scene(p, next);
}
async function headerIsVisible(page) {
  const info = await page.evaluate(() => {
    const rect = (el) => el.getBoundingClientRect();
    const map = rect(document.querySelector("#lake"));
    const controls = [...document.querySelectorAll(".glass")].map(rect);
    const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const pins = [...document.querySelectorAll(".pin")];
    return {
      narrow: document.body.scrollWidth > innerWidth,
      offscreen: pins
        .filter((el) => {
          const p = rect(el);
          return (
            getComputedStyle(el).visibility !== "visible" ||
            p.x < 0 ||
            p.right > map.right ||
            p.top < map.top ||
            p.bottom > map.bottom ||
            controls.some((c) => overlaps(c, p))
          );
        })
        .map((el) => el.innerText),
      conflict: controls.some((a, j) => controls.slice(j + 1).some((b) => overlaps(a, b))),
    };
  });
  assert.deepEqual(info, { narrow: false, offscreen: [], conflict: false });
}
async function publish(page, title, kind = "post", category = "seo") {
  await page.click("#publish");
  await page.click("[data-kind=" + kind + "]");
  await page.fill("#title", title);
  if (kind !== "project") await page.selectOption("#category", category);
  await page.click("#apply");
  await page.waitForSelector("#editor", { state: "hidden" });
}
try {
  browser = await chromium.launch({ channel, headless: true });
  const page = await open(1440, 900);
  assert.equal((await page.request.get(origin + "/.env.local")).status(), 404);
  assert.equal((await page.request.get(origin + "/api/admin")).status(), 404);
  assert.equal((await page.request.post(origin + "/")).status(), 404);
  await count(page, 10);
  assert.equal(await page.locator("#pins .pin").count(), 0);
  await page.setViewportSize({ width: 622, height: 763 });
  assert.ok(
    await page.evaluate(
      () =>
        document.querySelector("#location").getBoundingClientRect().right <
        document.querySelector(".tools").getBoundingClientRect().left,
    ),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.mouse.move(880, 300);
  await page.mouse.down();
  await page.mouse.move(150, 420, { steps: 10 });
  await page.mouse.up();
  await page.mouse.click(160, 200);
  await page.mouse.wheel(0, -280);
  await scene(page, "call");
  assert.equal(await page.locator("[data-choice]").count(), 1);
  await page.click("[data-choice=continue]");
  await page.waitForSelector("#passage");
  assert.equal(await page.isVisible("#dialogue"), false);
  assert.equal(await page.isDisabled("#studio"), true);
  assert.equal(await page.isDisabled("#journal"), true);
  assert.equal(await page.textContent("#location"), "星落湖");
  await page.mouse.click(800, 740);
  await scene(page, "letter");
  await page.click("#journal");
  assert.match(await page.textContent("#pages"), /海外用户/);
  assert.doesNotMatch(await page.textContent("#pages"), /读书会/);
  await page.click("#logbook .primary");
  // An interrupted voyage must not commit the next scene.
  await page.click("[data-choice=continue]");
  await page.waitForSelector("#passage");
  await page.reload();
  await scene(page, "letter");
  await page.click("#studio");
  await headerIsVisible(page);
  await page.click("#pause");
  await page.click("[data-key=life]");
  await current(page, "花信屿");
  await page.click("#play");
  await scene(page, "letter");
  assert.equal(await page.textContent("#location"), "远灯港");
  await choose(page, "continue", "tool");
  assert.match(await page.textContent(".speech"), /划词翻译/);
  await choose(page, "continue", "translated");
  await choose(page, "continue", "signal");
  await choose(page, "pier", "signal");
  assert.match(await page.textContent("#try-again"), /浅/);
  await choose(page, "beacon", "docked");
  await page.reload();
  await scene(page, "docked");
  await choose(page, "continue", "crossing");
  assert.equal(await page.textContent("#location"), "湖心航道");
  await page.reload();
  await scene(page, "crossing");
  assert.match(await page.innerText(".speech"), /小鸭/);
  await choose(page, "wait", "sort");
  assert.match(await page.innerText(".speech"), /追上/);
  await page.click("#motion");
  await choose(page, "late", "sort");
  assert.match(await page.textContent("#try-again"), /章/);
  await choose(page, "early", "bound");
  await choose(page, "continue", "party");
  await choose(page, "lantern", "end");
  await page.reload();
  await scene(page, "end");
  await page.click("#motion");
  await choose(page, "letter", "invite");
  assert.match(await page.textContent(".speech"), /点了灯/);
  await choose(page, "accept", "task");
  await page.reload();
  await scene(page, "task");
  assert.equal(await page.textContent("#location"), "远灯港");
  await choose(page, "cool", "end");
  await page.reload();
  await scene(page, "end");
  assert.match(await page.textContent(".speech"), /蓝棚/);
  await page.click("#finish-book");
  for (const title of [
    "接邮船进港",
    "装订新书",
    "树下的读书会",
    "灯笼书签",
    "借书卡",
    "米娅的水上书店",
    "开店铜钥匙",
    "蓝棚",
  ])
    assert.ok((await page.textContent("#pages")).includes(title));
  await page.click("#logbook .primary");
  await page.click("#motion");
  const encounters = [];
  for (let i = 0; i < 5; i++) {
    await choose(page, "letter", "invite");
    await page.click("[data-choice=accept]");
    if (await page.isVisible("[data-choice=collect]")) {
      encounters.push(await page.innerText(".line-title h2"));
      await choose(page, "collect", "task");
    }
    await scene(page, "task");
    await choose(page, i % 2 ? "warm" : "cool", "end");
  }
  assert.deepEqual(encounters, ["有只纸船追了上来", "流星落进了湖里"]);
  await choose(page, "homecoming", "end");
  await page.reload();
  await scene(page, "end");
  assert.match(await page.innerText("#dialogue"), /蓝布/);
  assert.equal(await page.innerText("#location"), "湖畔小屋");
  await page.click("#journal");
  for (const item of ["纸船书签", "流星拓片", "归航船灯"])
    assert.match(await page.innerText("#pages"), new RegExp(item));
  console.log("PASS sequel · saved awning, paper boat, meteor shower and lantern festival");
  await page.click("#replay");
  await page.click("#confirm");
  await scene(page, "call");
  await count(page, 10);
  await page.focus("[data-choice=continue]");
  await page.keyboard.press("Enter");
  await scene(page, "letter");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.choice), "continue");
  for (const id of ["tool", "translated", "signal"]) await choose(page, "continue", id);
  await choose(page, "beacon", "docked");
  await choose(page, "continue", "crossing");
  await choose(page, "cover", "sort");
  assert.match(await page.innerText(".speech"), /没湿/);
  await page.click("#studio");
  // Temporarily removing an article must not leave a dangling camera or consume the old save.
  await page.click("[data-view=book]");
  await page.fill("#query", "第一位海外用户");
  await page.click("#results .entry .icon");
  await page.click("#withdraw");
  await page.click("#confirm");
  assert.match(await page.innerText(".quest"), /无法接上/);
  await page.click("#play");
  await scene(page, "parcel");
  await page.click("#studio");
  await page.click("[data-view=book]");
  await page.click("[data-filter=off]");
  await page.click("[data-recover]");
  await page.click("#play");
  await scene(page, "sort");
  await page.click("#studio");
  await page.click("#pause");
  await page.click("#day");
  assert.equal(await page.getAttribute("#day", "aria-pressed"), "true");
  for (const id of ["plus", "minus", "fit", "aim", "fit"]) await page.click("#" + id);
  console.log(
    "PASS guided player · single viewpoint, real sail, mid-voyage reload, author detour, choices, replay",
  );
  await page.click("[data-size='0']");
  await count(page, 0);
  await page.click("#play");
  await scene(page, "empty");
  await page.click("#create-first");
  await page.click("#perform");
  await page.fill("#title", "跨洋日记 <img src=x>");
  await page.fill("#tags", "SEO，星空");
  await page.fill("#series", "独立之路");
  await page.fill("#chapter", "1");
  assert.match(await page.textContent("#effect"), /远灯港.*新岛.*天文/);
  await page.click("#apply");
  await count(page, 1);
  await current(page, "远灯港");
  assert.equal(await page.locator("#place img").count(), 0);
  await page.click("#place .entry .icon");
  await page.selectOption("#category", "study");
  assert.match(await page.textContent("#effect"), /远灯港 → 藏书林/);
  await page.click("#apply");
  await current(page, "藏书林");
  await page.click("#place .entry .icon");
  await page.click("#withdraw");
  await page.click("#question [data-close]");
  assert.ok(await page.isVisible("#editor"));
  await page.click("#withdraw");
  await page.click("#confirm");
  await count(page, 0);
  await page.click("[data-view=book]");
  await page.click("[data-filter=off]");
  await page.click("[data-recover]");
  await count(page, 1);
  await current(page, "藏书林");
  await page.reload();
  await count(page, 1);
  await scene(page, "delivery");
  await page.click("#studio");
  await publish(page, "翻译助手", "project");
  await current(page, "晶石工坊");
  await page.click("#place .entry .icon");
  await page.selectOption("#status", "Live");
  await page.click("#apply");
  await page.click("#publish");
  await page.fill("#title", "海外用户的来信");
  await page.selectOption("#category", "seo");
  await page.selectOption("#project", { label: "翻译助手" });
  await page.fill("#series", "独立之路");
  await page.fill("#chapter", "2");
  await page.click("#apply");
  assert.match(await page.textContent("#count"), /3 条内容 · 4 座岛屿 · 5 条航线/);
  assert.equal(await page.locator("#place .related").count(), 2);
  assert.match(await page.innerText(".quest"), /翻译助手/);
  assert.match(await page.innerText(".item-info"), /上一章.*跨洋日记/);
  await page.locator(".item-info [data-find=indie]").click();
  await current(page, "晶石工坊");
  assert.match(await page.innerText(".item-info"), /相关文章.*海外用户的来信/);
  await page.locator(".item-info [data-find=seo]").click();
  await current(page, "远灯港");
  await publish(page, "湖边的花", "note", "life");
  await count(page, 4);
  console.log("PASS publishing · types, escape, preview, move, cancel, withdraw, recover, linked content");
  await page.click("[data-view=history]");
  await page.click("#grow");
  await count(page, 10);
  await page.click("[data-view=history]");
  await page.click("#grow");
  await count(page, 100);
  await page.click("[data-view=history]");
  await page.click("#grow");
  await count(page, 1000);
  await page.click("[data-view=book]");
  assert.equal(await page.locator("#results .entry").count(), 24);
  await page.click("#more");
  assert.equal(await page.locator("#results .entry").count(), 48);
  await page.fill("#query", "跨洋日记");
  assert.equal(await page.locator("#results .entry").count(), 1);
  await page.click("#results [data-find]");
  await current(page, "藏书林");
  assert.match(await page.textContent(".item-info"), /跨洋日记/);
  await page.click("#undo");
  await count(page, 100);
  await page.click("[data-size='10']");
  await count(page, 10);
  await page.click("[data-view=history]");
  assert.match(await page.innerText(".collection"), /灯笼书签/);
  await page.click("[data-size='0']");
  await count(page, 100);
  await page.click("#open-save");
  const request = page.waitForEvent("download");
  await page.click("#export");
  const download = await request;
  const path = await download.path();
  await page.fill("#seed", "323");
  await page.click("#reshape");
  await page.click("[data-view=history]");
  assert.match(await page.textContent("#history"), /地形种子 323/);
  await page.click("#open-save");
  await page.setInputFiles("#restore", {
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await page.waitForSelector("#save-error:not(:empty)");
  await page.setInputFiles("#restore", path);
  await page.click("#confirm");
  await page.click("[data-view=history]");
  assert.match(await page.textContent("#history"), /地形种子 5129/);
  await count(page, 100);
  await page.click("[data-size='1000']");
  await count(page, 1000);
  await page.click("[data-view=book]");
  await page.click("[data-filter=project]");
  assert.equal(await page.locator("#results .entry").count(), 1);
  await page.click("[data-size='100']");
  await count(page, 100);
  console.log(
    "PASS growth · four slots, 1000 items, search, pagination, undo, seed, export, validation and restore",
  );
  const phone = await open(390, 844, { isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  for (const key of ["letter", "tool", "translated", "signal"]) {
    await phone.tap("[data-choice=continue]");
    await scene(phone, key);
  }
  await phone.tap("[data-choice=beacon]");
  await scene(phone, "docked");
  await phone.setViewportSize({ width: 320, height: 690 });
  await phone.waitForTimeout(170);
  for (const [action, next] of [
    ["continue", "crossing"],
    ["wait", "sort"],
    ["early", "bound"],
    ["continue", "party"],
    ["firefly", "end"],
  ]) {
    await phone.tap("[data-choice=" + action + "]");
    await scene(phone, next);
    assert.ok(await phone.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  await phone.tap("#finish-book");
  assert.match(await phone.innerText("#pages"), /萤火书签/);
  await phone.tap("#logbook .primary");
  await phone.tap("#studio");
  await phone.waitForTimeout(150);
  await headerIsVisible(phone);
  await publish(phone, "手机上发一条", "note", "life");
  await count(phone, 11);
  assert.ok(await phone.evaluate(() => document.body.scrollWidth <= innerWidth));
  console.log("PASS mobile · touch, 390/320px, reduced motion, no obscured labels or overlapping tools");
  assert.deepEqual(issues, []);
  console.log("PASS runtime · local resources only, no page or console errors");
} finally {
  await browser?.close();
  await new Promise((resolve) => app.close(resolve));
}
