// Focused checkpoints complement check-world-route (which starts with no save).
// Fixtures use the campaign's actual prerequisites, puzzle solutions and rewards.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { fromPublished } from "../src/lib/world/engine.ts";
import { Lake } from "../src/lib/world/open/simulation.ts";
import { basin, point, dock, launch, add } from "../src/lib/world/open/geography.ts";
import { slot, storySlot, decode, encode, begin } from "../src/lib/world/open/save.ts";
import { byId, tracked, location, apply } from "../src/lib/world/open/campaign.ts";
import { puzzles } from "../src/lib/world/open/puzzles.ts";
import { fairPoint } from "../src/lib/world/open/calendar.ts";
import { eventPoint } from "../src/lib/world/open/director.ts";
import { shiftPoint } from "../src/lib/world/open/pilot.ts";
import { manifest, boxAt } from "../src/lib/world/open/postoffice.ts";
const origin = process.env.LAKE_PREVIEW || "http://127.0.0.1:3229";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const b = basin(fromPublished(await (await fetch(origin + "/api/world?lang=zh")).json()));
const br = await chromium.launch({
  channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
});
const p = await br.newPage({ viewport: { width: 1360, height: 820 } });
const errors = [];
const arm = (p) => {
  p.setDefaultTimeout(4500);
  p.on("pageerror", (e) => errors.push(e.message));
};
arm(p);
const root = ".o-world[data-ready=true]",
  dialog = "dialog[open]";
