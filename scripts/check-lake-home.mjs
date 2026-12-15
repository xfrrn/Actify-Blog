import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { join } from "node:path";
const origin = process.env.LAKE_PREVIEW || "http://127.0.0.1:3229";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const br = await chromium.launch({
  channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
});
const errors = [];
async function page(width, height, en = false) {
  const p = await br.newPage({
    viewport: { width, height },
    hasTouch: width < 500,
    isMobile: width < 500,
  });
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (r.resourceType() === "media") errors.push("unexpected media download");
  });
  if (!en) await p.context().addCookies([{ name: "site-language", value: "zh", url: origin }]);
  // Observe only the app's master output and full-size base canvas redraws.
  // No microphone, OS audio capture or public API is required.
  await p.addInitScript(() => {
    const connect = AudioNode.prototype.connect,
      draw = CanvasRenderingContext2D.prototype.drawImage;
    const start = OscillatorNode.prototype.start;
    window.stats = { paints: 0, blends: 0, notes: 0, players: [] };
    AudioNode.prototype.connect = function (target, ...args) {
      if (target === this.context.destination) {
        const meter = this.context.createAnalyser();
        meter.fftSize = 4096;
        connect.call(this, meter);
        window.stats.players.push(meter);
      }
      return connect.call(this, target, ...args);
    };
    OscillatorNode.prototype.start = function (...args) {
      window.stats.notes++;
      return start.apply(this, args);
    };
    CanvasRenderingContext2D.prototype.drawImage = function (img, ...args) {
      if (
        this.canvas.id === "lake" &&
        img.width === this.canvas.width &&
        img.height === this.canvas.height
      ) {
        if (this.globalAlpha === 1) window.stats.paints++;
        else window.stats.blends++;
      }
      return draw.call(this, img, ...args);
    };
    window.probe = () => {
      const { paints, blends, notes, players } = window.stats;
      const meter = players.at(-1);
      const data = new Float32Array(4096);
      meter?.getFloatTimeDomainData(data);
      const rms = Math.sqrt(data.reduce((v, n) => v + n * n, 0) / data.length);
      return { paints, blends, notes, count: players.length, state: meter?.context.state, rms };
    };
  });
  await p.goto(origin);
  await p.locator("#lake").waitFor();
  await p.waitForTimeout(450);
  return p;
}
async function sample(p, duration = 700) {
  const a = await p.evaluate(() => ({ ...window.probe(), time: performance.now() }));
  await p.waitForTimeout(duration);
  const b = await p.evaluate(() => ({ ...window.probe(), time: performance.now() }));
  return {
    rate: +((1000 * (b.paints - a.paints)) / (b.time - a.time)).toFixed(1),
    paints: b.paints - a.paints,
    rms: b.rms,
  };
}
async function shot(p, name) {
  if (process.env.WORLD_SHOTS)
    await p.screenshot({ path: join(process.env.WORLD_SHOTS, "home-" + name + ".png") });
}
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const read = (p) => p.evaluate(() => window.probe());
async function fits(p) {
  const result = await p
    .locator("dialog[open]")
    .evaluate((el) => [
      el.scrollWidth - el.clientWidth,
      document.documentElement.scrollWidth - innerWidth,
    ]);
  assert.ok(
    result.every((v) => v < 2),
    "dialog or page overflows " + result,
  );
}
try {
  const p = await page(1320, 820);
  const sound = btn(p, "湖浪声");
  const initial = await sample(p, 1500);
  assert.equal((await read(p)).count, 0);
  assert.ok(initial.paints > 0);
  await sound.click();
  await p.waitForFunction(() => window.probe().state === "running" && window.probe().rms > 0.0001);
  const clear = await sample(p, 1500);
  const notes = (await read(p)).notes;
  await p.mouse.click(428, 458);
  await p.waitForFunction((before) => window.probe().notes >= before + 2, notes);
  await p.locator("#spot-fish").click();
  await p.waitForTimeout(520);
  assert.equal(await p.locator(".world .toast").textContent(), "");
  await shot(p, "jump");
  await p.locator(".world .toast:not(:empty)").waitFor();
  await p.waitForTimeout(300);
  await shot(p, "catch");
  assert.equal(
    await p.locator("#spot-fish span").evaluate((el) => getComputedStyle(el).visibility),
    "hidden",
  );
  assert.ok((await read(p)).notes >= notes + 5);
  await btn(p, "湖畔场景").click();
  await btn(p, "雷雨").click();
  await p.waitForFunction(() => window.stats.blends > 1);
  await p.waitForTimeout(740);
  const storm = await sample(p, 1500);
  assert.ok(storm.rms > 0.0001);
  console.log("Home canvas Hz", { muted: initial.rate, clear: clear.rate, storm: storm.rate });
  await btn(p, "夜晚").click();
  await btn(p, "雪").click();
  await btn(p, "雨").click();
  const slider = p.getByRole("slider", { name: "音量" });
  await slider.focus();
  await p.keyboard.press("Home");
  await p.waitForTimeout(650);
  assert.ok((await read(p)).rms < 0.0001);
  for (let i = 0; i < 4; i++) await p.keyboard.press("PageUp");
  assert.equal(await slider.inputValue(), "40");
  const start = (await read(p)).notes;
  await btn(p, "湖畔旋律").click();
  await p.waitForFunction((before) => window.probe().notes >= before + 4, start);
  await p.waitForTimeout(420);
  await shot(p, "settings");
  await btn(p, "暂停动画").click();
  await p.waitForTimeout(150);
  assert.equal((await sample(p)).paints, 0);
  assert.ok((await read(p)).rms > 0.0001);
  await btn(p, "播放动画").click();
  await p.keyboard.press("Escape");
  await p.waitForTimeout(360);
  await shot(p, "rain");
  console.log(
    "PASS quiet start, output, water tap, fishing, interrupted blends, volume, music, independent pause",
  );
  for (let i = 0; i < 6; i++) await sound.click();
  assert.equal((await read(p)).count, 1);
  await sound.click();
  await p.waitForFunction(() => window.probe().state === "suspended");
  await sound.click();
  await p.waitForFunction(() => window.probe().state === "running");
  // Simulate background visibility in headless Chromium, where a second tab
  // can otherwise leave every page marked visible.
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await p.waitForFunction(() => window.probe().state === "suspended");
  assert.equal((await sample(p, 360)).paints, 0);
  await p.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await p.waitForFunction(() => window.probe().state === "running");
  await p.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await p.waitForTimeout(480);
  assert.equal((await sample(p, 450)).paints, 0);
  await p.reload();
  await p.locator("#lake").waitFor();
  await p.waitForTimeout(330);
  assert.equal((await read(p)).count, 0);
  await btn(p, "湖畔场景").click();
  assert.equal(await slider.inputValue(), "40");
  await p.keyboard.press("Escape");
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await sound.click();
  await p.waitForFunction(() => window.probe().state === "running");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.locator(".lake[data-paused=true]").waitFor();
  assert.equal((await sample(p, 350)).paints, 0);
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.locator(".lake[data-paused=false]").waitFor();
  await p.locator(".voyage-link").click();
  await p.locator(".o-world[data-ready=true]").waitFor();
  await p.waitForTimeout(460);
  assert.ok(await p.evaluate(() => window.stats.players.every((m) => m.context.state !== "running")));
  console.log(
    "PASS rapid toggle, suspended/hidden, offscreen, silent reload, level restore, live motion query, game navigation",
  );
  for (const [w, h, en] of [
    [390, 844, false],
    [320, 568, true],
  ]) {
    const phone = await page(w, h, en);
    await btn(phone, en ? "Lake settings" : "湖畔场景").tap();
    await btn(phone, en ? "Lake music" : "湖畔旋律").tap();
    await phone.waitForFunction(() => window.probe().state === "running");
    await btn(phone, en ? "Snow" : "雪").tap();
    await fits(phone);
    await shot(phone, en ? "control-en" : "control-zh");
    await btn(phone, en ? "Pause scene" : "暂停动画").tap();
    await phone.keyboard.press("Escape");
    await phone.locator("#spot-fish").tap();
    await phone.locator(".world .toast:not(:empty)").waitFor();
    assert.equal((await sample(phone, 330)).paints, 0);
    await shot(phone, en ? "fishing-en" : "fishing-zh");
    await phone.setViewportSize({ width: h, height: w });
    await btn(phone, en ? "Lake settings" : "湖畔场景").tap();
    await fits(phone);
    await phone.close();
  }
  const silent = await page(1000, 700);
  await silent.addInitScript(() => {
    window.AudioContext = undefined;
  });
  await silent.reload();
  await silent.waitForTimeout(420);
  await btn(silent, "湖浪声").click();
  await silent.getByText("此浏览器暂时无法播放声音").waitFor();
  assert.equal(await btn(silent, "湖浪声").getAttribute("aria-pressed"), "false");
  assert.deepEqual(errors, []);
  console.log("PASS mobile touch, portrait and landscape zh/en, paused fishing and audio fallback");
} finally {
  await br.close();
}
