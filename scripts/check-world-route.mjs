// A real-time playthrough. No fixture state, application hooks, timer overrides or test login.
// The pilot can read its own normal on-blur save and the same public chart a visitor sees.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { fromPublished } from "../src/lib/world/engine.ts";
import { basin, add, distance, dock, door, launch, point } from "../src/lib/world/open/geography.ts";
import { Lake } from "../src/lib/world/open/simulation.ts";
import { slot } from "../src/lib/world/open/save.ts";
import { byId, location, tracked } from "../src/lib/world/open/campaign.ts";
import { course, calls } from "../src/lib/world/open/shipping.ts";
import { puzzles } from "../src/lib/world/open/puzzles.ts";
import { actions, sites } from "../src/lib/world/open/legends.ts";
const base = process.env.LAKE_PREVIEW || "http://127.0.0.1:3229";
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const b = basin(fromPublished(await (await fetch(base + "/api/world?lang=zh")).json()));
const br = await chromium.launch({
  channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
});
const page = await br.newPage({ viewport: { width: 720, height: 710 } });
page.setDefaultTimeout(4200);
const root = page.locator(".o-world[data-ready=true]"),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const begun = Date.now();
const sleep = (n) => page.waitForTimeout(n);
async function shot(name) {
  if (process.env.WORLD_SHOTS) {
    await sleep(330);
    await page.screenshot({ path: process.env.WORLD_SHOTS + "/route-" + name + ".png" });
  }
}
async function read() {
  return page.evaluate((k) => {
    window.dispatchEvent(new Event("blur"));
    return JSON.parse(localStorage.getItem(k));
  }, slot);
}
let stick;
async function move(end, tol = 10) {
  let last = Infinity,
    failed = 0;
  for (let j = 0; j < 32; j++) {
    const s = await read(),
      d = distance(s.at, end);
    if (d < tol) return;
    if (last - d < 0.7) failed++;
    else failed = 0;
    if (failed > 2) break;
    last = d;
    const sail = s.sailing,
      run = d > 210,
      ratio = run ? 1 : Math.min(0.82, Math.max(0.24, d / (sail ? 150 : 105)));
    const speed = (sail ? 125 + (s.flags.motor ? 20 : 0) : 67) * (run ? 1.45 : ratio);
    const time = Math.min(2.6, (d / speed) * (sail ? 0.88 : 0.965) + (sail ? 0.172 : 0.03));
    const x = stick.x + stick.width / 2,
      y = stick.y + stick.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(
      x + (stick.width * 0.36 * ratio * (end.x - s.at.x)) / d,
      y + (stick.width * 0.36 * ratio * (end.y - s.at.y)) / d,
    );
    await sleep(time * 1000);
    await page.mouse.up();
  }
  const s = await read();
  assert.ok(distance(s.at, end) < tol, "Stalled " + JSON.stringify([s.port, s.sailing, s.at, end, tol]));
}
async function key(k) {
  await page.keyboard.press(k);
  await sleep(120);
}
async function act(id) {
  for (let j = 0; j < 12; j++) {
    await sleep(120);
    if ((await root.getAttribute("data-target")) === id) {
      await key("e");
      return;
    }
    if (!(await page.locator(".o-cycle").isVisible())) break;
    await key("q");
  }
  throw Error("out of reach " + id + " " + (await root.innerText()));
}
async function close() {
  if (await page.locator("dialog[open]").count()) await key("Escape");
}
async function leave() {
  const s = await read();
  if (s.room) {
    await move(point(0, 54));
    await act("exit");
  }
}
async function board() {
  await leave();
  const s = await read();
  if (s.sailing) return;
  const l = b.lookup.get(s.port);
  if (distance(dock(l), s.at) > 24) {
    await move(add(l, point(0, 74)), 9);
    await move(add(dock(l), point(0, -5)), 11);
  }
  await act("pier");
  assert.ok((await read()).sailing);
}
async function sail(to, range = 23) {
  const s = await read();
  assert.ok(s.sailing);
  const path = course(b, s.at, to).path;
  assert.ok(path.length > 1 || distance(to, s.at) <= range, "Missing course " + JSON.stringify([s.at, to]));
  for (const next of path.slice(1)) await move(next, next === to ? range : 10);
}
async function land(k) {
  let s = await read();
  if (s.port === k && !s.sailing) return;
  await board();
  await sail(launch(b.lookup.get(k)), 17);
  await act("beach");
  s = await read();
  assert.equal(s.port, k);
  assert.ok(!s.sailing);
}
async function site(a) {
  const l = a.l;
  if (a.sailing) {
    await board();
    await sail(a.pos, 38);
    return;
  }
  await land(a.key);
  if ((await read()).room && !a.room) await leave();
  const s = await read();
  if (!s.room && a.room) {
    if (s.at.y - l.y > 100) await move(add(l, point(0, 58)));
    await move(door(l), 12);
    await act("door");
    assert.ok((await read()).room);
  }
  if (!a.room) {
    const y = s.at.y - l.y;
    if (a.slot === "pier" && y < 115) await move(add(l, point(0, 70)), 9);
    if (a.slot !== "pier" && y > 110) await move(add(l, point(0, 64)), 9);
  }
  await move(a.pos, a.slot === "pier" ? 10 : 14);
}
async function stage(id, choice = 1) {
  const s = await read(),
    g = new Lake(b, s),
    q = byId.get(id) || tracked(g);
  assert.equal(q.id, id);
  if (!(await page.locator("dialog[open]").count())) {
    await site(location(g, q.where));
    if (id === "patch" || id === "launch" || id === "rescue") await shot(id);
    await act("mail." + id);
  }
  if (!id.startsWith("call.")) {
    await page.locator("dialog[open][data-kind=tale]").waitFor();
    if (id === "will" || id === "yu" || id === "home") await shot(id);
    await key(String(choice));
    if (q.puzzle) {
      for (const i of puzzles[q.puzzle].solution) await key(String(i + 1));
      await key("1");
    }
    await close();
  }
  const save = await read();
  if (id.startsWith("call.")) {
    assert.equal(save.mail.lights.length, 1 + Number(id.slice(5)));
    await shot(id);
  } else assert.equal(save.mail.pages[id], choice, id);
  console.log(id, Math.round((Date.now() - begun) / 1000) + "s");
  assert.deepEqual(errors, []);
}
async function chain(list) {
  for (const id of list.split(" ")) await stage(id);
}
async function buy() {
  await land("startup");
  const l = b.lookup.get("startup");
  await move(add(l, point(0, 62)));
  await move(add(l, point(60, 31)));
  await act("board");
  await page.getByText("买卖物品").click();
  await page.getByText(/买入 松枝/).click();
  await close();
  assert.ok((await read()).bag.wood);
}
async function lakeAdventure() {
  const pageChoice = async (text) => {
    await page.locator("dialog[open] .o-choice").filter({ hasText: text }).first().click();
    await sleep(180);
  };
  const entry = b.world.items.find((e) => ["lost-card", "split-words"].includes(e.slug) && e.legend);
  assert.ok(entry, "Use the isolated lake-ai preview catalog");
  const {zh, material, destination, tool} = entry.legend;
  const ruin = sites[tool];
  const flag = "legend." + entry.legend.ref;
  assert.ok(!(await read()).flags[flag]);
  await key("j");
  await pageChoice("湖上奇遇");
  await pageChoice(zh.title);
  await pageChoice("标记方向");
  await leave();
  const home = b.lookup.get("home");
  const resource = home.spots.filter(o => o.kind === material)
    .sort((a,b) => distance(a,point(0,60)) - distance(b,point(0,60)))[0];
  await move(add(home,point(0,60)));
  if (material==="berry") await move(add(home,point(resource.x,60)));
  await move(add(home,resource),13);
  await act(material);
  assert.ok((await read()).bag[material]);
  if (material==="berry") await move(add(home,point(resource.x,60)));
  await move(add(home,point(0,60)));
  await land(entry.island);
  const l = b.lookup.get(entry.island);
  const obj = l.spots.find((s) => s.entry === entry);
  await move(add(l, point(0, 60)));
  await move(add(l, point(obj.x, 58)));
  await move(add(l, obj));
  await act("legend");
  await shot("ai-resident");
  await pageChoice("接下委托");
  await pageChoice("沿金色方向标出发");
  assert.equal((await read()).flags[flag], 1);
  console.log("PASS reach the generated resident from a fresh cabin", Math.round((Date.now() - begun) / 1000));
  await move(add(l, point(obj.x, 58)));
  await move(add(l, point(0, 60)));
  await land(destination);
  await move(add(b.lookup.get(destination), point(-20, 56)));
  await act("legend");
  await pageChoice("制作" + zh.item);
  await shot("ai-item");
  await pageChoice("沿金色方向标出发");
  await page.reload();
  await root.waitFor();
  assert.equal((await read()).flags[flag], 2);
  console.log("PASS sail to craft and reload", Math.round((Date.now() - begun) / 1000));
  await land(ruin);
  await move(add(b.lookup.get(ruin), point(-20, 56)));
  await act("legend");
  await pageChoice(actions[tool][0]);
  await shot("ai-riddle");
  await pageChoice(zh.answer);
  assert.equal((await read()).flags[flag], 3);
  assert.deepEqual(errors, []);
  await shot("ai-ending");
  console.log("PASS generated puzzle via physical controls", Math.round((Date.now() - begun) / 1000));
}
async function runRoute() {
  await page.goto(base + "/zh/world");
  await root.waitFor();
  stick = await page.locator(".o-stick").boundingBox();
  if (process.argv.includes("--lake-ai")) return lakeAdventure();
  await chain("will knock");
  await leave();
  await move(point(-85, 58));
  await act("wood");
  assert.ok((await read()).bag.wood);
  await chain("plank patch deliver inspect");
  await land("indie");
  await move(add(b.lookup.get("indie"), point(0, 60)));
  const l = b.lookup.get("indie");
  const ores = l.spots.filter((o) => o.kind === "ore").sort((a, b) => b.y - a.y);
  for (const o of ores.slice(0, 2)) {
    await move(add(l, o), 13);
    await act("ore");
    await move(add(l, point(0, 56)));
  }
  await chain("bearing reflect beam rescue moored manifest bud petal pear shelve invite open office");
  await chain("flower pip reunion garden gear wheel mill works ticket");
  if (!(await read()).bag.wood) await buy();
  await stage("seats");
  await chain("pierfix coach rota wall card model rumour chart");
  if (!new Lake(b, await read()).c.night) {
    await move(point(-79, 17));
    await act("bed");
    await page.getByText(/睡到晚上/).click();
  }
  await chain("sight yu share last launch");
  for (const [i] of calls.entries()) {
    await stage("call." + i);
    if (i === 2) {
      const prev = await read();
      await page.reload();
      await root.waitFor();
      assert.deepEqual((await read()).mail.lights, prev.mail.lights);
    }
  }
  await stage("home");
  await sleep(3200);
  await shot("title");
  await sleep(6300);
  await chain("dawn sunday");
  assert.equal((await read()).mail.lights.length, 6);
  await shot("sunday");
  console.log("PASS fresh save → six chapters → sunday via player inputs");
}
try {
  await runRoute();
} catch (e) {
  await shot("failure");
  const s = await read();
  console.log(s?.at, s?.bag, s?.mail?.pages, (await root.innerText()).slice(0, 300));
  throw e;
} finally {
  await br.close();
}
