// Real-time endurance run. No fixture saves, clock jumps, quest or reading actions.
// The controller uses the public chart, the normal on-blur save and the visible stick.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { fromPublished } from "../src/lib/world/engine.ts";
import { basin, point, distance, launch, dock, plotCourse, add } from "../src/lib/world/open/geography.ts";
const base = process.env.LAKE_PREVIEW || "http://127.0.0.1:3229";
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({
  channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
});
const page = await browser.newPage({ viewport: { width: 720, height: 680 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(4000);
try {
  const world = basin(fromPublished(await (await fetch(base + "/api/world?lang=zh")).json()));
  await page.goto(base + "/zh/world");
  await page.locator(".o-world[data-ready=true]").waitFor();
  const box = await page.locator(".o-stick").boundingBox();
  const started = Date.now();
  await page.evaluate(() => {
    let prev = performance.now();
    window.samples = [];
    window.longs = 0;
    function frame(now) {
      window.samples.push(now - prev);
      prev = now;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    new PerformanceObserver((entries) => (window.longs += entries.getEntries().length)).observe({
      type: "longtask",
    });
  });
  async function read() {
    return page.evaluate(() => {
      window.dispatchEvent(new Event("blur"));
      return JSON.parse(localStorage.getItem("actify-starfall:free:1"));
    });
  }
  async function move(to, tolerance = 9, limit = 9) {
    let stalled = 0,
      prior = Infinity;
    for (let j = 0; j < limit; j++) {
      const s = await read(),
        d = distance(s.at, to);
      if (d < tolerance) return true;
      if (prior - d < 1) stalled++;
      else stalled = 0;
      if (stalled >= 2) break;
      prior = d;
      const speed = s.sailing ? 125 : 67,
        amount = Math.min(0.79, Math.max(0.25, d / 115));
      const seconds = Math.min(
        2.2,
        (d / (speed * amount)) * (s.sailing ? 0.92 : 0.97) + (s.sailing ? 0.19 : 0.036),
      );
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(
        x + ((to.x - s.at.x) / d) * amount * box.width * 0.36,
        y + ((to.y - s.at.y) / d) * amount * box.width * 0.36,
      );
      await page.waitForTimeout(Math.round(seconds * 1000));
      await page.mouse.up();
    }
    return distance((await read()).at, to) < tolerance;
  }
  async function action(type) {
    const root = page.locator(".o-world");
    for (let n = 0; n < 6; n++) {
      await page.waitForTimeout(135);
      if ((await root.getAttribute("data-target")) === type) {
        await page.keyboard.press("e");
        await page.waitForTimeout(180);
        if (await page.locator("dialog[open]").count()) await page.keyboard.press("Escape");
        return true;
      }
      if (!(await page.locator(".o-cycle").isVisible())) break;
      await page.keyboard.press("q");
    }
    return false;
  }
  async function fish() {
    await page.keyboard.press("f");
    await page.waitForFunction(() => {
      const n = document.querySelector(".o-gauge i"),
        a = document.querySelector(".o-gauge span");
      const x = parseFloat(n.style.left),
        y = parseFloat(a.style.left);
      return x >= y + 2 && x <= y + parseFloat(a.style.width) - 2;
    });
    await page.keyboard.press("f");
    await page.waitForTimeout(260);
  }
  const shots = process.env.WORLD_SHOTS;
  async function shot(name) {
    if (shots) await page.screenshot({ path: shots + "/tour-" + name + ".png" });
  }
  let visits = 0;
  let home = world.lands[0];
  async function board(l) {
    const d = dock(l);
    await move(point(l.x, l.y + 48), 10, 4);
    await move(point(l.x, d.y - 6), 10, 6);
    if (!(await action("pier"))) {
      await move(point(l.x, d.y - 2), 5, 3);
      assert.ok(await action("pier"), "board " + l.key + " at " + JSON.stringify((await read()).at));
    }
    assert.ok((await read()).sailing);
  }
  if ((await read()).room) assert.ok(await action("exit"));
  await board(home);
  for (let round = 0; Date.now() - started < 600000; round++) {
    for (const key of "marsh study spring orchard life startup ruin indie reef ai mist seo home".split(
      " ",
    )) {
      const l = world.lookup.get(key);
      let ok = false;
      for (let n = 0; n < 4 && !ok; n++) {
        const start = (await read()).at;
        const lane = { a: start, b: launch(l), path: [] };
        plotCourse(world, lane);
        if (!lane.path.length) {
          const nearest = world.lands.find((i) => distance(launch(i), start) < 50);
          if (nearest) await move(point(nearest.x, launch(nearest).y + 18));
          else await move(point(start.x + 42, start.y + 40));
          continue;
        }
        for (const p of lane.path.slice(1)) {
          if (!(await move(p, 12, 22))) break;
        }
        let at = (await read()).at;
        if (distance(at, launch(l)) < 42) {
          await fish();
          if (distance(at, dock(l)) > 40) await move(launch(l), 6, 3);
          ok = await action("beach");
        }
      }
      const after = await read();
      if (!ok) {
        console.log("detour", key, after.at);
        if (!after.sailing) await board(world.lookup.get(after.port));
        continue;
      }
      assert.equal(after.port, key);
      visits++;
      await move(add(l, point(0, 3)), 9);
      if (l.wild) {
        await action("relic");
        if (key === "marsh" || key === "spring") {
          const spot = l.spots.find((a) => a.kind === (key === "marsh" ? "nest" : "well"));
          if (key === "marsh") {
            await move(add(l, spot));
            await action("nest");
          }
        }
        if (["mist", "ruin"].includes(key)) {
          await move(add(l, point(49, 21)));
          await action("star");
        }
      } else {
        if (await action("door")) {
          await move(point(0, 8));
          await shot(key + "-room");
          await move(point(0, 58));
          assert.ok(await action("exit"));
        }
      }
      await shot(key);
      const picks = l.spots
        .filter(
          (a) =>
            ["berry", "bloom", "wood", "shell", "herb", "ore"].includes(a.kind) &&
            a.y >= 5 &&
            Math.abs(a.x) < l.rx * 0.86,
        )
        .sort((a, b) => Math.abs(a.x) - Math.abs(b.x))
        .slice(0, 3);
      for (const spot of picks) {
        await move(add(l, spot), 13, 4);
        await action(spot.kind);
      }
      for (const k of ["m", "b", "j"]) {
        await page.keyboard.press(k);
        await page.waitForTimeout(490);
        await page.keyboard.press("Escape");
      }
      await move(add(l, point(0, 39)), 10, 6);
      await board(l);
      await fish();
      const s = await read();
      console.log("tour", Math.round((Date.now() - started) / 1000), key, s.seen.length, s.stats);
      if (Date.now() - started >= 600000) break;
    }
  }
  const s = await read(),
    timing = await page.evaluate(() => {
      const a = window.samples.sort((x, y) => x - y);
      return {
        frames: a.length,
        p50: a[Math.floor(a.length * 0.5)],
        p95: a[Math.floor(a.length * 0.95)],
        over50: a.filter((v) => v > 50).length,
        longs: window.longs,
      };
    });
  assert.equal(s.story.journey, undefined);
  assert.equal(s.books.length, 0);
  assert.ok(
    !s.history.some((e) => ["shared", "helped"].includes(e.state)) &&
      !Object.values(s.events).some((e) => e.state === "accepted"),
  );
  assert.ok(s.seen.length >= 8 && s.stats.caught >= 5 && s.stats.gathered >= 5);
  assert.deepEqual(errors, []);
  console.log("PASS ten minutes", {
    duration: (Date.now() - started) / 1000,
    visits,
    lands: s.seen.length,
    stamps: s.relics.length,
    chart: s.chart.length,
    species: s.species,
    stats: s.stats,
    timing,
  });
} finally {
  await browser.close();
}
