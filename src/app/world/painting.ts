import { type Lake, type Near } from "@/lib/world/open/simulation";
import {
  type Point,
  type Land,
  near,
  lerp,
  point,
  clamp,
  distance,
  ferry,
  bottleSpot,
} from "@/lib/world/open/geography";
import { harvest, bloomAt, animal, resident } from "@/lib/world/open/climate";
import { edition } from "@/lib/world/open/supplies";
import { localJobs } from "@/lib/world/open/errands";
import { focused, progress, waypoint } from "@/lib/world/open/legends";
import { regions, rng } from "@/lib/world/engine";
import { aided, bondCount, workshopDay } from "@/lib/world/open/neighbors";
import { hall,landmark } from "./settlement-art";
import { hallSite } from "@/lib/world/open/growth";
import { colors as lanternColors } from "@/lib/drift/contract";
import type { Find } from "@/lib/world/open/tides";
import { postalBoat, skiff } from "../../../world-lab/art.mjs";
import { trail, castOnStage, streets, channels, salute } from "./lights";
import { atSea } from "@/lib/world/open/shipping";
import { portOfEntry } from "@/lib/world/open/bearing";
import { parlour, festivities } from "./cabin-art";
import {
  cream,
  ink,
  peach,
  gold,
  rect,
  ray,
  oval,
  twinkle,
  token,
  critter,
  walker,
  sheet,
  roomArt,
  shoreArt,
  props,
  type G,
} from "./sprites";

