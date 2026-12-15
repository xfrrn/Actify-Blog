import type { Lake } from "@/lib/world/open/simulation";
import { deal, eventPoint } from "@/lib/world/open/director";
import { houseLevel, tables } from "@/lib/world/open/house";
import { today, fairPoint, ticket } from "@/lib/world/open/calendar";
import type { Land } from "@/lib/world/open/geography";
import { cream, ink, gold, rect, oval, ray, peach, twinkle, token, critter, type G } from "./sprites";
const { cos, sin } = Math;
function envelope(g: G, x: number, y: number) {
  rect(g, x - 8, y - 9, 17, 11, ink);
  rect(g, x - 7, y - 8, 15, 9, cream);
  for (let i = 0; i < 5; i++)
    for (const sign of [-1, 1]) rect(g, x + sign * i * 1.5, y - 4 - i, 2, 1, "#c07953");
  rect(g, x - 1, y - 5, 4, 4, "#ba4941");
}
function display(g: G, id: number, t: number) {
  switch (id) {
    case 1:
      rect(g, -5, -9, 11, 9, "#74bece");
      token(g, "bloom", 8, t);
      break;
    case 2:
      for (let j = 0; j < 6; j++) rect(g, -11 + j, -6 + j, 22 - j * 2, 2, j ? "#b25c49" : cream);
      rect(g, 0, -18, 1, 14, ink);
      rect(g, 1, -17, 7, 6, peach);
      break;
    case 3:
      rect(g, -4, -15, 9, 16, cream);
      rect(g, -4, -9, 9, 3, peach);
      rect(g, -5, -19, 11, 5, ink);
      rect(g, -2, -18, 4, 3, gold);
      ray(g, 0, -15, 18, "#ffab55");
      break;
    case 4:
      for (let i = 0; i < 3; i++) {
        rect(g, -9, -5 * i - 3, 19, 5, [peach, gold, "#7ac7b2"][i]);
        rect(g, -9, -5 * i - 2, 17, 2, cream);
      }
      break;
    case 5:
    case 9:
      oval(g, 0, -8, 10, 9, ink);
      oval(g, 0, -8, 9, 8, "#719bc5");
      oval(g, sin(t) * 4, -7, 3, 2, id === 9 ? cream : peach);
      twinkle(g, 3, -12, cream);
      break;
    case 6:
      oval(g, -1, -6, 10, 6, "#86d2da");
      rect(g, -7, -7, 2, 2, ink);
      oval(g, 8, -11, 4, 2, "#86d2da");
      twinkle(g, -5, -12, cream);
      break;
    case 7:
      critter(g, 0, 0, "marsh", 0);
      break;
    case 8:
      token(g, "glow", 5, t);
      ray(g, 0, -10, 18, "#befb7f");
      break;
    case 10:
      oval(g, 0, -3, 7, 3, gold);
      rect(g, -3, -11, 7, 8, "#b45b39");
      oval(g, 0, -12, 5, 3, peach);
      break;
    case 11:
      oval(g, 0, -8, 9, 9, gold);
      oval(g, 0, -8, 7, 7, ink);
      rect(g, 0, -13, 1, 6, cream);
      rect(g, 0, -8, 4, 1, cream);
      break;
    case 12:
      envelope(g, 0, 0);
      break;
  }
}
export function parlour(g: G, game: Lake, t: number) {
  const { s, c } = game;
  // The view through the window matches the lake's season and hour.
  rect(g, -19, -91, 38, 32, c.night ? "#313869" : c.hour > 16 ? "#df8572" : "#6eb7c5");
  oval(g, -11, -82, 5, 5, cream);
  rect(g, -19, -69, 38, 10, "#42698a");
  for (let i = 0; i < 17; i++) rect(g, -17 + ((i * 13) % 30), -68 + (i % 8), 2 + sin(t + i), 1, "#9accd8");
  for (const d of [-1, 1])
    for (let i = 1; i <= 12; i++)
      rect(g, 14 * d - i * 0.42, -81 + i, i * 0.85, 2, c.winter ? "#d2dde4" : "#25354c");
  if (s.mail.pages.moored) {
    rect(g, 5, -78, 3, 9, cream);
    rect(g, 4, -79, 5, 3, gold);
    ray(g, 7, -77, 8, "#ffc568");
  }
  rect(g, -1, -92, 3, 35, "#512443");
  rect(g, -20, -77, 40, 3, "#512443");
  if (game.land.key !== "home") return;
  const level = houseLevel(s);
  for (const side of [-1, 1]) {
    rect(g, side * 111 - 2, -51, 4, 116, "#65313d");
    for (let i = 0; i < 13; i++) rect(g, side * 107 - 1, -44 + i * 8, 2, 2, "#b56654");
  }
  rect(g, -21, -54, 43, 17, ink);
  rect(g, -20, -53, 41, 10, "#cc7953");
  rect(g, -20, -42, 41, 4, "#742f38");
  for (let j = -16; j <= 16; j += 4) rect(g, j, -52, 2, 1, gold);
  envelope(g, 0, -46);
  ray(g, -14, -54, 18, "#ffbb56");
  rect(g, -15, -59, 3, 10, cream);
  oval(g, -14, -60 + sin(t * 5), 1, 2, gold);
  if (s.mail.pages.return && !s.mail.pages.home) twinkle(g, 2, -65, cream, 4);
  if (!s.mail.pages.will) {
    const knock = t % 5;
    for (let i = 0; i < 3; i++) {
      const age = knock - i * 0.32;
      if (age >= 0 && age < 0.65) {
        g.globalAlpha = 1 - age / 0.65;
        rect(g, -14 - age * 18, 64 + age * 12, 28 + age * 36, 2, gold);
        g.globalAlpha = 1;
      }
    }
  }
  for (let i = 0; i < level * 2 && i < 4; i++) {
    const p = tables[i];
    g.save();
    g.translate(p.x, p.y);
    rect(g, -14, -7, 28, 11, ink);
    rect(g, -13, -6, 26, 6, "#b96149");
    rect(g, -13, -6, 26, 1, "#e6945e");
    g.translate(0, -7);
    display(g, s.mail.furnishings[i], t);
    g.restore();
  }
  if (level >= 2) {
    for (let i = 0; i < 23; i++) {
      const x = -108 + i * 10,
        y = -93 + sin(i * 1.5) * 3;
      rect(g, x, y, 2, 2, i % 2 ? gold : cream);
      ray(g, x, y, 8, i % 2 ? "#ffb357" : "#7afafc");
    }
  }
  if (level === 3) {
    for (let i = 0; i < 4; i++) envelope(g, 83 + i * 2, -73 - i * 3);
  }
}
export function festivities(g: G, game: Lake, l: Land, t: number) {
  const { s, c } = game;
  if (l.key === "home") {
    const level = houseLevel(s);
    if (level) {
      rect(g, l.x + 29, l.y - 13, 16, 3, "#af6746");
      rect(g, l.x + 35, l.y - 19, 3, 8, peach);
      if (level >= 2) {
        ray(g, l.x + 53, l.y + 69, 36, "#ffac53");
        rect(g, l.x + 51, l.y + 67, 4, 5, gold);
      }
      if (level === 3) envelope(g, l.x + 38, l.y - 25);
    }
  }
  if (s.mail.night !== null) return;
  if (deal(s, c, l.key)) {
    const a = eventPoint(l);
    oval(g, a.x, a.y, 9, 3, "#0f172c63");
    rect(g, a.x - 7, a.y - 11, 15, 12, ink);
    rect(g, a.x - 6, a.y - 10, 13, 10, "#548cc9");
    rect(g, a.x - 4, a.y - 12, 9, 7, cream);
    rect(g, a.x - 6, a.y - 7, 13, 3, "#294e9e");
    twinkle(g, a.x, a.y - 20 + sin(t) * 2, "#9ee8ff", 3);
  }
  const f = today(c).find((it) => it.key === l.key);
  if (!f) return;
  const { x, y } = fairPoint(l);
  for (const i of [-1, 1]) {
    rect(g, x + 17 * i - 1, y - 30, 3, 32, ink);
    rect(g, x + 17 * i, y - 29, 1, 30, "#d49462");
  }
  for (let i = -3; i <= 3; i++) {
    const yy = y - 26 - i * i * 0.35;
    for (let j = 0; j < 5; j++) rect(g, x + 5 * i - 2 + j / 2, yy + j, 5 - j, 1, i % 2 ? f.colour : cream);
    if (c.night) ray(g, x + i * 5, yy, 10, f.colour);
  }
  if (!ticket(s, f, c)) twinkle(g, x, y - 15 + sin(t), cream, 3);
  else
    for (let i = 0; i < 22; i++)
      rect(g, x - 20 + cos(i + t) * 8 + i * 2, y - ((i * 35 + t * 14) % 51), 2, 2, f.colour);
}
