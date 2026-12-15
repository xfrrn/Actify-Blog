import { rng } from "@/lib/world/engine";
import { outline, type Land } from "@/lib/world/open/geography";
import { lakeProp } from "../../../world-lab/art.mjs";

export type G = CanvasRenderingContext2D;
const { round: R, floor: F, cos, sin, PI } = Math;
export const ink = "#141631",
  gold = "#ffcb77",
  cream = "#fff1bd",
  peach = "#ff7150";
export function sheet(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  return g;
}
export function rect(g: G, x: number, y: number, w: number, h: number, c: string | CanvasGradient) {
  g.fillStyle = c;
  g.fillRect(R(x), R(y), R(w), R(h));
}
export function oval(g: G, x: number, y: number, w: number, h: number, c: string) {
  g.fillStyle = c;
  for (let j = -h; j <= h; j++) {
    const n = R(w * Math.sqrt(1 - (j * j) / h / h));
    g.fillRect(R(x) - n, R(y) + j, 2 * n + 1, 1);
  }
}
export function ray(g: G, x: number, y: number, r: number, c: string, a = "80") {
  const gradient = g.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, c + a);
  gradient.addColorStop(1, c + "00");
  rect(g, x - r, y - r, r * 2, r * 2, gradient);
}
export function twinkle(g: G, x: number, y: number, c: string, r = 2) {
  rect(g, x - r, y, 2 * r + 1, 1, c);
  rect(g, x, y - r, 1, 2 * r + 1, c);
  rect(g, x, y, 1, 1, "#fff");
}
export function shoreArt(l: Land, season: number) {
  const g = sheet(552, 478),
    rand = rng(l.style);
  g.translate(276, 229);
  const winter = season === 3;
  const [turf, dark, lit] = winter
    ? ["#aba9d1", "#818cb2", "#f3e2ee"]
    : season === 2
      ? ["#99624b", "#77504a", "#e7a35b"]
      : l.wild === "ruin" || l.zone === "ai"
        ? ["#52668c", "#344d6c", "#8c9bcc"]
        : l.zone === "life"
          ? ["#826184", "#644d71", "#c59396"]
          : l.zone === "indie"
            ? ["#65629a", "#51487f", "#9b8cc9"]
            : ["#39706a", "#2d585b", "#6ea773"];
  function coast(k: number, dy: number, color: string) {
    g.beginPath();
    for (let i = 0; i < 370; i++) {
      const p = outline(l, (i * PI) / 184, k);
      g.lineTo(R(p.x), R(p.y) + dy);
    }
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }
  coast(1.13, 8, "#31959630");
  coast(1.085, 9, "#64dabd40");
  coast(1.035, 11, "#83cfc095");
  coast(1.018, 9, ink);
  coast(1, 9, "#39263f");
  coast(1, 6, "#94504b");
  coast(1, 3, "#c5835c");
  for (let i = 0; i < 430; i++) {
    const p = outline(l, rand() * 2 * PI);
    rect(g, p.x, p.y + 3, 2 + rand() * 4, rand() * 5 + 1, rand() < 0.5 ? "#5c394a" : "#8b5751");
    const a = outline(l, rand() * 2 * PI, 1.04 + rand() * 0.08);
    rect(g, a.x, a.y + 9, rand() * 8 + 1, 1, "#a3f8d881");
  }
  coast(1, 1, lit);
  coast(0.985, 0, dark);
  coast(0.957, 0, turf);
  for (let i = 0; i < 460; i++) {
    const a = outline(l, rand() * PI * 2, Math.sqrt(rand()) * 0.87);
    oval(g, a.x, a.y, F(5 + rand() * 15), F(1 + rand() * 5), rand() < 0.5 ? dark + "46" : lit + "2c");
  }
  for (let i = 0; i < 1350; i++) {
    const p = outline(l, rand() * PI * 2, Math.sqrt(rand()) * 0.974),
      a = rand();
    rect(g, p.x, p.y, 2 + rand() * 4, 1, a < 0.5 ? dark : lit + "86");
    if (i % 5 === 0) {
      rect(g, p.x, p.y - 2, 1, 2, lit);
      rect(g, p.x + 2, p.y - 3, 1, 2, lit);
      if (i % 20 === 0) rect(g, p.x, p.y - 3, 2, 2, i % 40 === 0 ? gold : "#ffb5b0");
    }
  }
  // Broken stone path to the jetty. The bands line up with the collision surface.
  for (let i = 0; i < l.pierY - 37; i += 3) {
    const x = l.doorX * Math.max(0, 1 - i / 59) + sin(i / 18) * 2;
    rect(g, x - 13 - rand() * 3, i - 6, 28 + rand() * 4, 3, winter ? "#9891a2" : "#9e7055");
    for (let j = 0; j < 4; j++) {
      rect(
        g,
        x - 14 + j * 7 + rand() * 2,
        i - 6,
        5 + rand() * 3,
        1 + rand() * 2,
        rand() < 0.4 ? "#f1b27683" : "#4d334a68",
      );
    }
  }
  const start = l.pierY - 69;
  rect(g, -14, start, 29, 73, ink);
  for (let j = 0; j <= 66; j += 5) {
    rect(g, -13, start + j, 27, 4, rand() > 0.45 ? "#99504a" : "#a55a44");
    rect(g, -13, start + j, 27, 1, "#e89458");
    rect(g, rand() * 14 - 8, start + j + 2, 8, 1, "#642f3c");
    for (const side of [-1, 1]) rect(g, side * 11, start + j + 2, 1, 1, ink);
  }
  for (let j = 7; j < 75; j += 20)
    for (const x of [-14, 14]) {
      rect(g, x - 2, start + j - 5, 5, 10, ink);
      rect(g, x - 1, start + j - 4, 2, 7, "#844543");
      rect(g, x - 2, start + j - 5, 5, 2, "#ed9864");
    }
  return g.canvas;
}
export function roomArt(l: Land) {
  const g = sheet(282, 206),
    rnd = rng(l.style);
  g.translate(141, 118);
  rect(g, -124, -102, 248, 181, "#0d1121");
  rect(g, -120, -98, 240, 169, "#4f293b");
  for (let j = -94; j < -45; j += 6) {
    rect(g, -115, j, 230, 5, "#713747");
    rect(g, -115, j, 230, 1, "#965148");
  }
  for (let j = -48; j <= 68; j += 6) {
    rect(g, -113, j, 226, 5, j % 12 ? "#854548" : "#935040");
    for (let k = -107; k < 110; k += 20) rect(g, k, j + 2, rnd() * 16 + 2, 1, "#6729427e");
  }
  rect(g, -118, -56, 236, 7, "#261526");
  // Each house has a local trade, a hanging sign and its own weave.
  const trim = {
    home: "#bb5253",
    life: "#d4848e",
    startup: "#d38545",
    indie: "#765aa1",
    study: "#478777",
    seo: "#487a9d",
    ai: "#5862a1",
  }[l.zone];
  for (const x of [-46, 46]) {
    rect(g, x - 6, -94, 13, 27, ink);
    rect(g, x - 5, -94, 11, 24, trim);
    rect(g, x - 8, -95, 17, 2, gold);
    rect(g, x - 5, -74, 11, 1, gold);
    twinkle(g, x, -84, cream, 3);
  }
  for (const x of [-113, -32, 32, 113]) {
    rect(g, x - 3, -98, 6, 49, ink);
    rect(g, x - 1, -98, 3, 47, "#98533b");
  }
  rect(g, -44, -27, 88, 60, ink);
  rect(g, -43, -26, 86, 58, "#aa4744");
  rect(g, -39, -23, 78, 52, "#f0a35c");
  rect(g, -38, -22, 76, 50, trim);
  for (let i = -34; i <= 34; i += 8) for (let j = -18; j <= 26; j += 8) rect(g, i, j, 2, 2, "#b8545c");
  for (let i = 0; i < 16; i++) rect(g, -16 + i, 3 - Math.min(i, 15 - i), 32 - i * 2, 1, "#db8760");
  for (let j = 0; j < 9; j++) {
    const w = j < 5 ? j : 8 - j;
    rect(g, -w * 2, j - 1, 1 + 4 * w, 1, gold);
  }
  rect(g, -21, -93, 42, 36, ink);
  rect(g, -19, -91, 38, 32, "#4d709b");
  for (let i = 0; i < 35; i++) rect(g, -17 + rnd() * 33, -87 + rnd() * 23, 2, 1, "#e3fbff");
  oval(g, -9, -83, 5, 5, cream);
  rect(g, -1, -92, 3, 35, "#512443");
  rect(g, -20, -77, 40, 3, "#512443");
  rect(g, -95, -87, 45, 52, ink);
  for (let j = -84; j <= -43; j += 11) {
    for (let i = -93; i <= -57; i += 4)
      rect(g, i, j + rnd() * 2, 3, 8, ["#ad5154", gold, "#749e8b", "#918ac0"][F(rnd() * 4)]);
    rect(g, -95, j + 9, 45, 2, "#96533f");
  }
  rect(g, 51, -53, 42, 17, ink);
  rect(g, 49, -55, 46, 9, "#cc8450");
  rect(g, 59, -64, 8, 12, "#95859e");
  rect(g, 71, -57, 15, 3, cream);
  rect(g, -100, -6, 38, 30, ink);
  rect(g, -98, -4, 34, 23, cream);
  rect(g, -89, -4, 25, 23, "#b3444e");
  rect(g, -89, -4, 3, 23, "#ff994d");
  rect(g, 61, -13, 29, 35, ink);
  rect(g, 63, -11, 25, 30, "#744152");
  rect(g, 67, 0, 17, 18, "#35193d");
  for (let i = -12; i < 14; i += 5) rect(g, i, 58, 4, 15, "#d68657");
  for (const x of [-54, 54]) {
    rect(g, x - 3, 40, 7, 9, "#482335");
    rect(g, x - 5, 39, 11, 3, "#cc7254");
    for (let j = 0; j < 3; j++) {
      rect(g, x - 4 + j * 4, 30 + j, 1, 9, "#549477");
      oval(g, x - 4 + j * 4, 30 + j, 3, 2, j % 2 ? gold : "#85b46d");
    }
  }
  if (l.zone === "ai") {
    for (let i = 0; i < 16; i++) twinkle(g, 60 + rnd() * 42, -91 + rnd() * 23, cream, 1);
  } else if (l.zone === "indie") {
    tokenAtBench("ore");
  } else if (l.zone === "seo") {
    tokenAtBench("shell");
  } else if (l.zone === "life") {
    tokenAtBench("bloom");
  } else if (l.zone === "startup") {
    tokenAtBench("wood");
  } else if (l.zone === "study") {
    tokenAtBench("post");
  }
  function tokenAtBench(type: string) {
    g.save();
    g.translate(82, -52);
    token(g, type, 1, 0);
    g.restore();
  }
  return g.canvas;
}
const player = [
  "     kkkkk     ",
  "   kkrrrrrkk   ",
  "  krraaaaarrk  ",
  "  krrrrrrrrrk  ",
  " krrraaaaaaark ",
  " kkkkkkkkkkkkk ",
  "  kbbssssssbk  ",
  "  kbskssssk sk ",
  "  kbsssssssssk ",
  "  kbsppssppsk  ",
  "   kkssssskk   ",
  "  krrrrrrrrrk  ",
  "  kaaaaaarrak  ",
  "  kkbbbbbbkk   ",
  " kkbchccchbkk  ",
  " ksbchccchbsk  ",
  " ksskchhhckssk ",
  "  kkkccccckkk  ",
  "    kkkkkkk    ",
];
export function walker(
  g: G,
  x: number,
  y: number,
  angle: number,
  wave: number,
  color = peach,
  back = false,
) {
  oval(g, x, y, 10, 3, "#14162d7e");
  g.save();
  g.translate(R(x), R(y) - 4);
  g.scale(Math.cos(angle) < -0.35 ? -1 : 1, 1);
  const stride = R(wave * 2);
  for (const i of [-1, 1]) {
    rect(g, i * 3 - 2, 0, 5, 5 - i * stride, ink);
    rect(g, i * 3 - 1, 1, 3, 2 - i * stride, "#5d3340");
  }
  const palette: Record<string, string> = {
    k: ink,
    r: color,
    a: gold,
    b: "#572d40",
    s: back ? "#6f3f43" : "#ffd691",
    p: back ? "#6f3f43" : "#fb9064",
    c: "#376390",
    h: "#7ab5cb",
  };
  const bob = R(Math.abs(wave) * 1.5);
  player.forEach((row, j) => {
    for (let i = 0; i < row.length; i++)
      if (row[i] !== " ") {
        const c = back && j === 7 && i > 3 && i < 12 ? "b" : row[i];
        rect(g, i - 7, j - 18 - bob, 1, 1, palette[c]);
      }
  });
  if (back) {
    rect(g, -5, -6 - bob, 11, 7, ink);
    rect(g, -4, -5 - bob, 9, 5, "#955034");
    rect(g, -3, -4 - bob, 7, 1, gold);
  }
  g.restore();
}
export function critter(g: G, x: number, y: number, type: string, step: number) {
  const duck = type === "marsh",
    deer = type === "snow";
  const coat = duck ? "#ffda76" : deer ? "#f6e8ed" : "#ed905a";
  oval(g, x, y, 9, 2, "#1b233765");
  oval(g, x, y - 4, 7, 4, ink);
  oval(g, x, y - 4, 6, 3, coat);
  rect(g, x + 2, y - 11, 9, 9, ink);
  rect(g, x + 3, y - 10, 7, 7, coat);
  rect(g, x + 7, y - 8, 2, 2, ink);
  rect(g, x + 9, y - 6, duck ? 4 : 2, 2, duck ? peach : cream);
  if (!duck) {
    for (const a of [3, 8]) {
      rect(g, x + a, y - 13, 3, 4, coat);
      if (deer) {
        rect(g, x + a, y - 19, 1, 7, gold);
        rect(g, x + a - 2, y - 17, 3, 1, gold);
      }
    }
    rect(g, x - 10, y - 9 + step, 4, 7 - step, coat);
    rect(g, x - 10, y - 10 + step, 4, 2, cream);
  }
  rect(g, x - 2, y - 4, 4, 2, cream);
}
export function token(g: G, type: string, v: number, time: number) {
  const bob = R(sin(time * 3 + v));
  oval(g, 0, 0, 6, 2, "#14162e65");
  if (type === "board") {
    rect(g, -2, -24, 5, 26, ink);
    rect(g, -12, -23, 25, 16, ink);
    rect(g, -11, -22, 23, 14, "#8e4840");
    rect(g, -9, -20, 11, 9, cream);
    rect(g, 4, -17, 6, 6, gold);
    rect(g, -7, -18, 7, 1, "#a05c47");
    rect(g, -7, -16, 4, 1, "#a05c47");
    rect(g, -14, -25, 29, 3, ink);
    rect(g, -12, -26, 25, 2, peach);
  } else if (type === "stone" || type === "ore" || type === "relic" || type === "star") {
    const h = type === "relic" || type === "star" ? 21 : 7;
    oval(g, 0, -3, 8, 4, ink);
    rect(g, -6, -h, 13, h, ink);
    rect(g, -5, -h + 1, 11, h - 2, "#566391");
    rect(g, -5, -h + 1, 10, 2, "#b3b6db");
    rect(g, -4, -h + 2, 3, h - 3, "#7482ae");
    if (type === "ore") {
      rect(g, -5, -5, 4, 3, peach);
      rect(g, 1, -4, 4, 2, gold);
    }
    if (h > 10) {
      twinkle(g, 0, -h + 8, type === "star" ? cream : "#9ceffe", 3);
      ray(g, 0, -h + 8, 14, "#8effff");
    }
  } else if (type === "wood") {
    for (let j = 0; j < 3; j++) {
      rect(g, -7 + j, -j * 3 - 3, 13, 4, ink);
      rect(g, -6 + j, -j * 3 - 2, 11, 2, "#bb643d");
      rect(g, 4 + j, -j * 3 - 3, 2, 3, cream);
    }
  } else if (type === "post" || type === "project" || type === "archived" || type === "building") {
    rect(g, -8, -10, 17, 10, ink);
    rect(g, -7, -9, 15, 6, "#a35b48");
    rect(g, -8, -10, 17, 2, gold);
    if (type === "post") {
      rect(g, -6, -16 + bob, 13, 8, ink);
      rect(g, -5, -15 + bob, 5, 6, cream);
      rect(g, 1, -15 + bob, 5, 6, gold);
      rect(g, -4, -13 + bob, 3, 1, "#b5736c");
    } else if (type === "project") {
      twinkle(g, 0, -16 + bob, "#b3fbff", 5);
      ray(g, 0, -14, 19, "#67f9e5");
    } else {
      rect(g, -5, -15, 11, 6, type === "archived" ? "#aca9b6" : "#e27a35");
      rect(g, -4, -13, 8, 1, ink);
    }
  } else if (type === "pot" || type === "nest" || type === "well") {
    oval(g, 0, -3, 10, 5, ink);
    oval(g, 0, -5, 9, 4, type === "well" ? "#9991b0" : "#d9814a");
    oval(g, 0, -5, 7, 2, type === "well" ? "#5cc9ea" : "#4a334a");
    if (type === "nest") {
      rect(g, 0, -10, 5, 6, cream);
      rect(g, -9, -10, 16, 1, "#c5e7ef");
    }
  } else if (type === "mushroom") {
    rect(g, -2, -6, 4, 6, cream);
    oval(g, 0, -7, 6, 3, peach);
    rect(g, -2, -8, 2, 2, cream);
  } else if (type === "shell") {
    for (let i = -4; i < 5; i++)
      rect(g, i, -6 + Math.abs(i), 1, 6 - Math.abs(i), i % 2 ? "#ff9984" : cream);
  } else {
    const c =
      type === "berry"
        ? "#fa5b6c"
        : type === "herb"
          ? "#90ec9d"
          : type === "frost"
            ? "#9decff"
            : type === "glow"
              ? cream
              : "#ffa4c3";
    for (const d of [-4, 0, 4]) {
      const h = d === 0 ? 11 : 7;
      rect(g, d, -h, 2, h, "#214734");
      rect(g, d - 2, -4, 3, 2, "#81c76d");
      oval(g, d, -h, 3, 2, c);
      rect(g, d - 1, -h - 1, 2, 1, cream);
    }
    if (type === "note") {
      rect(g, -2, -17 + bob, 9, 6, cream);
      rect(g, 1, -15 + bob, 3, 2, peach);
    }
    if (type === "glow") ray(g, 0, -9, 17, "#ffdd72");
  }
}
export function props() {
  const cache = new Map<string, HTMLCanvasElement>();
  return (g: G, key: string, x: number, y: number, v: number, season: number, lit = false) => {
    const id = [key, v % 24, season, lit].join("/");
    if (!cache.has(id)) {
      if (cache.size >= 96) cache.delete(cache.keys().next().value!);
      cache.set(id, lakeProp(key, (v % 24) + 23498, season, lit));
    }
    g.drawImage(cache.get(id)!, R(x) - 84, R(y) - 132);
  };
}
