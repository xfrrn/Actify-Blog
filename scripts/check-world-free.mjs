import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { fromPublished } from "../src/lib/world/engine.ts";
import { slot, storySlot, decode, encode, begin } from "../src/lib/world/open/save.ts";
import { basin, point, door, launch, add } from "../src/lib/world/open/geography.ts";
import { climate } from "../src/lib/world/open/climate.ts";
import { tide } from "../src/lib/world/open/tides.ts";
const origin = process.env.LAKE_PREVIEW || "http://127.0.0.1:3229";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({
  channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
});
const path = origin + "/zh/world",
  root = ".o-world[data-ready=true]";
const errors = [];
function watch(p) {
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.message));
}
async function read(p) {
  return decode(
    await p.evaluate((k) => {
      window.dispatchEvent(new Event("blur"));
      return JSON.parse(localStorage.getItem(k));
    }, slot),
  );
}
async function shot(p, name) {
  if (process.env.WORLD_SHOTS) {
    await p.waitForTimeout(300);
    await p.screenshot({ path: process.env.WORLD_SHOTS + "/" + name + ".png" });
  }
}
const wait = async (p) => {
  await p.locator(root).waitFor();
  await p.waitForTimeout(270);
};
async function key(p, k, ms = 0) {
  if (ms) {
    await p.keyboard.down(k);
    await p.waitForTimeout(ms);
    await p.keyboard.up(k);
  } else await p.keyboard.press(k);
  await p.waitForTimeout(135);
}
async function activate(p, id) {
  for (let n = 0; n < 7; n++) {
    if ((await p.getAttribute(root, "data-target")) === id) {
      await key(p, "e");
      return;
    }
    await key(p, "q");
  }
  throw Error(id + " out of reach: " + (await p.innerText(root)));
}
async function fixture(p, s) {
  await p.goto(origin + "/icon");
  await p.evaluate(
    ({ slot, storySlot, raw }) => {
      localStorage.setItem(slot, raw);
      localStorage.removeItem(storySlot);
    },
    { slot, storySlot, raw: encode(s) },
  );
  await p.goto(path);
  await wait(p);
}
try {
  const b = basin(fromPublished(await (await fetch(origin + "/api/world?lang=zh")).json()));
  const context = await browser.newContext({ viewport: { width: 1376, height: 832 } });
  const p = await context.newPage();
  watch(p);
  await p.goto(path);
  await wait(p);
  assert.equal((await read(p)).room, true);
  await activate(p, "exit");
  await key(p, "d", 315);
  await key(p, "s", 790);
  await shot(p, "01-Cabin");
  const start = await read(p);
  await key(p, "m");
  await shot(p, "02-Map");
  await p.locator(".o-choice").filter({ hasText: "远灯港" }).click();
  const marked = await read(p);
  assert.equal(marked.goal, "seo");
  assert.deepEqual(start.at, marked.at);
  await key(p, "w", 1050);
  await activate(p, "door");
  assert.equal((await read(p)).room, true);
  await shot(p, "03-Inside");
  await key(p, "s", 460);
  await activate(p, "exit");
  await key(p, "d", 315);
  await key(p, "s", 3200);
  await activate(p, "pier");
  assert.equal((await read(p)).sailing, true);
  await key(p, "d", 1560);
  const pos = await read(p);
  assert.ok(pos.at.x > 85);
  await p.reload();
  await wait(p);
  const loaded = await read(p);
  assert.deepEqual(loaded.at, pos.at);
  await key(p, "f");
  await p.waitForFunction(() => {
    const a = document.querySelector(".o-gauge span"),
      n = document.querySelector(".o-gauge i");
    const ratio = (parseFloat(n.style.left) - parseFloat(a.style.left)) / parseFloat(a.style.width);
    return ratio > 0.14 && ratio < 0.82;
  });
  await p.keyboard.press("f");
  await p.waitForTimeout(200);
  assert.equal((await read(p)).stats.caught, 1);
  await shot(p, "04-Catch");
  await p.click('[data-tool="save"]');
  const exported = p.waitForEvent("download");
  await p.getByText("导出存档").click();
  const stream = await (await exported).createReadStream(),
    parts = [];
  for await (const part of stream) parts.push(part);
  const buffer = Buffer.concat(parts);
  assert.equal(decode(JSON.parse(buffer.toString())).stats.caught, 1);
  const picker = p.waitForEvent("filechooser");
  await p.getByText("从文件导入").click();
  await (await picker).setFiles({ name: "lake.json", mimeType: "application/json", buffer });
  await p.getByText("确认读取").click();
  await p.waitForSelector(".o-dialog[open]", { state: "hidden" });
  assert.equal((await read(p)).stats.caught, 1);
  const tab = await context.newPage();
  watch(tab);
  await tab.goto(path);
  await wait(tab);
  await p.bringToFront();
  await key(p, "j");
  await p.locator(".o-world [role=alert]").waitFor();
  assert.match(await p.innerText("[role=alert]"), /另一页/);
  await tab.close();
  await p.close();
  console.log("PASS keys, no teleport, room, sailing, catch, reload, file export and import, stale tab");
  const phone = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  watch(phone);
  await phone.goto(origin + "/world");
  await wait(phone);
  assert.match(await phone.innerText(root), /Knock/);
  await phone.tap(".o-use");
  await phone.getByText("Explore first, read later").tap();
  const cdp = await phone.context().newCDPSession(phone);
  const box = await phone.locator(".o-stick").boundingBox(),
    x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  const touch = (type, dy = 0, dx = 0) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: x + dx, y: y + dy, id: 1 }],
    });
  await touch("touchStart");
  await touch("touchMove", 0, 25);
  await phone.waitForTimeout(500);
  await touch("touchMove", 39);
  await phone.waitForTimeout(2250);
  await touch("touchEnd");
  await phone.locator('.o-world[data-target="pier"]').waitFor();
  await phone.tap(".o-use");
  assert.ok((await read(phone)).sailing);
  await shot(phone, "05-Mobile");
  for (const [width, height] of [
    [320, 610],
    [390, 844],
    [760, 360],
    [1024, 768],
  ]) {
    await phone.setViewportSize({ width, height });
    await phone.waitForTimeout(240);
    assert.ok(
      await phone.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll(".o-head nav>*"), (e) =>
          e.getBoundingClientRect(),
        );
        const a = document.querySelector(".o-stick").getBoundingClientRect(),
          b = document.querySelector(".o-use").getBoundingClientRect();
        return (
          buttons.every((el) => el.x >= 0 && el.right <= innerWidth) &&
          a.right < b.x &&
          b.bottom <= innerHeight &&
          document.documentElement.scrollWidth <= innerWidth
        );
      }),
      "phone " + width,
    );
  }
  await phone.tap('[data-tool="chart"]');
  await phone.locator("dialog[open]").waitFor();
  await phone.tap("dialog header button");
  await phone.close();
  console.log("PASS EN, real touch input, phone and landscape controls");
  const w = await browser.newPage({ viewport: { width: 1200, height: 780 } });
  watch(w);
  const sample = () => begin(b, 1234, Date.now());
  let s = sample();
  s.at = point(60, 31);
  await fixture(w, s);
  await activate(w, "board");
  await w.getByText(/委托 · 雾里的灯塔/).click();
  await w.getByText("接下委托").click();
  assert.equal((await read(w)).events.lamp.state, "accepted");
  await activate(w, "board");
  await w.getByText(/来信 · /).click();
  await w.getByText(/答应帮忙/).click();
  const accepted = await read(w);
  assert.ok(accepted.story.journey);
  assert.deepEqual(accepted.at, s.at);
  const l = b.lookup.get("indie"),
    e = l.spots.find((a) => a.entry?.kind === "project");
  s = sample();
  s.port = l.key;
  s.at = add(l, e);
  s.boat = launch(l);
  await fixture(w, s);
  await activate(w, "article");
  assert.ok((await read(w)).flags.gloss);
  assert.equal(await w.getAttribute(".o-body a", "href"), "/projects/p1");
  await shot(w, "06-Project");
  s = sample();
  s.age = 120;
  s.at = door(b.lands[0]);
  s.room = true;
  s.at = point(73, -36);
  s.bag = { glow: 2, shell: 1 };
  await fixture(w, s);
  await activate(w, "bench");
  await w.locator(".o-choice").filter({ hasText: "萤灯" }).click();
  assert.equal((await read(w)).bag.lamp, 1);
  s = sample();
  s.age = 600 * 9;
  s.port = "ai";
  const north = b.lookup.get("ai");
  s.at = point(north.x, north.y - 103);
  s.boat = launch(north);
  await fixture(w, s);
  await key(w, "w", 3000);
  await shot(w, "07-Ice");
  await key(w, "w", 2500);
  assert.equal((await read(w)).port, "snow");
  s = sample();
  s.age = 128;
  s.seed = 3;
  s.sailing = true;
  const whale = tide(b, s, climate(s), point(0, 0)).find((a) => a.type === "whale");
  assert.ok(whale);
  s.at = point(whale.x + 32, whale.y + 22);
  s.boat = s.at;
  await fixture(w, s);
  await shot(w, "08-Whale");
  await activate(w, "drift");
  await w.getByText("静静等它靠近").click();
  assert.equal((await read(w)).flags.whale, 1);
  s = sample();
  s.age = 146;
  s.port = "moon";
  s.flags = { duck: 1, mist: 1, ruin: 1 };
  s.bag = { lamp: 1 };
  const moon = b.lookup.get("moon");
  s.at = add(moon, point(0, -8));
  s.boat = launch(moon);
  await fixture(w, s);
  await activate(w, "relic");
  await w.getByText("把灯留给小鸭").click();
  await key(w, "Escape");
  await shot(w, "09-Fireflies");
  assert.ok((await read(w)).flags.shelter);
  if (process.argv.includes("--profile")) {
    await w.close();
    await profile();
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS physical requests and shared letters, project, crafting, winter crossing, star whale, hidden ending",
  );
} finally {
  await browser.close();
}

