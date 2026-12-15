import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { fromPublished } from "../src/lib/world/engine.ts";
import { basin, launch, dock, point, add } from "../src/lib/world/open/geography.ts";
import { begin, encode, decode, slot, storySlot } from "../src/lib/world/open/save.ts";

const origin = process.env.LAKE_PREVIEW || "http://127.0.0.1:3229";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const b = basin(fromPublished(await (await fetch(origin + "/api/world?lang=zh")).json()));
const browser = await chromium.launch({
  channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
});
const errors = [];
const chart = "dialog[open][data-kind=chart]";
const root = ".o-world[data-ready=true]";
const player = ".o-atlas [data-player]";
async function load(page, save, lang = "zh") {
  page.setDefaultTimeout(6500);
  await page.goto(origin + "/icon");
  await page.evaluate(
    ([k, raw, old]) => {
      localStorage.setItem(k, raw);
      localStorage.removeItem(old);
    },
    [slot, encode(save), storySlot],
  );
  await page.goto(origin + (lang === "zh" ? "/zh/world" : "/world"));
  await page.locator(root).waitFor();
  await page.waitForTimeout(260);
}
async function read(page) {
  return decode(
    await page.evaluate((k) => {
      window.dispatchEvent(new Event("blur"));
      return JSON.parse(localStorage.getItem(k));
    }, slot),
  );
}
async function shot(page, name) {
  if (!process.env.WORLD_SHOTS) return;
  await page.waitForTimeout(280);
  await page.screenshot({ path: process.env.WORLD_SHOTS + "/atlas-" + name + ".png" });
}
async function fits(p) {
  await p.waitForTimeout(170);
  const ok = await p.locator(chart).evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return (
      x >= -1 &&
      y >= -1 &&
      x + width <= innerWidth + 1 &&
      y + height <= innerHeight + 1 &&
      el.scrollWidth <= el.clientWidth + 2
    );
  });
  assert.ok(ok, "chart must fit the window and scroll vertically only");
}
try {
  const p = await browser.newPage({ viewport: { width: 1320, height: 820 } });
  p.on("pageerror", (e) => errors.push(e.message));
  const s = begin(b, 46, Date.now());
  s.room = false;
  s.at = point(0, 65);
  s.mail.quiet = true;
  await load(p, s);
  const start = await read(p);
  await p.keyboard.press("m");
  await p.locator(chart).waitFor();
  await fits(p);
  await p.getByText("你在这里").first().waitFor();
  assert.equal(await p.locator("[data-island=haven]").count(), 0);
  assert.ok((await p.locator(".o-chart-island text").count()) >= 7);
  await p.locator("[data-island=seo]").focus();
  await p.keyboard.press("Enter");
  await p.locator("[data-route=seo]").waitFor();
  assert.match(await p.locator(".o-chart-foot").innerText(), /航程约.*栈桥/s);
  await shot(p, "course");
  await p.keyboard.press("m");
  await p.locator(chart).waitFor({ state: "hidden" });
  const preview = await read(p);
  assert.deepEqual(preview.at, start.at);
  assert.equal(preview.goal, start.goal);
  await p.keyboard.press("m");
  await p.locator("[data-island=seo]").click();
  await p.locator(".o-chart-pin").click();
  await p.locator(chart).waitFor({ state: "hidden" });
  const marked = await read(p);
  assert.deepEqual(marked.at, start.at);
  assert.equal(marked.goal, "seo");
  await p.keyboard.press("m");
  await p.locator('[data-focus="seo"]').waitFor();
  await p.locator("[data-island=ai]").click();
  await p.keyboard.press("Escape");
  assert.equal((await read(p)).goal, "seo");
  console.log("PASS spatial preview, fog, keyboard selection, pin, M/Esc and no teleport");
  const near = begin(b, 46, Date.now());
  near.room = false;
  near.sailing = true;
  near.goal = "seo";
  near.at = near.boat = launch(b.lookup.get("seo"));
  await load(p, near);
  await p.locator(".o-world[data-target=beach]").waitFor();
  await shot(p, "landing");
  await p.keyboard.press("e");
  await p.locator(".o-world[data-mode=foot]").waitFor();
  const landed = await read(p);
  assert.equal(landed.port, "seo");
  assert.equal(landed.goal, "");
  const pier = begin(b, 46, Date.now());
  pier.room = false;
  pier.at = add(dock(b.lookup.get("home")), point(0, -22));
  await load(p, pier);
  for (let i = 0; i < 7 && (await p.getAttribute(root, "data-target")) !== "bottles"; i++)
    await p.keyboard.press("q");
  assert.equal(await p.getAttribute(root, "data-target"), "bottles");
  await p.keyboard.down("s");
  await p.waitForTimeout(110);
  await p.keyboard.up("s");
  await p.waitForTimeout(140);
  assert.equal(await p.getAttribute(root, "data-target"), "bottles");
  await shot(p, "bottle");
  console.log("PASS beach clears the manual goal, Q keeps bottle focus while moving");
  for (const [width, height, lang] of [
    [390, 844, "zh"],
    [320, 568, "en"],
  ]) {
    const phone = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
      reducedMotion: "reduce",
    });
    phone.on("pageerror", (e) => errors.push(e.message));
    await load(phone, s, lang);
    await phone.locator('[data-tool="chart"]').tap();
    await phone.locator(chart).waitFor();
    await fits(phone);
    await phone.locator("[data-island=seo]").tap();
    await phone.locator("[data-route=seo]").waitFor();
    await phone.locator("[data-island=seo] text").waitFor();
    await shot(phone, "mobile-" + lang);
    await phone.locator("[data-island=home]").tap();
    const plus = phone.getByRole("button", { name: lang === "zh" ? "放大" : "Zoom in" });
    for (let i = 0; i < 4; i++) await plus.tap();
    await phone.locator("[data-pier=home]").waitFor();
    await shot(phone, "pier-" + lang);
    const center = await phone.locator(player).getAttribute("transform");
    const rect = await phone.locator(".o-atlas").boundingBox();
    assert.ok(rect);
    const x = rect.x + rect.width * 0.65,
      y = rect.y + rect.height * 0.3;
    const cdp = await phone.context().newCDPSession(phone);
    for (const [type, d] of [
      ["touchStart", 0],
      ["touchMove", 28],
      ["touchMove", 59],
      ["touchEnd", 59],
    ])
      await cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: x - d, y }],
      });
    await phone.waitForTimeout(170);
    assert.notEqual(await phone.locator(player).getAttribute("transform"), center);
    await phone.getByRole("button", { name: lang === "zh" ? "回到全湖" : "Show full lake" }).tap();
    await phone.locator('.o-atlas[data-zoom="0"]').waitFor();
    await phone.setViewportSize({ width: height, height: width });
    await fits(phone);
    await phone.keyboard.press("Escape");
    assert.deepEqual((await read(phone)).at, start.at);
    await phone.close();
  }
  assert.deepEqual(errors, []);
  console.log("PASS mobile tap, touch pan, zoom, pier detail, reduced motion and landscape in zh/en");
} finally {
  await browser.close();
}
