import type { Lake } from "@/lib/world/open/simulation";
import { leg } from "@/lib/world/open/bearing";
import { guide } from "@/lib/world/open/legends";
import { directions } from "@/lib/world/open/neighbors";
import {
  add,
  point,
  afloat,
  distance,
  lerp,
  type Point,
  type Land,
} from "@/lib/world/open/geography";
import { tracked, breadcrumb, available, location } from "@/lib/world/open/campaign";
import { atSea, course, passengerBoat, servicesFor } from "@/lib/world/open/shipping";
import { deliveryGuide, current } from "@/lib/world/open/postoffice";
import { shiftPoint } from "@/lib/world/open/pilot";
import { visitor } from "@/lib/world/open/friends";
import { hash } from "@/lib/world/engine";
import {
  type G,
  cream,
  peach,
  ink,
  gold,
  walker,
  critter,
  rect,
  ray,
  oval,
  twinkle,
  token,
} from "./sprites";
const { cos, sin, round: R } = Math;
type Layer = (depth: number, draw: () => void) => void;
const colours = ["#d86451", "#7daae3", "#5bbcaf", "#de8d64", "#b295ed"];
export function postbox(g: G, x: number, y: number, t: number, on = false) {
  oval(g, x, y, 10, 3, "#12193762");
  rect(g, x - 3, y - 13, 6, 14, ink);
  rect(g, x - 2, y - 13, 3, 13, "#9b5651");
  rect(g, x - 8, y - 26, 16, 18, ink);
  rect(g, x - 5, y - 28, 10, 3, ink);
  rect(g, x - 7, y - 25, 14, 15, "#ae4541");
  rect(g, x - 5, y - 27, 10, 4, peach);
  rect(g, x - 7, y - 24, 14, 2, "#ff9755");
  rect(g, x - 5, y - 22, 10, 4, ink);
  rect(g, x - 4, y - 16, 8, 4, cream);
  rect(g, x - 2, y - 15, 4, 1, "#ac5141");
  if (on) {
    rect(g, x - 4, y - 23, 8, 4, cream);
    lamp(g, x, y - 32, t);
  }
}
function lamp(g: G, x: number, y: number, t: number, tint = "#ffb950") {
  ray(g, x, y, 17 + cos(t) * 2, tint, "9c");
  rect(g, x - 3, y - 3, 7, 6, ink);
  rect(g, x - 2, y - 3, 5, 5, tint);
  rect(g, x - 1, y - 2, 3, 3, cream);
  rect(g, x - 2, y + 3, 5, 1, peach);
}
export function trail(game: Lake) {
  let prev = "",
    path: Point[] = [],
    cool = 0,
    planned = 0;
  let aim: Point | undefined;
  return (g: G, t: number, dt: number, w: number, h: number) => {
    const { s, b } = game;
    if (
      game.line ||
      s.mail.ride ||
      (game.scene.startsWith("call.") && game.cinematic > 2.8 && !game.moving)
    )
      return;
    const id = [
      s.mail.track,
      s.mail.shift?.route,
      s.mail.shift?.passed,
      s.mail.packet?.ref,
      s.mail.packet?.packed,
      s.mail.packet?.guide,
      s.mail.quiet,
      s.port,
      s.sailing,
      s.goal,
      s.mail.errand,
      s.mail.find,
      s.room,
      s.mail.lights.length,
      game.scene,
      s.bag.wood,
    ].join("/");
    cool -= dt;
    if (id !== prev || cool <= 0) {
      const changed = prev !== id;
      cool = 0.24;
      prev = id;
      const q = tracked(game);
      const spot =
        shiftPoint(game)?.place ??
        deliveryGuide(game)?.pos ??
        guide(game) ??
        directions(game) ??
        (q && !s.mail.quiet && !s.goal ? breadcrumb(game, q).pos : undefined);
      const land = s.goal ? b.lookup.get(s.goal) : undefined;
      const bearing = !spot && land ? leg(game, land) : undefined;
      aim = spot || (bearing?.ready ? undefined : bearing?.pos);
      if (changed || !aim) path = [];
      if (
        aim &&
        s.sailing &&
        afloat(b, aim, true) &&
        afloat(b, s.at, true) &&
        distance(s.at, aim) > 85 &&
        (changed || planned < s.mail.play)
      ) {
        path = course(b, s.at, aim).path.slice(1);
        planned = s.mail.play + 1.4;
      }
    }
    if (!aim || distance(s.at, aim) < 24) return;
    if (s.sailing) {
      while (path.length > 1 && distance(s.at, path[0]) < 38) path.shift();
      let a = s.at;
      let length = 0;
      for (const d of path) {
        const span = distance(a, d);
        for (let v = 30 + ((t * 17) % 34); v < span && v + length < Math.max(w, h) * 0.7; v += 34) {
          const x = lerp(a.x, d.x, v / span),
            y = lerp(a.y, d.y, v / span);
          if (atSea(s)) lamp(g, x, y + sin(t + v), t);
          else {
            ray(g, x, y, 7, "#ffc963");
            rect(g, x - 1, y - 1, 4, 2, gold);
          }
        }
        a = d;
        length += span;
        if (length > Math.max(w, h)) break;
      }
    }
    const d = s.sailing && path.length ? path[0] : aim;
    const dir = Math.atan2(d.y - s.at.y, d.x - s.at.x),
      r = Math.min(Math.min(w, h) * 0.235, distance(s.at, d) * 0.68);
    g.save();
    g.translate(R(s.at.x + cos(dir) * r), R(s.at.y + sin(dir) * r - 6));
    g.rotate(dir);
    ray(g, 0, 0, 14, "#ffc355", "b0");
    for (let i = 0; i < 8; i++) {
      rect(g, -i, -i, 2, 1 + i * 2, ink);
      if (i > 0 && i < 6) rect(g, -i, -i + 1, 2, 2 * i - 1, gold);
    }
    g.restore();
  };
}
export function castOnStage(g: G, game: Lake, t: number, layer: Layer) {
  const { s } = game,
    focus = tracked(game);
  const placed = new Set<string>();
  for (const q of available(s)) {
    const loc = location(game, q.where);
    if (
      loc.room !== s.room ||
      (s.room && s.port !== loc.key) ||
      (!s.room && distance(loc.pos, s.at) > 700) ||
      placed.has(q.where)
    )
      continue;
    placed.add(q.where);
    const { x, y } = loc.pos;
    const main = focus?.id === q.id && !s.mail.quiet && !s.mail.packet?.guide;
    if (loc.slot === "adrift" || loc.slot === "water") continue;
    layer(y + 1, () => {
      if (loc.slot === "field") {
        g.save();
        g.translate(x, y);
        token(g, "post", 1, t);
        g.restore();
      }
      if (loc.slot === "desk" && q.id !== "yu" && q.id !== "share" && q.who !== "notice")
        walker(g, x + 17, y - 7, Math.PI, 0, colours[hash(q.who) % 5]);
      if (main || q.ch < 7) {
        const y1 =
          y -
          (loc.slot === "desk" || loc.slot === "host" || loc.slot === "guest" ? 39 : 27) +
          sin(t * 2) * 2;
        ray(g, x, y1, 14, main ? "#ffb843" : "#65e1ce");
        twinkle(g, x, y1, main ? gold : "#8dd3de", main ? 5 : 3);
      }
    });
  }
}
export function streets(g: G, game: Lake, l: Land, t: number, layer: Layer) {
  const { s, c } = game,
    p = s.mail.pages;
  const { x, y, key: k } = l;
  const receiving = s.mail.packet?.packed && current(game)?.to === l;
  if (l.page) {
    if (p.office) layer(y + 18, () => postbox(g, x + 20, y + 18, t, receiving));
    return;
  }
  const guest = visitor(l, c, s);
  if (guest) {
    const a = guest.pos;
    layer(a.y, () => {
      walker(g, a.x, a.y, cos(t * 0.7), guest.moving ? sin(t * 8) : 0, colours[hash(guest.id) % 5]);
      if (["lin", "old", "reed"].includes(guest.id)) {
        rect(g, a.x - 6, a.y - 13, 2, 5, cream);
        rect(g, a.x + 5, a.y - 13, 2, 5, cream);
        rect(g, a.x + 9, a.y - 10, 2, 11, "#ab6645");
      }
    });
  }
  if (!l.wild || l.key === "haven") {
    const dx = l.wild ? -20 : 20;
    layer(y + 18, () => postbox(g, x + dx, y + 18, t, receiving || (k === "home" && !!p.dawn)));
  }
  if (k === "haven") {
    // Yu's new job is visible from the water before he says a word.
    for (const [left, top] of [
      [-61, 9],
      [10, 22],
    ]) {
      const a = x + left,
        d = y + top;
      layer(d, () => {
        oval(g, a + 14, d, 21, 5, ink);
        rect(g, a - 6, d - 3, 42, 5, "#854834");
        for (let i = 0; i < 3; i++) {
          const px = a + i * 14;
          rect(g, px, d - 21, 2, 20, "#b67b54");
          for (let j = 0; j < 4; j++) {
            const u = px + (j % 2 ? -3 : 3),
              v = d - 6 - j * 4 + sin(t * 1.6 + i) * 0.8;
            oval(g, u, v, 5, 3, "#31674c");
            rect(g, u - 2, v - 2, 4, 2, "#86b85c");
            if ((j + i) % 2 === 0) {
              oval(g, u, v + 2, 3, 3, "#a33732");
              rect(g, u - 2, v, 4, 4, j === 2 ? "#ff9562" : "#ed5544");
              rect(g, u - 1, v, 1, 1, cream);
            }
          }
        }
        rect(g, a - 7, d, 43, 2, "#d18952");
      });
    }
  }
  if (k === "home") {
    layer(y + 86, () => {
      for (const i of [-1, 1]) rect(g, x + 40 + i * 13, y + 76, 3, 11, ink);
      for (let j = 0; j < 3; j++) {
        rect(g, x + 21, y + 70 + j * 5, 39, 5, ink);
        rect(g, x + 22, y + 71 + j * 5, 37, 3, "#bf7045");
      }
      if (p.sunday && !s.flags.weekend) walker(g, x + 51, y + 85, Math.PI, 0, "#b28db9");
    });
    if (p["friend.seed.done"])
      layer(y + 51, () => {
        rect(g, x - 57, y + 25, 3, 27, "#9a503d");
        oval(g, x - 55, y + 21, 12, 9, "#69a457");
        rect(g, x - 58, y + 32, 7, 3, p["friend.seed.work"] === 1 ? peach : gold);
      });
  }
  const open =
    k === "study"
      ? p.open
      : k === "life"
        ? p.garden
        : k === "indie"
          ? p.works
          : k === "ai"
            ? p.winter
            : k === "marsh"
              ? p.fishery
              : k === "startup"
                ? p.coach
                : k === "seo"
                  ? p.moored
                  : k === "home"
                    ? p.office
                    : 0;
  if (!open) {
    if (k === "study" || k === "home")
      layer(y - 10, () => {
        for (let i = 0; i < 12; i++)
          rect(g, x + 14 + i * 2, y - 34 + i, 3, 4, i % 4 ? "#965b4a" : "#c08258");
      });
    return;
  }
  const theme = open === 2 ? "#86f7eb" : "#ffbf68";
  for (let j = 0; j < 7; j++) {
    const x1 = x - 67 + j * 21,
      y1 = y + 6 + sin((Math.PI * j) / 6) * 8;
    rect(g, x1, y1, 21, 1, "#502f4877");
    lamp(g, x1, y1 + 2, t + j, theme);
  }
  if (k === "study" || k === "life" || k === "marsh" || k === "startup") {
    layer(y + 47, () => {
      rect(g, x - 70, y + 39, 32, 10, ink);
      rect(g, x - 69, y + 39, 30, 7, "#c27752");
      for (let i = 0; i < 6; i++)
        rect(
          g,
          x - 69 + 5 * i,
          y + 30 + sin(i) * 2,
          4,
          11,
          k === "study" ? colours[i % 5] : i % 2 ? gold : peach,
        );
      if (k !== "study") {
        rect(g, x - 69, y + 17, 2, 23, ink);
        rect(g, x - 41, y + 17, 2, 23, ink);
        for (let j = 0; j < 7; j++) rect(g, x - 72 + j * 5, y + 14, 5, 8, j % 2 ? "#dda56a" : "#bc5054");
      }
    });
  }
  for (let j = 0; j < (k === "study" || k === "home" ? 3 : 2); j++) {
    const phase = t * 0.26 + j * 1.7,
      xx = x + (j % 2 ? -1 : 1) * (12 + cos(phase) * 13),
      yy = y + 67 + Math.abs(sin(phase)) * (l.pierY - 81);
    layer(yy, () => walker(g, xx, yy, phase, sin(phase * 30), colours[(j + 2) % 5]));
  }
}
export function channels(
  g: G,
  game: Lake,
  t: number,
  layer: Layer,
  visible: (p: Point, pad?: number) => boolean,
  ship: HTMLCanvasElement,
  whale: (g: G, t: number) => void,
) {
  const { s, b } = game,
    p = s.mail.pages;
  function mailBoat(pos: Point, back: boolean, flag: boolean) {
    if (!visible(pos)) return;
    // Leave room for the player's hull at the berth. Shift the raft away
    // along a fixed bearing, smoothly, even when the player stops on its pin.
    if (s.sailing && distance(pos, s.at) < 76) {
      if (!flag && atSea(s)) return;
      const d = distance(pos, s.at);
      if (flag) pos = add(pos, point(-0.78 * (76 - d), -0.48 * (76 - d)));
      else if (d < 45) return;
    }
    layer(pos.y, () => {
      g.save();
      g.translate(R(pos.x), R(pos.y + sin(t * 2)));
      if (back) g.scale(-1, 1);
      g.drawImage(ship, -30, -34);
      lamp(g, 14, -15, t);
      if (flag) {
        rect(g, -14, -44, 1, 20, "#d28e56");
        rect(g, -14, -44, 13, 7, cream);
        twinkle(g, -7, -54, gold, 4);
      }
      g.restore();
    });
  }
  const stop = shiftPoint(game);
  if (stop && visible(stop.place, 70)) {
    const { x, y } = stop.place;
    layer(y + 2, () => {
      const py = y + sin(t * 2) * 2;
      ray(g, x, py - 7, 24, "#ffbc5c");
      rect(g, x - 11, py - 3, 22, 5, ink);
      rect(g, x - 9, py - 3, 18, 3, peach);
      if (stop.w.kind === "crew" && !stop.end) walker(g, x, py - 4, 0, 0, "#70c9c2");
      else if (stop.w.kind === "bag" && !stop.end) {
        rect(g, x - 6, py - 12, 12, 9, ink);
        rect(g, x - 5, py - 11, 10, 7, cream);
        rect(g, x - 2, py - 9, 4, 3, "#d34b50");
      } else lamp(g, x, py - 9, t);
      twinkle(g, x, py - 32, gold, 4);
    });
  }
  if (p.beam && !p.moored) {
    const towing = p.rescue && s.sailing;
    const d = towing
      ? add(s.at, point(-cos(s.heading) * 58, -sin(s.heading) * 58))
      : location(game, "seo:adrift").pos;
    if (towing) {
      g.strokeStyle = "#dbb276";
      g.beginPath();
      g.moveTo(s.at.x, s.at.y);
      g.lineTo(d.x, d.y);
      g.stroke();
    }
    mailBoat(d, false, !towing);
  }
  for (const r of servicesFor(s, b)) {
    if (s.mail.ride?.route === r.id) continue;
    const u = passengerBoat(r, s);
    mailBoat(u, cos(u.heading) < 0, false);
  }
  if (!atSea(s)) return;
  const progress = s.mail.lights.length;
  if (s.sailing && s.flags.whale && progress >= 5) {
    const x = s.at.x + sin(s.heading) * 54,
      y = s.at.y - cos(s.heading) * 54;
    layer(y, () => {
      g.save();
      g.translate(R(x), R(y));
      if (cos(s.heading) > 0) g.scale(-1, 1);
      whale(g, t);
      g.restore();
    });
  }
  if (s.flags.duck && progress >= 2 && s.sailing)
    for (let i = 0; i < 3; i++) {
      const y = s.at.y + 24 + sin(i + t) * 4;
      layer(y, () => critter(g, s.at.x - 23 + i * 18, y, "marsh", 0));
    }
}
export function salute(g: G, game: Lake, l: Land, t: number, layer: Layer, ship: HTMLCanvasElement) {
  const { s } = game;
  if (!atSea(s)) return;
  const { key: k, x } = l,
    y = l.y + l.pierY;
  if (!["study", "indie", "seo", "marsh", "life", "home"].includes(k)) return;
  const p = s.mail.pages;
  const bright = s.mail.lights.includes(k);
  const amount =
    (k === "marsh" && !p.fishery) || (k === "indie" && !p.works) ? 4 : k === "life" && p.garden ? 52 : 30;
  const current = bright && game.scene === "call." + s.mail.lights.indexOf(k);
  const count = current
    ? 4 + Math.ceil((amount - 4) * Math.min(1, (6 - game.cinematic) / 2.1))
    : bright
      ? amount
      : 4;
  for (let j = 0; j < count; j++) {
    const f = (j * 31 + t * 6) % 131,
      dx = cos(j * 4.3) * (f + 19);
    const yy = y + 20 + (j % 5) * 8 + sin(j * 3 + t) * 5;
    if (k === "study") {
      rect(g, x + dx - 4, yy, 8, 1, cream);
      rect(g, x + dx - 3, yy + 1, 6, 2, gold);
      for (let i = 0; i < 5; i++) rect(g, x + dx, yy - 5 + i, i + 1, 1, cream);
      ray(g, x + dx, yy, 12, "#ffd56b");
    } else if (k === "life") {
      const a = x + dx + sin(t + j) * 14,
        z = yy - f;
      ray(g, a, z, 12, "#caea69");
      twinkle(g, a, z, cream, 2);
    } else if (k === "indie") lamp(g, x + cos(j) * 201, l.y + sin(j) * 127, t + j, "#86eeec");
    else lamp(g, x + dx, yy, t + j);
  }
  const n = k === "home" ? 9 : k === "study" ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const xx = x + (i % 2 ? -1 : 1) * (21 + (i % 5) * 17),
      yy = y - 69 - (i % 3) * 9;
    layer(yy, () => {
      walker(g, xx, yy, sin(i + t), sin(t * 5), colours[i % 5]);
      lamp(g, xx + 9, yy - 20 + sin(t * 3 + i) * 3, t);
    });
  }
  if ((k === "home" || (k === "marsh" && p.fishery)) && bright)
    for (const d of [-1, 1])
      layer(y + 18, () => {
        g.drawImage(ship, x + d * 149 - 30, y - 14 + R(sin(t)));
        lamp(g, x + d * 149, y - 12, t);
      });
  if (k === "seo") {
    g.save();
    g.translate(x, l.y - 103);
    g.rotate(1.57 + sin(t * 0.94) * 0.59);
    const beam = g.createLinearGradient(0, 0, 450, 0);
    beam.addColorStop(0, "#ffd6997a");
    beam.addColorStop(1, "#ffc98508");
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(495, -56);
    g.lineTo(495, 56);
    g.fill();
    g.restore();
  }
  if (k === "home" && p.return) {
    for (let i = 0; i < 76; i++)
      lamp(
        g,
        x + (i - 38) * 6 + sin(i + t) * 5,
        y + 53 + sin(i + t) * 7 + (i % 4) * 6,
        t + i,
        i % 4 === 1 ? "#86ecff" : "#ffb559",
      );
  }
}