const { sin, cos, PI, round: R, floor: F, abs } = Math;
function waterTile(seed: number) {
  const g = sheet(384, 384),
    rand = rng(seed);
  rect(g, 0, 0, 384, 384, "#193554");
  for (let i = 0; i < 1000; i++) {
    const x = rand() * 384,
      y = rand() * 384;
    for (let n = 0; n < 4; n++) {
      const w = rand() * 40 + 9,
        h = 1 + rand() * 3;
      const a = x + rand() * 8,
        b = y + n * 2,
        c = rand() < 0.3 ? "#32727f3f" : "#0a193420";
      rect(g, a, b, w, h, c);
      if (a + w >= 384) rect(g, a - 384, b, w, h, c);
      if (b + h >= 384) rect(g, a, b - 384, w, h, c);
    }
  }
  return g.canvas;
}
function whale(g: G, t: number) {
  const tail = R(sin(t * 1.8) * 3);
  oval(g, 0, 2, 35, 7, "#0b2242");
  oval(g, -4, -1, 26, 10, "#274567");
  oval(g, -7, -3, 23, 7, "#537eaa");
  for (let j = 0; j < 19; j++)
    rect(g, 11 + j, 1 - j * 0.23 + sin(j / 19) * tail, 1, 6 - j * 0.2, "#486c9b");
  oval(g, 31, -5 + tail, 7, 2, "#72a4c2");
  oval(g, 26, -7 + tail, 4, 3, "#5284b1");
  rect(g, -23, -4, 3, 3, ink);
  rect(g, -23, -4, 1, 1, cream);
  for (let i = 0; i < 7; i++) rect(g, -15 + i * 4, -2 - sin(i) * 4, 2, 1, "#aaefff");
  oval(g, -9, 3, 6, 3, "#315888");
  for (let i = 0; i < 14; i++) {
    const f = (t * 0.8 + i / 14) % 1;
    rect(g, -8 + sin(i * 2) * f * 9, -9 - 58 * f * (1 - f), 1, 2, "#a2d6ec");
  }
}
function driftArt(g: G, item: Find, t: number, pod: boolean) {
  const a = (item.seed % 100) + t;
  const bob = R(sin(a * 1.9) * 1.5);
  ribbon(g, point(), item.type === "whale" ? 39 : 15, a * 0.5, "#82c9d2");
  g.translate(0, bob);
  if (item.type === "whale") {
    whale(g, a);
    if (pod) {
      g.save();
      g.translate(34, 22);
      g.scale(0.55, 0.55);
      whale(g, a + 1);
      g.restore();
    }
  } else if (item.type === "crate") {
    rect(g, -8, -12, 17, 14, ink);
    rect(g, -7, -11, 15, 12, "#c2724e");
    rect(g, -5, -9, 11, 8, "#65363d");
    for (let j = 0; j < 9; j++) rect(g, -5 + j, -9 + j, 3, 1, gold);
    rect(g, -6, -12, 13, 1, cream);
  } else if (item.type === "bottle") {
    rect(g, -2, -12, 5, 9, ink);
    rect(g, -3, -12, 7, 3, gold);
    oval(g, 0, -3, 5, 6, ink);
    oval(g, 0, -4, 4, 5, "#4ccbbf");
    rect(g, -2, -6, 5, 5, cream);
    ray(g, 0, -5, 20, "#7de4cd");
  } else if (item.type === "lost") {
    for (let j = 0; j < 6; j++)
      rect(g, -19 + j, -6 + j, 39 - 2 * j, 1, j === 0 ? gold : j < 4 ? "#bb5141" : ink);
    rect(g, -10, -24, 1, 19, "#b67356");
    rect(g, -10, -24, 9, 6, cream);
    rect(g, -2, -23, 6, 6, peach);
    walker(g, 4, -8, 0, 0, "#8a8deb");
  } else if (item.type === "comet") {
    ray(g, 0, 0, 35, "#ffbd56");
    twinkle(g, 0, -4, cream, 6);
    for (let j = 0; j < 15; j++) rect(g, sin(j + a) * 5, j * 2, 5, 1, "#ffdf9d8b");
  } else {
    for (let j = 0; j < 8; j++) {
      const x = sin(j * 13 + a) * 18,
        y = cos(j * 17 + a) * 10;
      oval(g, x, y, 4, 1, "#86c9d0");
      rect(g, x - 5, y - 1, 2, 3, "#bbdfef");
    }
  }
  glint(g, 0, item.type === "lost" ? -39 : item.type === "whale" ? -28 : -20, a);
}
function drawWater(g: G, w: number, h: number, x: number, y: number, t: number, tile: HTMLCanvasElement) {
  for (let i = F(x / 384) * 384; i < x + w; i += 384)
    for (let j = F(y / 384) * 384; j < y + h; j += 384) g.drawImage(tile, i, j);
  for (let i = 0; i < 280; i++) {
    const xx = x + ((i * 4957 + 90000 * w - x + sin(i + t * 0.68) * 5) % w);
    const yy = y + ((i * 947 + 80000 * h - y) % h);
    const f = sin(t * 1.5 + i * 2.31);
    if (i % 17 === 0 && f > 0.8) twinkle(g, xx, yy, "#9bdddd", 1);
    else rect(g, xx, yy, 7 + f * 5 + (i % 8), 1, f > 0.5 ? "#579aa88a" : "#0f213ea6");
  }
}
function fog(g: G, w: number, h: number, c: string, opacity: number) {
  const grad = g.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.14,
    w / 2,
    h / 2,
    Math.hypot(w, h) * 0.49,
  );
  grad.addColorStop(0, c + "00");
  grad.addColorStop(
    1,
    c +
      R(opacity * 255)
        .toString(16)
        .padStart(2, "0"),
  );
  rect(g, 0, 0, w, h, grad);
}
function ribbon(g: G, p: Point, radius: number, t: number, color: string) {
  for (let j = 0; j < 16; j++) {
    const x = p.x + cos(t + (j * PI) / 8) * radius;
    const y = p.y + sin(t + (j * PI) / 8) * radius * 0.45;
    rect(g, x, y, 2, 1, color);
  }
}
function glint(g: G, x: number, y: number, t: number) {
  const h = R(sin(t * 2.9) * 2);
  ray(g, x, y + h, 11, "#ffc55b");
  twinkle(g, x, y + h, cream, 2);
}
function shoreBottle(g: G, t: number) {
  const bob = R(sin(t * 1.9) * 1.6);
  ribbon(g, point(), 13, t * 0.45, "#91f0dd");
  g.translate(0, bob);
  ray(g, 0, -6, 23, "#52ffe3", "83");
  rect(g, -3, -17, 7, 10, ink);
  rect(g, -2, -16, 5, 3, gold);
  rect(g, -4, -13, 9, 3, "#8df4ec");
  oval(g, 0, -4, 7, 7, ink);
  oval(g, 0, -5, 6, 6, "#3caaa8");
  rect(g, -4, -9, 8, 8, "#c08356");
  rect(g, -3, -9, 7, 6, cream);
  rect(g, -2, -6, 4, 2, "#de695a");
  rect(g, -5, -8, 2, 5, "#c9fff1");
  rect(g, -3, 0, 7, 1, "#93eee6");
  glint(g, 7, -17, t);
}
// Lanterns remember the three seal colours, never the letter or its author.
const lamps = Object.entries(lanternColors);
function bottleLights(g: G, t: number, x: number, y: number, flags: Record<string, number>) {
  for (const [i, [name, color]] of lamps.entries()) {
    if (!flags["bottle." + name]) continue;
    const px = x + 34 + i * 18 + R(sin(t * 0.7 + i) * 2);
    const py = y + 9 + R(sin(t * 1.4 + i) * 2) + (i === 1 ? 6 : 0);
    ray(g, px, py - 5, 15, color, "91");
    rect(g, px - 5, py - 1, 11, 2, ink);
    rect(g, px - 4, py - 8, 9, 7, color);
    rect(g, px - 2, py - 7, 5, 5, cream);
    rect(g, px - 3, py - 10, 7, 2, ink);
    for (let k = 1; k < 5; k++)
      rect(g, px - 3 + R(sin(t * 2 + k) * 2), py + k * 3, 8 - k, 1, color + "88");
  }
}
function grounded(g: G, x: number, y: number, draw: () => void) {
  g.save();
  g.translate(R(x), R(y));
  draw();
  g.restore();
}
export function painting(canvas: HTMLCanvasElement, game: Lake) {
  const g = canvas.getContext("2d", { alpha: false })!;
  const tile = waterTile(game.b.seed),
    postal = postalBoat(),
    skipper = skiff(),
    prop = props();
  const terrain = new Map<string, HTMLCanvasElement>();
  let center = { ...game.s.at },
    room = game.s.room,
    scale = 2;
  let motion = 0,
    focus = 0,
    previous: HTMLCanvasElement | undefined;
  let lastFlash = 0;
  let zoom = 1;
  const drawTrail = trail(game);
  const wakes: (Point & { t: number; nx: number; ny: number })[] = [];
  function resize() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    scale = Math.max(1.5, Math.min(width / 533, height / 345), Math.max(width / 840, height / 580));
    if (width < 600) scale = Math.max(1.48, width / 255, height / 600);
    canvas.width = R(width / scale);
    canvas.height = R(height / scale);
    g.imageSmoothingEnabled = false;
  }
  function texture(l: Land, season: number, indoor = false) {
    const id = l.key + ":" + season + (indoor ? "/room" : "");
    if (!terrain.has(id)) {
      if (terrain.size >= 9) terrain.delete(terrain.keys().next().value!);
      terrain.set(id, indoor ? roomArt(l) : shoreArt(l, season));
    }
    return terrain.get(id)!;
  }
  function draw(dt: number, reduced: boolean, target?: Near) {
    const { s, b, c, velocity: v } = game;
    const final = atSea(s) && s.sailing;
    const arrival =
      game.scene.startsWith("call.") && !game.moving ? Math.sin((Math.PI * game.cinematic) / 6) : 0;
    const wide = final ? (s.mail.pages.return ? 0.61 : 0.8 - 0.115 * arrival) : s.flags.sitting ? 0.82 : 1;
    zoom = lerp(zoom, reduced ? 1 : wide, 1 - Math.exp(-dt * 1.65));
    if (Math.abs(zoom - 1) < 0.001) zoom = 1;
    const w = Math.ceil(canvas.width / zoom),
      h = Math.ceil(canvas.height / zoom);
    g.save();
    g.scale(zoom, zoom);
    if (!reduced) motion += dt;
    const t = motion;
    if (!reduced && game.flash > lastFlash) {
      const frozen = sheet(w, h);
      frozen.drawImage(canvas, 0, 0);
      previous = frozen.canvas;
    }
    lastFlash = game.flash;
    if (room !== s.room) {
      room = s.room;
      center = { ...s.at };
      wakes.length = 0;
    }
    const f = reduced ? 1 : 1 - Math.exp(-dt * 9);
    const lead = s.room || reduced ? 0 : Math.min(0.22, Math.min(w, h) / 1450);
    center.x = lerp(center.x, s.room ? clamp(s.at.x * 0.8, -55, 55) : s.at.x + v.x * lead, f);
    center.y = lerp(
      center.y,
      s.room ? -10 + s.at.y * 0.65 : s.at.y - 22 + v.y * lead - (reduced ? 0 : arrival * 45),
      f,
    );
    const x = R(center.x - w / 2),
      y = R(center.y - h / 2);
    const layers: { y: number; draw: () => void }[] = [];
    function layer(z: number, draw: () => void) {
      layers.push({ y: z, draw });
    }
    const inView = (p: Point, pad = 64) =>
      p.x >= x - pad && p.x <= x + w + pad && p.y >= y - pad && p.y <= y + h + pad;
    const fire = (a: number, d: number) => {
      for (let n = 0; n < 6; n++)
        rect(g, a - 5 + n * 2, d - 2 - Math.abs(sin(t * 4 + n) * 5), 2, 8, n % 2 ? peach : gold);
      ray(g, a, d, 31, "#ff8b30", "a5");
    };
    function citizen(l: Land) {
      const person = resident(l, c);
      if (!person || person.inside !== s.room) return;
      const { pos } = person;
      layer(pos.y, () => {
        walker(
          g,
          pos.x,
          pos.y,
          PI,
          person.moving ? sin(t * 10) : 0,
          ["#95c975", "#be9dea", "#54c1bf", "#ef9cc3"][l.style % 4],
        );
        if (localJobs(s, l.key).length) glint(g, pos.x, pos.y - 31, t);
      });
    }
    g.save();
    g.translate(-x, -y);
    castOnStage(g, game, t, layer);
    if (s.room) {
      const l = game.land;
      rect(g, x, y, w, h, "#161222");
      g.drawImage(texture(l, c.season, true), -141, -118);
      parlour(g, game, t);
      ray(g, -10, -58, 72, "#ffad46", "54");
      fire(74, 9);
      citizen(l);
      for (const [a, d] of [
        [-73, -42],
        [73, -68],
        [-79, -12],
        [74, -22],
        [0, 56],
      ])
        glint(g, a, d, t);
    } else {
      drawWater(g, w, h, x, y, t, tile);
      channels(g, game, t, layer, inView, postal, whale);
      if (c.winter) {
        const cap = b.lookup.get("snow")!;
        for (let j = 0; j < 470; j += 3) {
          const i = cap.y + j;
          rect(g, cap.x - 20, i, 41, 3, "#93cde2");
          rect(g, cap.x - 20, i, 3 + cos(j) * 2, 3, "#def2e9");
          rect(g, cap.x + 17, i, 3 + sin(j) * 2, 3, "#c4e9ee");
          if (j % 15 === 0) rect(g, cap.x + sin(j) * 8, i, 3, 2, "#5888a5");
        }
      }
      for (const lane of b.routes) {
        const ship = ferry(lane, s.age);
        if (ship && inView(ship))
          layer(ship.y, () =>
            grounded(g, ship.x, ship.y + sin(t * 2), () => {
              if (ship.left) g.scale(-1, 1);
              g.drawImage(postal, -30, -34);
              ray(g, 12, -17, 20, "#ff8a35");
            }),
          );
        for (let j = 1; j < lane.path.length; j++) {
          const a = lane.path[j - 1],
            d = lane.path[j],
            n = distance(a, d);
          for (let i = (t * 13) % 37; i < n; i += 37) {
            const u = lerp(a.x, d.x, i / n),
              k = lerp(a.y, d.y, i / n);
            if (inView({ x: u, y: k }, 6)) rect(g, u, k, 5, 1, "#8ae4e5ab");
          }
        }
      }
      for (const item of game.finds) {
        if (inView(item))
          layer(item.y, () => grounded(g, item.x, item.y, () => driftArt(g, item, t, !!s.flags.whale)));
      }
      const lands = (w > 360 || h > 360 ? b.lands : near(b, center)).filter((l) => inView(l, 300));
      for (const l of lands) {
        const season = l.wild === "snow" ? 3 : c.season;
        g.drawImage(texture(l, season), l.x - 276, l.y - 229);
        streets(g, game, l, t, layer);
        layer(l.y + 62, () => festivities(g, game, l, t));
        salute(g, game, l, t, layer, postal);
        citizen(l);
        const lit = !!s.flags.beacon || !!game.story.current.lit;
        const drawProp = (k: string, X: number, Y: number, seed: number) => {
          const fade = Y > s.at.y && Y < s.at.y + 100 && abs(s.at.x - X) < (k === "pine" ? 19 : 61);
          if (fade) g.globalAlpha = 0.39;
          prop(g, k, X, Y, seed, season, lit);
          g.globalAlpha = 1;
        };
        if (!l.wild) {
          const collection=game.growth.halls.get(l.key);
          if(collection)layer(l.y+hallSite.y,()=>hall(g,l.x+hallSite.x,l.y+hallSite.y,collection.level,regions[l.zone].color,t));
          layer(l.y - 17, () => {
            oval(g, l.x, l.y - 17, 63, 10, "#16182f6e");
            drawProp(l.zone, l.x, l.y - 14, l.style);
            if (l.zone === "home" || l.zone === "study" || l.zone === "indie" || l.zone === "life") {
              for (let i = 0; i < 6; i++) {
                const f = (t * 0.4 + i / 6) % 1;
                oval(
                  g,
                  l.x + 18 + sin(f * 4) * 5 + f * 9,
                  l.y - 104 - f * 36,
                  R(2 + f * 6),
                  2,
                  "#f6ccc346",
                );
              }
            }
            if (l.zone === "home" && s.bag.bell) {
              rect(g, l.x + 36, l.y - 50, 1, 12, cream);
              oval(g, l.x + 36 + sin(t), l.y - 38, 3, 2, gold);
            }
            if (l.zone === "seo" && lit) {
              const a = cos(t * 0.54) * 0.7;
              g.save();
              g.translate(l.x, l.y - 106);
              g.rotate(a);
              const beam = g.createLinearGradient(0, 0, 249, 0);
              beam.addColorStop(0, "#ffdb856e");
              beam.addColorStop(1, "#ffdb8500");
              g.fillStyle = beam;
              g.beginPath();
              g.moveTo(0, 0);
              g.lineTo(250, -43);
              g.lineTo(250, 43);
              g.fill();
              g.restore();
            }
            ray(g, l.x + l.doorX, l.y - 22, 54, "#ff8b34", "80");
            for (let j = 0; j < l.tier; j++) prop(g, "lamp", l.x - 38 + j * 18, l.y - 10, j, season);
          });
          for (const d of [-1, 1]) {
            for (let n = 0; n < 4; n++) {
              const a = l.x + d * (51 + n * 21),
                m = l.y - 90 - ((l.style * n) % 14);
              layer(m, () => drawProp("pine", a, m, l.style + n + d * 11));
            }
          }
          if ((l.zone === "life" && s.flags.fair) || (l.zone === "startup" && s.flags.crane) || l.tier >= 3)
            layer(l.y - 64, () => drawProp("startup", l.x + 73, l.y - 77, l.style));
          if (
            (l.zone === "life" && game.story.current.decor) ||
            (l.zone === "study" && game.story.current.shelf)
          )
            layer(l.y - 64, () => drawProp("tree", l.x - 75, l.y - 72, l.style));
        } else {
          layer(l.y - 40, () =>
            drawProp(
              l.wild === "haven"
                ? "home"
                : l.wild === "ruin"
                  ? "ai"
                  : l.wild === "mist"
                    ? "seo"
                    : l.wild === "reef"
                      ? "gem"
                      : "tree",
              l.x,
              l.y - 42,
              l.style,
            ),
          );
        }
        if (
          l.key === "home" ||
          l.key === "marsh" ||
          l.key === "snow" ||
          (l.key === "study" && s.flags.shelter)
        ) {
          const a = animal(l, s.age);
          layer(a.y, () => critter(g, a.x, a.y, l.key === "study" ? "marsh" : l.key, R(sin(t * 3) * 2)));
        }
        const px = l.x,
          py = l.y + l.pierY;
        const goal = b.lookup.get(s.goal);
        if (goal && s.sailing && portOfEntry(game, goal) === l && inView({ x: px, y: py }, 50)) {
          // The pennant on the chart has a counterpart at the actual landing pier.
          const y = py - 39;
          rect(g, px + 16, y, 2, 32, ink);
          rect(g, px + 16, y, 1, 31, cream);
          for (let j = 0; j < 13; j++) {
            const flap = R(sin(t * 3 - j * 0.3) * j * 0.13);
            rect(g, px + 17 + j, y + flap, 1, 9 - F(j / 3), "#f89159");
            rect(g, px + 17 + j, y + flap, 1, 6 - F(j / 3), gold);
          }
          glint(g, px + 16, y - 2, t);
        }
        if (!l.wild) {
          const at = bottleSpot(l);
          if (inView(at, 32)) layer(at.y, () => grounded(g, at.x, at.y, () => shoreBottle(g, t)));
          if (l.key === "home") bottleLights(g, t, px, py, s.flags);
        }
        for (const a of [-1, 1]) {
          prop(g, "lamp", px + a * 14, py - 7, 1, season);
          ray(g, px + a * 14, py, 17, "#ffad39", "90");
          for (let j = 0; j < 11; j++)
            rect(g, px + a * 14 + cos(t * 1.7 + j) * 3, py + 6 + j * 2, 3 + sin(t + j) * 2, 1, "#ffac5561");
        }
        if (
          (s.flags.fleet && l.zone === "seo") ||
          (s.story.book?.festival && l.zone === "home") ||
          (s.flags.moon && l.wild === "moon")
        ) {
          for (let i = 0; i < 16; i++)
            prop(g, "lamp", px + cos(i * 2.3) * 180, py + 16 + i * 3 + sin(t + i) * 2, i, season);
        }
        for (const o of l.spots) {
          const a = l.x + o.x,
            d = l.y + o.y;
          if (!inView({ x: a, y: d }, 90)) continue;
          if (o.kind === "pine" || o.kind === "shrub") {
            layer(d, () => drawProp(o.kind, a, d, o.variant));
            continue;
          }
          if (o.kind === "door" || o.kind === "pier") continue;
          if (o.kind === "fish") {
            ribbon(g, { x: a + 6, y: d + 46 }, 13, t * 0.7, "#abeeeb");
            if (sin(t * 2) > 0) oval(g, a + 4 + cos(t * 2) * 9, d + 45, 5, 2, "#16384e");
            continue;
          }
          const item = harvest(s, l, o, c);
          if (!item && ["wood", "ore", "shell", "herb", "berry", "bloom"].includes(o.kind)) continue;
          const type = item || o.kind;
          layer(d, () => {
            grounded(g, a, d, () => {
              if (o.entry?.legend && progress(s, o.entry.legend) < 3) {
                walker(g, o.x < 0 ? -10 : 10, -2, 1.5, sin(t * 2) * 0.22, "#66cbe4");
                glint(g, o.x < 0 ? -10 : 10, -34, t);
              }
              if(o.entry)landmark(g,o.entry,o.variant,t,aided(s,o.entry),bondCount(game,o.entry),
                o.entry.status==="Live"&&s.taken[workshopDay(o.entry)]!==game.c.day);
              else token(g, type, o.variant, t);
              if (o.kind === "pot" && bloomAt(s) !== "empty")
                token(g, bloomAt(s) === "ripe" ? "glow" : "herb", 0, t);
              if (o.kind === "board" && (game.story.current.island === l.key || localJobs(s, l.key).length))
                glint(g, 0, -33, t);
              if (o.entry && !s.books.includes(edition(o.entry))) glint(g, 0, -21, t);
              if (item && sin(t * 1.6 + o.variant) > 0.72) twinkle(g, 3, -14, cream, 1);
              if (o.kind === "relic" && s.relics.includes(l.key)) ray(g, 0, -14, 22, "#ffae3f");
            });
          });
        }
        if (c.night || s.bag.lamp || l.wild === "moon") {
          for (let j = 0; j < 24; j++) {
            const u = l.x + sin(j * 6.1 + t * 0.14) * l.rx * 0.89,
              z = l.y + cos(j * 2.3 + t * 0.35) * 93;
            if (sin(t * 1.3 + j) > 0.1) {
              rect(g, u, z, 2, 1, cream);
              ray(g, u, z, 7, "#ffcd46");
            }
          }
        }
        for (let j = 0; j < (s.flags.duck ? 4 : 2); j++) {
          const a = l.x + 114 + sin(t * 0.18 + j * 0.2) * 38,
            d = l.y + l.pierY + 6 + cos(t * 0.26 + j) * 8;
          ribbon(g, { x: a, y: d }, 7, t * 0.7, "#b7cadd");
          rect(g, a - 3, d - 3, 7, 4, cream);
          rect(g, a - 4, d - 6, 3, 3, cream);
          rect(g, a - 6, d - 4, 3, 1, gold);
        }
      }
      if (game.story.current.moment?.crossing && s.sailing) {
        const key = game.story.current.moment.crossing;
        glint(g, s.at.x + 38, s.at.y - 12, t);
        if (key === "ducks") critter(g, s.at.x + 45, s.at.y, "marsh", 0);
        if (key === "paper") rect(g, s.at.x + 35, s.at.y, 10, 4, cream);
      }
      if (reduced) wakes.length = 0;
      while (wakes.length && t - wakes[0].t > 1) wakes.shift();
      if (s.sailing && game.moving && !reduced) {
        // Remember the normal of each stretch of the wake. Turning the helm
        // must not turn foam that is already behind the boat.
        const prev = wakes.at(-1);
        const span = prev ? distance(prev, s.at) : 0;
        if (!prev || span >= 5) {
          const angle = prev && span < 36 ? Math.atan2(s.at.y - prev.y, s.at.x - prev.x) : s.heading;
          wakes.push({ ...s.at, t, nx: sin(angle), ny: -cos(angle) });
        }
      }
      for (const mark of wakes) {
        const f = t - mark.t;
        const spread = 6 + 15 * f;
        g.globalAlpha = 0.85 * (1 - f);
        for (const side of [-1, 1]) {
          const x = mark.x + mark.nx * spread * side;
          const y = mark.y + mark.ny * spread * side;
          rect(g, x, y, 5 - f * 3, 1, "#b4eff3");
          rect(g, x - mark.nx * side * 3, y - mark.ny * side * 3 + 1, 2, 1, "#79c6cf");
        }
      }
      g.globalAlpha = 1;
      if (inView(s.boat) && !reduced && (!s.sailing || !game.moving)) {
        const phase = (t * 0.62) % 1;
        g.globalAlpha = 0.48 * (1 - phase);
        ribbon(g, s.boat, 16 + phase * 13, t * 0.3, "#c5f6ff");
        g.globalAlpha = 1;
      }
      if (inView(s.boat))
        layer(s.boat.y, () =>
          grounded(g, s.boat.x, s.boat.y + sin(t * 2), () => {
            oval(g, 0, 1, 23, 4, "#080f2ca8");
            if (s.sailing) {
              if (cos(s.heading) < -0.08) g.scale(-1, 1);
              g.rotate(sin(s.heading) * 0.1 + sin(t * 2) * 0.015);
              if (s.mail.ride || atSea(s) || s.mail.shift || s.flags.weekend) g.drawImage(postal, -30, -34);
              else g.drawImage(skipper, -23, -27, 46, 32);
              if (s.flags.weekend || (s.mail.shift?.kind === "crew" && s.mail.shift.passed)) {
                walker(g, 15, -7, 0, 0, "#b28db9");
                if (s.flags.weekend) {
                  rect(g, 10, -24, 10, 3, cream);
                  rect(g, 9, -22, 12, 1, gold);
                  for (let i = 0; i < 14; i++) rect(g, 21 + i, -14 - i, 2, 1, gold);
                }
              }
              if (s.mail.pages.patch) {
                rect(g, -4, -24, 2, 14, ink);
                rect(g, -2, -24, 10, 6, peach);
                rect(g, -1, -23, 6, 2, gold);
              }
              if (s.bag.sail) rect(g, 8, -26, 10, 2, "#89eff9");
              ray(g, -15, -10, 18, "#ff9e39");
            } else {
              if (s.flags.weekend && s.port !== "haven") {
                walker(g, 7, -3, 0, 0, "#b28db9");
                rect(g, 2, -20, 10, 3, cream);
              }
              for (let i = 0; i < 7; i++)
                rect(g, -20 + i, -7 + i, 41 - 2 * i, 1, i === 0 ? gold : i < 4 ? "#984337" : ink);
              rect(g, -10, -12, 3, 7, ink);
              prop(g, "lamp", -9, -12, 0, 0);
            }
          }),
        );
    }
    if (!s.sailing)
      layer(s.at.y, () =>
        walker(
          g,
          s.at.x,
          s.at.y,
          s.heading,
          game.moving ? sin(game.steps * 0.33) : 0,
          peach,
          sin(s.heading) < -0.45,
        ),
      );
    const tale = focused(game);
    if (tale && !s.room) {
      const {pos, n} = waypoint(game,tale);
      if ((n === 1 || n === 2) && inView(pos)) layer(pos.y, () => {
        grounded(g,pos.x,pos.y,()=>{
          ray(g,0,-12,24,"#65dbfa","8a");
          rect(g,-9,-5,18,5,ink);
          if (n === 1) {
            rect(g,-9,-10,18,6,"#35659c");
            rect(g,-10,-12,20,4,"#70d8fc");
            rect(g,-5,-17,9,5,gold);
            rect(g,-4,-16,7,2,cream);
          } else {
            rect(g,-7,-21,14,17,"#40587c");
            rect(g,-6,-23,12,3,"#a1e4fc");
            rect(g,-2,-17,4,9,cream);
            rect(g,-4,-14,8,3,cream);
          }
          glint(g,0,-30,t);
        });
      });
    }
    layers.sort((a, d) => a.y - d.y).forEach((z) => z.draw());
    if (target && !game.line && (!s.sailing || ["beach", "drift", "trade", "shift"].includes(target.id))) {
      const a = target.pos;
      const beach = target.id === "beach";
      ribbon(g, a, beach ? 15 : 12, t * 0.5, beach ? "#adffda" : "#ffdc8f");
      const dy = a.y - (beach ? 18 : 35) + sin(t * 3) * 2;
      if (beach) ray(g, a.x, dy + 2, 12, "#93ffbd");
      for (let i = 0; i < 4; i++) rect(g, a.x - 4 + i, dy + i, 9 - i * 2, 1, gold);
    }
    if (game.line) {
      g.strokeStyle = cream;
      g.beginPath();
      g.moveTo(s.at.x, s.at.y - 16);
      g.quadraticCurveTo(s.at.x + 18, s.at.y - 20, s.at.x + 35, s.at.y + 25);
      g.stroke();
      rect(g, s.at.x + 33, s.at.y + 22, 5, 5, peach);
      ribbon(g, addPoint(s.at, 35, 26), 11, t, cream);
    }
    drawTrail(g, t, dt, w, h);
    g.restore();
    if (!s.room) {
      focus = lerp(focus, c.sky === "fog" ? 1 : 0, 1 - Math.exp(-dt * 0.9));
      const night = 1 - c.light;
      g.globalAlpha = night * 0.35;
      rect(g, 0, 0, w, h, "#15164e");
      g.globalAlpha = 1;
      if (c.hour > 16 && c.hour < 20) {
        const pink = Math.sin(((c.hour - 16) * PI) / 4);
        g.globalAlpha = pink * 0.18;
        rect(g, 0, 0, w, h, "#ed6757");
        g.globalAlpha = 1;
      }
      if (!reduced && (c.sky === "rain" || c.sky === "snow")) {
        const rain = c.sky === "rain";
        for (let j = 0; j < 160; j++) {
          const a = (j * 53 + cos(t + j) * 4 + w) % w,
            d = (j * 337 + t * (rain ? 187 : 25)) % h;
          rect(g, a, d, rain ? 1 : 2, rain ? 5 : 2, rain ? "#a4d8ff75" : "#fff6f7d9");
        }
      }
      const lit = s.bag.lamp || s.flags["gift.lantern"];
      if (focus > 0.015) fog(g, w, h, "#c2bfd7", focus * (lit ? 0.5 : 0.85));
      if (night > 0 || lit)
        ray(g, s.at.x - x, s.at.y - y - 10, lit ? 88 : 46, "#ffc05f", lit ? "54" : "38");
    }
    fog(g, w, h, "#070b26", s.room ? 0.88 : 0.55);
    if (game.flash && !reduced) {
      // Fade through the doorway on the same lens. Never change the time scale.
      if (previous && game.flash > 0.5) g.drawImage(previous, 0, 0, w, h);
      g.globalAlpha = Math.sin(PI * game.flash);
      rect(g, 0, 0, w, h, ink);
      g.globalAlpha = 1;
    } else previous = undefined;
    g.restore();
  }
  resize();
  return { draw, resize };
}
function addPoint(p: Point, x: number, y: number) {
  return point(p.x + x, p.y + y);
}