const wait = (ms) => p.waitForTimeout(ms);
const shot = async (name, t = p) => {
  await t.waitForTimeout(360);
  if (process.env.WORLD_SHOTS)
    await t.screenshot({ path: process.env.WORLD_SHOTS + "/mail-" + name + ".png" });
};
const ready = async (t) => {
  await t.locator(root).waitFor();
  await t.waitForTimeout(240);
};
const key = async (k) => {
  await p.keyboard.press(k);
  await wait(130);
};
const click = async (text) => {
  await p
    .locator(dialog)
    .getByText(text, { exact: typeof text === "string" })
    .first()
    .click();
  await wait(130);
};
async function read(t = p) {
  return decode(
    await t.evaluate((k) => {
      window.dispatchEvent(new Event("blur"));
      return JSON.parse(localStorage.getItem(k));
    }, slot),
  );
}
async function fixture(s) {
  s.stamp = Date.now();
  await p.goto(origin + "/icon");
  await p.evaluate(
    ([k, r, c]) => {
      localStorage.setItem(k, r);
      localStorage.removeItem(c);
    },
    [slot, encode(decode(s)), storySlot],
  );
  await p.goto(origin + "/zh/world");
  await ready(p);
  assert.deepEqual((await read()).mail.pages, s.mail.pages);
}
async function interact(id) {
  for (let k = 0; k < 10; k++) {
    if ((await p.getAttribute(root, "data-target")) === id) {
      await key("e");
      return;
    }
    await key("q");
  }
  throw Error("Missing " + id + " " + (await p.innerText(root)));
}
function at(s, port, where, room = false, sailing = false) {
  s.port = port;
  s.room = room;
  s.sailing = sailing;
  s.at = point(where.x, where.y);
  s.boat = sailing ? s.at : launch(b.lookup.get(port));
  return s;
}
const g = new Lake(b, begin(b, 264, Date.now()));
Object.assign(g.s.bag, { wood: 24, berry: 4, ore: 9, shell: 12, coin: 29 });
function stage(id, complete = true) {
  const q = byId.get(id) || tracked(g);
  assert.equal(q.id, id);
  if (q.gate === "stars" && !g.c.night) g.rest(true);
  const a = location(g, q.where);
  g.nearest = a.l;
  at(g.s, a.key, a.pos, a.room, a.sailing);
  if (complete) assert.ok(apply(g, id, 0, q.puzzle ? puzzles[q.puzzle].solution : []), id);
}
function series(seq) {
  seq.split(" ").forEach((id) => stage(id));
}
const snap = () => decode(JSON.parse(encode(g.s)));
try {
  series(
    "will knock plank patch deliver inspect bearing reflect beam rescue moored manifest bud petal pear shelve invite open office",
  );
  const home = b.lookup.get("home");
  await fixture(at(snap(), "home", point(0, -36), true));
  await interact("cabin");
  for (const text of ["修好屋檐", "扩建廊台", "挂牌湖畔邮局"]) await click(text);
  await click("窗下左侧");
  await click("桌上灯塔");
  await click("窗下右侧");
  await click("三卷梨树书");
  await key("Escape");
  await shot("cabin");
  await p.reload();
  await ready(p);
  const built = await read();
  assert.equal(built.flags.cabin, 3);
  assert.deepEqual(built.mail.furnishings, [3, 4, 0, 0]);
  await key("Escape");
  await click("开启夜邮音乐");
  assert.equal((await read()).mail.sound, true);
  if (await p.locator(dialog).count()) await key("Escape");
  await key("j");
  await click("湖区节历");
  await shot("calendar");
  await key("Escape");
  await key("l");
  await click("重读信件与线索");
  await shot("archive");
  await key("Escape");
  console.log("PASS home, decorations, reload, music preference, calendar, letter archive");
  const life = b.lookup.get("life");
  const summer = snap();
  summer.age = 1;
  await fixture(at(summer, life.key, fairPoint(life)));
  await interact("festival");
  await click("参加庆典");
  assert.equal((await read()).stats.fairs, 1);
  await key("Escape");
  await shot("seed");
  await fixture(at(snap(), "home", eventPoint(home)));
  await interact("incident");
  await shot("incident");
  await click(/今天先不管/);
  assert.ok((await read()).flags["tale.home"]);
  console.log("PASS festival and island story");
  await fixture(at(snap(), "home", boxAt(home)));
  await interact("postbox");
  await shot("post");
  const letter = Array.from(manifest(b).values()).find((r) => r.e.kind === "note");
  assert.ok(letter);
  await click(letter.e.title);
  let profile = await read();
  assert.equal(profile.mail.packet.ref, letter.ref);
  await key("m");
  assert.equal(await p.getAttribute(".o-atlas [data-focus]", "data-focus"), letter.origin.key);
  await key("Escape");
  await fixture(
    at(
      profile,
      letter.origin.key,
      add(
        letter.origin,
        letter.origin.spots.find((o) => o.entry === letter.e),
      ),
    ),
  );
  await interact("article");
  await click("出发");
  profile = await read();
  assert.ok(profile.mail.packet.packed);
  await key("m");
  assert.equal(await p.getAttribute(".o-atlas [data-focus]", "data-focus"), letter.to.key);
  await key("Escape");
  await fixture(at(profile, letter.to.key, boxAt(letter.to)));
  await interact("postbox");
  await click("投递");
  await shot("receipt");
  profile = await read();
  assert.equal(profile.stats.delivered, 1);
  assert.equal(profile.mail.packet, null);
  console.log("PASS manuscript pickup and red postbox receipt");
  await fixture(at(snap(), "home", dock(home)));
  await interact("ferry");
  await click(/替班 · 守灯船/);
  await click("接人");
  await shot("shift");
  profile = await read();
  assert.equal(profile.mail.shift.kind, "crew");
  await key("m");
  assert.equal(await p.getAttribute(".o-atlas [data-focus]", "data-focus"), "seo");
  await key("Escape");
  let done = 0;
  while (profile.mail.shift) {
    const a = shiftPoint(new Lake(b, profile));
    assert.ok(a);
    await fixture(at(profile, "home", a.place, false, true));
    await interact("shift");
    profile = await read();
    if (++done > 4) throw Error("Shift stalled");
  }
  assert.equal(profile.stats.stamps, 1);
  await shot("finish");
  console.log("PASS take over ferry and restore between markers");
  Object.assign(g.s.flags, { whale: 1, duck: 1 });
  series(
    "flower pip reunion garden gear wheel mill works ticket seats pierfix coach rota wall card model rumour chart sight yu share last launch",
  );
  for (let i = 0; i < 6; i++) {
    const id = "call." + i;
    stage(id, false);
    if ([2, 4, 5].includes(i)) {
      await fixture(snap());
      await interact("mail." + id);
      await wait(1800);
      await shot("light" + i);
      const awake = await read();
      assert.equal(awake.mail.lights.length, i + 1);
      assert.equal(awake.mail.night, awake.age);
    }
    stage(id);
  }
  console.log("PASS personalized salute, lanterns, duckling and whale");
  series("home dawn sunday");
  await fixture(snap());
  await key("l");
  await click("重读信件与线索");
  await click(/藏书林 · 纸船/);
  assert.match(await p.innerText(dialog), /救过的那只小鸭/);
  await key("Escape");
  await interact("seat");
  await click(/一起出航/);
  profile = await read();
  assert.equal(profile.flags.weekend, 1);
  await fixture(at(profile, "home", dock(home)));
  await interact("pier");
  await shot("outing");
  profile = await read();
  assert.ok(profile.sailing);
  await fixture(at(profile, "home", launch(life), false, true));
  await interact("beach");
  profile = await read();
  assert.ok(profile.flags["sketch.life"]);
  await p.reload();
  await ready(p);
  await key("j");
  await click("老余的明信片");
  await click("花信屿");
  await p.locator(".o-print").waitFor();
  assert.ok(
    await p
      .locator(".o-print")
      .evaluate((el) => el.getContext("2d").getImageData(0, 0, 1, 1).data[3] === 255),
  );
  await shot("card");
  console.log("PASS log replay, Sunday invitation, boarding, new island sketch and album after reload");
  const phone = await br.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 568 },
    deviceScaleFactor: 1,
  });
  arm(phone);
  await phone.goto(origin + "/world");
  await ready(phone);
  const fits = async () =>
    assert.ok(
      await phone.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          Array.from(document.querySelectorAll("dialog[open],.o-quest,.o-use")).every((el) => {
            const r = el.getBoundingClientRect();
            return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
          }),
      ),
    );
  await fits();
  await phone.locator(".o-use").tap();
  await phone.locator(dialog).waitFor();
  await fits();
  await shot("phone", phone);
  assert.ok(
    await phone
      .locator(dialog + " .o-choice")
      .last()
      .evaluate(
        (el) =>
          el.getBoundingClientRect().bottom <= el.closest("dialog").getBoundingClientRect().bottom + 1,
      ),
    "opening choices fit the small portrait screen",
  );
  await phone
    .locator(dialog + " .o-choice")
    .first()
    .tap();
  assert.equal((await read(phone)).mail.pages.will, 1);
  if (await phone.locator(dialog).count()) await phone.keyboard.press("Escape");
  await phone.setViewportSize({ width: 710, height: 335 });
  await fits();
  await phone.locator(".o-quest").tap();
  await phone.locator(dialog).waitFor();
  await shot("wide", phone);
  await fits();
  await phone.close();
  assert.deepEqual(errors, []);
  console.log("PASS EN 320 × 568 touch + 710 × 335 landscape, no page exceptions");
} catch (e) {
  await shot("failure");
  console.error((await p.innerText(root)).slice(0, 360));
  throw e;
} finally {
  await br.close();
}