// Use locators here. A waitForSelector ElementHandle held by the inspector
// retains the old document tree even after navigation and a forced GC.
async function profile() {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  watch(p);
  const cdp = await p.context().newCDPSession(p);
  await p.context().addCookies([{ name: "site-language", value: "zh", url: origin }]);
  await p.goto(path);
  await wait(p);
  async function metrics() {
    await cdp.send("HeapProfiler.collectGarbage");
    const { usedSize } = await cdp.send("Runtime.getHeapUsage");
    return {
      heapMiB: Math.round((100 * usedSize) / 1048576) / 100,
      ...(await cdp.send("Memory.getDOMCounters")),
    };
  }
  for (let i = 1; i <= 60; i++) {
    await p.keyboard.press(["m", "b", "j", "Escape"][(i - 1) % 4]);
    await p.locator(".o-dialog[open]").waitFor();
    await p.keyboard.press("Escape");
    await p.locator(".o-dialog[open]").waitFor({ state: "hidden" });
    if ([12, 36, 60].includes(i)) console.log("Open", i, await metrics());
  }
  const counts = [];
  for (let k = 1; k <= 16; k++) {
    await p.locator(".o-head nav a").click();
    await p.locator(".voyage-link").first().click();
    await wait(p);
    if ([2, 6, 10, 16].includes(k)) {
      const sample = await metrics();
      counts.push(sample);
      console.log("Re-enter", k, sample);
      assert.equal(await p.locator("canvas").count(), 1);
    }
  }
  assert.ok(counts.at(-1).nodes - counts[0].nodes < 90);
  assert.ok(counts.at(-1).jsEventListeners - counts[0].jsEventListeners < 20);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await p.evaluate(() => {
    const dt = [];
    window.intervals = dt;
    let prev = performance.now();
    function frame(n) {
      dt.push(n - prev);
      prev = n;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  for (const k of "sawdsawd") {
    await p.keyboard.down(k);
    await p.waitForTimeout(1200);
    await p.keyboard.up(k);
  }
  console.log(
    "4x CPU",
    await p.evaluate(() => {
      const d = window.intervals.sort((a, b) => a - b);
      return {
        frames: d.length,
        median: d[Math.floor(d.length * 0.5)],
        p95: d[Math.floor(d.length * 0.95)],
        over50: d.filter((a) => a > 50).length,
      };
    }),
  );
  await p.close();
}
