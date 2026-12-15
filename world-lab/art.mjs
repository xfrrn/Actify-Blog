// Native-resolution sprites. Pixel primitives and the cabin are adapted from
// src/components/lake/world.js. Static land is baked once per footprint.
import { rng } from "../src/lib/world/engine.ts";

const { floor: F, round: R, abs, sin, cos, sqrt, PI, max } = Math;
let g, rand;
function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  return c;
}
function box(x, y, a, b, c) {
  g.fillStyle = c;
  g.fillRect(R(x), R(y), R(a), R(b));
}
function dot(x, y, c, s = 1) {
  box(x, y, s, s, c);
}
function line(x, y, X, Y, c, s = 1) {
  let l = max(abs(X - x), abs(Y - y), 1);
  for (let i = 0; i <= l; i++) dot(x + ((X - x) * i) / l, y + ((Y - y) * i) / l, c, s);
}
function ball(x, y, r, c, ratio = 1) {
  for (let j = -F(r * ratio); j <= r * ratio; j++) {
    let u = R(sqrt(max(0, r * r - (j * j) / (ratio * ratio))));
    box(x - u, y + j, 2 * u + 1, 1, c);
  }
}
function glow(x, y, r, c, a = "ff") {
  let k = g.createRadialGradient(x, y, 0, x, y, r);
  k.addColorStop(0, c + a);
  k.addColorStop(1, c + "00");
  box(x - r, y - r, r * 2, r * 2, k);
}
function grad(y, H, cols) {
  let k = g.createLinearGradient(0, y, 0, y + H);
  cols.forEach((c, i) => k.addColorStop(i / (cols.length - 1), c));
  return k;
}
function star(x, y, c) {
  box(x - 2, y, 5, 1, c);
  box(x, y - 2, 1, 5, c);
  dot(x, y, "#fffff8");
}
const ink = "#100f23",
  wood = "#52273a",
  gold = "#ffb867",
  warm = "#ffe6a0";
function pine(x, y, H, base, lit, cap = false) {
  H = R(H);
  let half = H * 0.21;
  box(x - H * 0.018, y - H, H * 0.038 + 1, H, base);
  for (let j = 0; j < 8; j++) {
    let p = H * (0.026 + j * 0.097),
      l = R(half * (0.21 + 0.115 * j)),
      d = R(H * (0.145 + j * 0.017));
    for (let i = -l; i <= l; i++) {
      let a = abs(i / l),
        v = y - H + p + d * (a * 0.76 + rand() * 0.1),
        z = R(d * (0.69 - 0.55 * a) * (0.71 + rand() * 0.43));
      box(x + i, v, 1, z, base);
      if (lit && rand() > 0.21) box(x + i, v, 1, max(1, z * 0.24), cap ? "#c6bfdf" : lit);
    }
  }
}
function bush(x, y, r, season, near = false) {
  let palette = [
    ["#422445", "#9b4262", "#d76887", "#ffacaa"],
    ["#17203a", "#253458", "#395369", "#77967b"],
    ["#37203e", "#883948", "#cb5542", "#ff9761"],
    ["#252547", "#554778", "#a095be", "#ebe1ff"],
  ][season];
  for (let a = 0; a < r * 1.6; a++) {
    let i = (rand() * 2 - 1) * r,
      b = rand() * r * 0.74 * sqrt(1 - (i * i) / (r * r)),
      s = 2 + rand() * r * 0.29;
    ball(x + i, y - b, s, palette[0], 0.77);
    ball(x + i - 1, y - b - 1, s * 0.8, palette[near ? 0 : 1], 0.74);
    for (let k = 0; k < 6; k++)
      box(
        x + i + (rand() - 0.56) * s * 1.38,
        y - b - s * (0.2 + rand() * 0.55),
        1 + rand() * 2,
        1,
        palette[near ? 1 : rand() > 0.8 ? 3 : 2],
      );
  }
}
function lamp(x, y) {
  glow(x, y, 15, "#ff6c25", "80");
  box(x - 3, y - 5, 7, 11, ink);
  box(x - 2, y - 4, 5, 8, "#ff772a");
  box(x - 1, y - 3, 3, 6, warm);
  dot(x, y, "#fff");
  box(x - 4, y - 5, 9, 1, wood);
  glow(x, y, 7, "#ffb12b", "9f");
}
function windowPane(x, y, a, b) {
  box(x - 2, y - 2, a + 4, b + 4, "#30172d");
  box(x, y, a, b, grad(y, b, ["#ff8e41", "#fff59c", "#ff912d"]));
  for (let j = 0; j < b; j++) if (rand() < 0.25) box(x, y + j, rand() * a, 1, "#ffb32c");
  box(x + F(a / 2), y, 1, b, "#88382a");
  box(x, y + F(b * 0.53), a, 1, "#88382a");
  box(x - 3, y + b + 1, a + 6, 2, "#bd5c36");
  glow(x + a / 2, y + b * 0.6, b, "#ff7f18", "63");
}
function house(x, y, s, season) {
  g.save();
  g.translate(R(x), R(y));
  g.scale(s, s);
  let snow = season === 3;
  // side wall, striped weatherboards, gable
  box(-53, -40, 104, 44, "#21182c");
  for (let j = -39; j < 0; j += 4) {
    box(-51, j, 101, 3, j % 3 ? "#663041" : "#52263a");
    box(-51, j, 49, 3, "#874237");
    box(-51, j, 48, 1, "#a4553f");
  }
  for (let i = -49; i < 47; i += 22) box(i, -39, 3, 40, "#321a2e");
  for (let j = 0; j < 37; j++) {
    let v = F(j * 0.86);
    box(-26 - v, j - 75, v * 2 + 1, 1, j % 4 ? "#793339" : "#4a2235");
  }
  // masonry
  box(20, -85, 13, 32, ink);
  box(21, -84, 10, 31, "#793745");
  for (let j = 0; j < 7; j++) {
    box(21, -83 + j * 4, 10, 1, "#482039");
    box(21 + (j % 2) * 4, -82 + j * 4, 5, 2, "#a95948");
  }
  box(17, -86, 19, 4, ink);
  box(17, -86, 18, 1, snow ? "#fff5ec" : "#ec8453");
  // tiled roof
  for (let j = 0; j < 41; j++) {
    let l = -26 + F(j * 0.85),
      yy = -80 + j;
    box(l, yy, 57, 1, j % 5 === 4 ? "#301a35" : ["#63243b", "#913641", "#7a2e42", "#50213c"][j % 5]);
    if (j % 5 === 0)
      for (let i = 1; i < 54; i += 6) box(l + i, yy, 4, 1, rand() > 0.44 ? "#c75142" : "#e57146");
    if (snow && j % 5 < 3) box(l, yy, 56, 1, j % 5 === 0 ? "#f6eced" : "#a9a7cc");
  }
  box(-28, -81, 61, 3, snow ? "#fffaf0" : "#ea7b4d");
  box(7, -40, 58, 4, ink);
  box(7, -39, 57, 1, "#bf4d38");
  line(-63, -37, -26, -81, ink, 5);
  line(-26, -81, 9, -38, ink, 5);
  line(-64, -39, -27, -81, snow ? "#fff4ed" : "#ffb260", 3);
  line(-26, -80, 10, -39, snow ? "#e1daec" : "#c55034", 2);
  line(-53, -39, 4, -39, ink, 2);
  line(-25, -70, -25, -42, "#472339", 2);
  windowPane(-32, -60, 13, 16);
  windowPane(-44, -30, 14, 19);
  windowPane(10, -30, 13, 18);
  windowPane(31, -30, 13, 18);
  box(-21, -32, 17, 32, ink);
  box(-19, -30, 13, 30, "#b96232");
  windowPane(-17, -28, 9, 12);
  dot(-10, -10, warm, 2);
  box(-57, 0, 114, 5, ink);
  box(-56, 0, 112, 1, "#cc7342");
  for (let i = 0; i < 4; i++) {
    box(-24 - i * 2, 2 + i * 2, 24 + i * 4, 2, "#50283c");
    box(-24 - i * 2, 2 + i * 2, 24 + i * 4, 1, "#da8050");
  }
  for (let i = 3; i <= 53; i += 7) box(i, -12, 2, 13, "#261828");
  box(3, -12, 52, 2, "#261828");
  box(3, -13, 52, 1, snow ? "#fff" : "#b45031");
  for (let i = 0; i < 5; i++) {
    let a = -56 + i * 7;
    ball(a, 1, 4, "#2d1a28");
    ball(a, 1, 3, "#aa5030");
    dot(a, 0, "#ffab56", 2);
  }
  lamp(-54, -23);
  lamp(1, -21);
  for (let i = 0; i < 15; i++) {
    let a = 6 + i * 4,
      j = -37 + sin(i * 0.25) * 4;
    line(a, j, a + 4, -37 + sin((i + 1) * 0.25) * 4, "#31202c");
    if (i % 2 === 0) {
      dot(a, j + 1, "#fff693", 2);
      glow(a, j + 1, 5, "#ff8e21", "ad");
    }
  }
  g.restore();
}
const cyan = "#94fff1";
function tower(x, y, dim = false) {
  for (let j = 0; j < 39; j++) {
    const a = 5 + F(j * 0.115),
      stripe = (j > 6 && j < 14) || (j > 24 && j < 32);
    box(x - a - 1, y - 39 + j, 2 * a + 3, 1, ink);
    box(x - a, y - 39 + j, 2 * a + 1, 1, stripe ? "#aa3a4a" : "#ab8b99");
    box(x - a, y - 39 + j, a + 2, 1, stripe ? "#eb5745" : "#ffe8c4");
  }
  for (const i of [-34, -20, -7]) {
    box(x - 2, y + i, 4, 7, ink);
    box(x - 1, y + i + 1, 2, 4, warm);
  }
  box(x - 11, y - 41, 23, 3, ink);
  box(x - 11, y - 41, 23, 1, gold);
  box(x - 7, y - 52, 15, 11, ink);
  box(x - 5, y - 51, 11, 9, gold);
  box(x - 3, y - 50, 7, 7, warm);
  for (let i = -10; i <= 10; i += 4) box(x + i, y - 46, 1, 5, ink);
  box(x - 11, y - 46, 23, 1, wood);
  for (let j = 0; j < 8; j++) {
    box(x - j - 2, y - 60 + j, 2 * j + 5, 1, ink);
    box(x - j, y - 60 + j, 2 * j + 1, 1, "#b43b49");
    box(x - j, y - 60 + j, 2, 1, "#ff9353");
  }
  box(x, y - 67, 1, 9, ink);
  box(x + 1, y - 67, 8, 3, coral);
  box(x + 7, y - 64, 6, 2, coral);
  if (dim) {
    box(x - 5, y - 51, 11, 9, "#42354f");
    box(x - 4, y - 50, 4, 7, "#756786");
    box(x - 11, y - 46, 23, 1, wood);
  } else {
    glow(x, y - 47, 22, "#ff942f", "bc");
    star(x, y - 47, warm);
  }
}
const coral = "#ff7e61";
function gem(x, y, h) {
  for (let j = 0; j < h; j++) {
    let a = F(Math.min(1 + j * 0.81, h * 0.22, (h - j) * 0.64));
    box(x - a - 1, y - h + j, a * 2 + 2, 1, "#301953");
    box(x - a, y - h + j, a * 2, 1, j < h * 0.32 ? "#e6cbff" : "#9762f2");
    box(x, y - h + j, a, 1, j < h * 0.32 ? "#b888ff" : "#653cd1");
  }
  glow(x, y - h * 0.66, h, "#c18aff", "65");
  star(x - 1, y - h + 3, "#ffe5ff");
}
function observatory() {
  box(-21, -23, 42, 26, ink);
  box(-19, -22, 38, 24, "#71608b");
  for (let i = -17; i <= 17; i += 9) {
    box(i, -21, 2, 20, "#392b64");
    windowPane(i + 3, -17, 3, 11);
  }
  for (let j = -24; j <= 0; j++) {
    const a = F(sqrt(576 - j * j));
    box(-a - 1, j - 24, 2 * a + 2, 1, ink);
    box(-a, j - 24, 2 * a, 1, "#334978");
    box(-a + 1, j - 24, a, 1, "#5687aa");
    box(-a + 2, j - 24, 3, 1, "#abdada");
    box(F(-a * 0.34), j - 24, 2, 1, "#203558");
  }
  box(-26, -25, 52, 3, ink);
  box(-26, -24, 52, 1, gold);
  line(-11, -23, 14, -43, ink, 6);
  line(-10, -23, 13, -42, "#ef9859", 3);
  line(2, -62, 14, -43, ink, 6);
  line(3, -61, 14, -43, gold, 3);
  line(-5, -53, 25, -32, "#2a2753", 6);
  line(-4, -53, 24, -33, "#73c6cc", 3);
  glow(6, -50, 15, "#70edff", "8b");
  star(8, -51, cyan);
}
function market(x, y) {
  box(x - 12, y - 15, 24, 17, "#46233b");
  box(x - 10, y - 12, 19, 10, "#be6740");
  for (let i = 0; i < 13; i++) {
    box(x - 5 - i, y - 26 + i, 11 + 2 * i, 1, i % 4 === 0 ? "#f3944b" : "#b34940");
  }
  for (let i = -16; i <= 14; i += 4) box(x + i, y - 15, 4, 4, i % 8 ? "#fff2ba" : "#ec5a44");
  box(x, y - 35, 1, 10, wood);
  box(x + 1, y - 35, 9, 4, "#ffe08b");
  box(x - 11, y - 4, 22, 2, gold);
  lamp(x - 8, y - 8);
}
function greatTree() {
  line(0, -1, 3, -28, wood, 6);
  line(2, -4, 4, -31, "#b55945", 2);
  for (let i = 0; i < 17; i++) {
    const x = sin(i * 2.41) * 22,
      y = -37 - 5 * cos(i * 3) + abs(x) * 0.59;
    line(x, y, 1, -11, wood, 3);
    bush(x, y, 9 + rand() * 5, 0);
    if (i % 5 === 0) {
      box(x, y, 1, 15, wood);
      lamp(x, y + 14);
    }
  }
  bush(-8, -39, 13, 0);
  bush(6, -39, 11, 0);
  bush(0, -47, 9, 0);
  for (let i = 0; i < 14; i++) dot(rand() * 36 - 18, -33 + rand() * 31, "#ffc09a");
}
const biomes = {
  home: ["#437d73", "#2c5458", "#8eb879"],
  seo: ["#536189", "#363e62", "#aa9493"],
  indie: ["#70528a", "#483b75", "#bb93cc"],
  startup: ["#a56648", "#614055", "#eabb73"],
  study: ["#387e6d", "#174d4c", "#78cf9a"],
  life: ["#984c72", "#572955", "#f39290"],
  ai: ["#46639d", "#2e3872", "#93b7e9"],
};
// An odd stride permutes the 32 places on the shore without collisions.
// Expansion may change the skyline, but these positions stay fixed.
export function marker(i, item) {
  const cell = (item.index * 13 + i.style) % 32;
  const d = rng(i.style + cell * 107);
  return { x: ((cell % 8) - 3.5) * 8 + R(d() * 2 - 1), y: 4 + F(cell / 8) * 2 + (cell % 2) };
}
export function sprite(i, stage = false) {
  const out = canvas(152, 142);
  const home = i.zone === "home",
    size = home ? 57 : 42 + i.tier,
    [grass, side, rim] = biomes[i.zone];
  const hamlet = !stage && i.page > 0 && i.style % 3 !== 1;
  rand = rng(i.style);
  g.translate(76, 104);
  ball(0, 3, size + 13, "#84ffff15", 0.37);
  ball(0, 5, size + 7, "#77ffda28", 0.36);
  for (let j = 0; j < 125; j++) {
    let a = rand() * PI * 2,
      b = size + rand() * 11;
    box(cos(a) * b, sin(a) * b * 0.35 + 6, rand() * 5, 1, rand() < 0.63 ? "#84f8e4a1" : "#99cada81");
  }
  for (let x = -size; x <= size; x++) {
    const d = sqrt(1 - (x / size) ** 2);
    const u = -d * 13 + 1 - rand() * 3,
      v = d * 13 + rand() * 2 - 1;
    box(x, u, 1, v - u + rand() * 5 + 6, ink);
    box(x, u, 1, v - u + rand() * 5 + 3, side);
    box(x, u, 1, v - u, grass);
    box(x, v - 1, 1, 2, rim);
    if (x % 4 === 0) box(x, v + 2, 2, 4, ink);
  }
  for (let j = 0; j < 75; j++) {
    const x = (rand() - 0.5) * size * 1.73;
    box(x, rand() * 16 - 9, 1 + rand() * 4, 1, rand() > 0.5 ? rim + "a2" : "#22164555");
  }
  for (let j = 0; j < 21; j++) {
    const x = (rand() - 0.5) * size * 1.78;
    pine(
      x,
      -7,
      12 + rand() * 28 + (home ? 7 : 0),
      i.zone === "study" ? "#0f303d" : "#201b3f",
      i.zone === "indie" ? "#583872" : "#2d4959",
    );
  }
  for (let j = 0; j < 10; j++) box(-6 - j * 3, 9 + j * 1.73, 8, 2, "#c2734e");
  for (let j = -3; j <= 18; j += 3) {
    box(-size * 0.9 + j, -1 + j * 0.67, 4, 8, wood);
    box(-size * 0.9 + j, -1 + j * 0.67, 4, 1, gold);
  }
  if (home) {
    house(4, 0, 0.59, 2);
    bush(35, 2, 9, 2);
    lamp(-34, 4);
  }
  if (hamlet) {
    const winter = i.style % 2 === 0;
    house(-4, -2, 0.32, winter ? 3 : 2);
    house(17, 0, 0.23, 2);
    if (i.zone === "indie") gem(-26, 0, 25);
    else if (i.zone === "startup") market(-23, 1);
    else if (i.zone === "life") bush(-21, -6, 14, 0);
    else if (i.zone === "ai") {
      for (let j = 0; j < 5; j++) star(-15 + j * 8, -39 - 7 * sin(i.style + j), cyan);
    } else if (i.zone === "seo") lamp(-23, -21);
    else pine(-25, -3, 48, "#142139", "#438873", winter);
  } else if (i.zone === "seo") {
    tower(-6, -3, stage);
    house(19, 1, 0.264, 2);
    bush(-25, 3, 6, 2);
  } else if (i.zone === "indie") {
    gem(-25, -7, 22);
    gem(22, -9, 31);
    gem(33, -4, 16);
    house(-4, 0, 0.42, 2);
    for (let j = -13; j < 25; j += 6) gem(j, 7, 7 + rand() * 6);
  } else if (i.zone === "life") {
    greatTree();
    bush(-22, 1, 6, 0);
    bush(25, 3, 8, 0);
  } else if (i.zone === "ai") observatory();
  else if (i.zone === "startup") {
    market(-13, -5);
    market(12, 2);
    market(-5, 5);
  } else if (i.zone === "study") {
    house(1, -1, 0.4, 1);
    for (let x of [-30, 26]) pine(x, 2, 58, "#122735", "#387360");
    for (let j = 0; j < 9; j++) {
      box(-8 + j, -8 + F(j / 3), 1, 10, warm);
      box(9 - j, -8 + F(j / 3), 1, 10, "#fff8d7");
    }
    glow(0, -3, 14, "#ffb462", "83");
  }
  if (!home) {
    for (let j = 1; j < i.tier; j++) {
      const x = (j % 2 === 1 ? 1 : -1) * (29 + (j > 2 ? 7 : 0));
      house(x, j > 2 ? 6 : -2, 0.18 + (j > 2 ? 0.01 : 0.025), 2);
    }
    for (let item of i.items) {
      const { x, y } = marker(i, item);
      if (item.kind === "note") {
        line(x, y, x, y - 4, "#71c382");
        ball(x, y - 5, 1.6, "#ffc6dd");
      } else if (item.ability === "译文") gem(x, y, 7);
      else {
        dot(x, y, item.kind === "project" ? cyan : warm, 2);
        glow(x, y, 4, "#ff9f33", "88");
      }
    }
  }
  for (let j = 0; j < 26; j++)
    box(rand() * 36 - 18, 23 + rand() * 11, 1 + rand() * 6, 1, j % 2 ? "#ffb76b8c" : "#ffce7660");
  return out;
}

export function lake(width, height, day = false, mini = false, panorama = null) {
  const w = width,
    h = mini || panorama ? height : Math.ceil(height * 1.3),
    out = canvas(w, h),
    N = panorama?.horizon || R(height * (mini ? 0.64 : 0.205)),
    mx = w * (panorama ? 0.235 : mini ? 0.21 : width < 265 ? 0.504 : 0.355);
  rand = rng(panorama?.seed || 5818);
  box(
    0,
    0,
    w,
    N,
    grad(
      0,
      N,
      day ? ["#4050a0", "#658ac4", "#e5a9be", "#ffda99"] : ["#0c102e", "#292455", "#6b4479", "#ffa184"],
    ),
  );
  for (let j = 0; j < w; j++) {
    const y = R(N * 0.12 + sin(j * 0.024) * 6 + sin(j * 0.052) * 4);
    g.globalAlpha = 0.08 + 0.077 * cos(j * 0.022);
    box(j, 0, 1, y + N * 0.27, grad(0, y + N * 0.27, ["#aafaff00", "#67e2ffbf", "#69c9c100"]));
  }
  g.globalAlpha = 1;
  for (let j = 0; j < w * 0.61; j++) {
    let x = rand() * w,
      y = rand() * N * 0.77;
    if (!day) dot(x, y, "#f4d9c5a8");
    if (!day && rand() < 0.022) star(x, y, "#fff1cf");
  }
  glow(mx, N * 0.54, N * 0.48, "#ffa673", "94");
  ball(mx, N * 0.56, Math.min(N * 0.163, 17), day ? "#ffdda3" : "#fff2c1");
  for (let j = 0; j < 40; j++) {
    const x = rand() * w,
      y = N * (0.21 + 0.44 * rand());
    for (let l = 0; l < 6; l++) box(x + rand() * 18, y + rand() * 3, 7 + rand() * 21, 1, "#fcb4b02e");
  }
  for (let j = 0; j < 4; j++) {
    let walk = 0;
    for (let x = 0; x < w; x++) {
      walk = walk * 0.92 + (rand() - 0.5) * 3;
      const u = x / w,
        f = 1 - Math.exp(-((u - mx / w) ** 2) * 144);
      const y =
        N -
        R(
          (0.42 - 0.082 * j) * N * (0.43 + 0.22 * sin(23 * u + 3 * j) + 0.23 * cos(u * 32) + 0.31 * f) +
            walk,
        );
      const tint = (
        day ? ["#a47493", "#785c85", "#574a74", "#2d3256"] : ["#804c74", "#4f3764", "#332957", "#181733"]
      )[j];
      box(x, y, 1, N - y, tint);
      if (j === 3 && x % 3 === 0) pine(x, y + 4, 3 + rand() * 9, tint);
      if (j === 3 && rand() > 0.943) box(x, N - 4 * rand(), 2, 1, "#ffe1a4");
    }
  }
  box(
    0,
    N,
    w,
    h - N,
    grad(
      N,
      h - N,
      day
        ? ["#927eaf", "#4271a1", "#26517c", "#19365b"]
        : ["#584779", "#24365c", "#152a4b", "#10182d", "#0b1123"],
    ),
  );
  for (let y = N; y < h; y++) {
    let ratio = (y - N) / (h - N),
      dx = (0.056 + ratio * 0.12) * w;
    for (let j = 0; j < w / 11; j++) {
      let x = rand() * w,
        refl = abs(x - mx) < rand() * dx && ratio < 0.37;
      g.globalAlpha = refl ? 0.63 * (1 - ratio * 2.55) : rand() * (mini ? 0.45 : 0.14);
      box(x, y, rand() * 5 + 1, 1, refl ? "#ffca92" : rand() > 0.44 ? "#86addc" : "#070c29");
    }
  }
  g.globalAlpha = 1;
  for (let b = 0; b < 2; b++) {
    for (let i = 0; i < 36; i++) {
      let side = b === 1 ? 1 : -1;
      let x = (b === 1 ? w : 0) - rand() * side * w * (mini ? 0.24 : 0.112);
      let y = N + rand() * h * 0.07;
      pine(x, y, 6 + rand() * (mini ? 54 : 24), "#12172e", "#1c2b49");
    }
  }
  if (mini) {
    for (let i = 0; i < 9; i++)
      pine(i % 2 ? w - rand() * 18 : rand() * 16, h, 34 + rand() * 56, "#11122a", "#271b41");
  }
  return out;
}
export function boatImage() {
  const boat = canvas(48, 39);
  for (let j = 0; j < 6; j++)
    box(4 + 2 * j, 27 + j, 40 - 4 * j, 1, j === 0 ? "#ffc782" : j === 2 ? "#a54c38" : "#351b32");
  box(27, 3, 1, 24, ink);
  for (let j = 0; j < 17; j++) {
    box(28, 6 + j, j * 0.71 + 1, 1, j === 13 ? coral : "#ffde98");
  }
  box(27, 4, 8, 3, coral);
  box(8, 20, 1, 7, wood);
  lamp(8, 20);
  box(15, 19, 9, 8, "#5979a8");
  box(14, 17, 9, 5, "#ffb875");
  dot(21, 18, ink, 2);
  box(14, 14, 9, 4, "#c84635");
  box(13, 17, 12, 2, gold);
  box(14, 21, 9, 2, coral);
  return boat;
}

// Original native-pixel props for the close camera. All are baked off the render loop.
export function scenery(w, h, seed) {
  const out = canvas(w, h);
  rand = rng(seed ^ 276);
  for (const side of [-1, 1]) {
    const edge = side < 0 ? 0 : w;
    const span = Math.min(w * 0.148, h * 0.23);
    for (let j = 0; j < 25; j++) {
      const x = rand() * span,
        y = h * (0.68 + 0.06 * rand()) + 0.56 * x;
      const size = (1 - x / span) * h * 0.39 + h * (0.03 + 0.24 * rand());
      pine(edge - side * x, y, size, j < 12 ? "#10162e" : "#0b0e24", j < 12 ? "#262647" : "#1a1d36");
    }
    for (let j = 0; j < 25; j++)
      bush(edge - side * rand() * span * 1.56, h * (0.73 + rand() * 0.26), 5 + h * 0.067, 1, true);
    for (let j = 0; j < 14; j++) {
      let x = edge - side * rand() * span,
        y = h * (0.57 + rand() * 0.28);
      glow(x, y, 4, "#ffa246", "5b");
      dot(x, y, "#ffe695");
    }
  }
  return out;
}

export function portrait(actor) {
  const c = canvas(32, 32);
  const [hair, base, accent] = {
    keeper: ["#65313c", "#ae4743", "#ffb15e"],
    captain: ["#44283d", "#3a5b8c", "#91d8ee"],
    maker: ["#382643", "#585095", "#cbb7ff"],
    librarian: ["#503244", "#33716c", "#8ad2bd"],
    reader: ["#6e3633", "#a54574", "#ffaaba"],
    player: ["#422a38", "#b6493d", "#ffd08c"],
  }[actor];
  box(0, 0, 32, 32, grad(0, 32, [base, "#27203c"]));
  box(2, 27, 28, 5, ink);
  box(7, 24, 18, 8, ink);
  box(4, 28, 24, 4, base);
  box(9, 25, 14, 7, base);
  box(5, 9, 22, 15, ink);
  box(8, 6, 16, 21, ink);
  box(7, 8, 18, 15, hair);
  box(4, 16, 24, 5, ink);
  box(5, 17, 22, 3, "#df815f");
  box(9, 13, 14, 11, "#df815f");
  box(10, 13, 13, 10, "#ffd098");
  box(12, 23, 9, 2, "#ffb983");
  box(8, 11, 9, 4, hair);
  box(15, 13, 2, 3, hair);
  box(21, 12, 3, 5, hair);
  for (let x of [12, 19]) {
    box(x, 17, 2, 3, ink);
    dot(x + 1, 17, "#fff3cd");
    box(x - 2, 20, 3, 1, "#f79679");
  }
  box(15, 22, 3, 1, "#863646");
  box(10, 26, 12, 2, accent);
  box(17, 27, 3, 5, accent);
  if (actor === "reader" || actor === "librarian") {
    box(6, 6, 20, 7, hair);
    box(9, 4, 13, 5, hair);
    box(9, 6, 10, 1, "#a3554c");
    box(6, 15, 3, 12, hair);
    box(23, 15, 3, 12, hair);
    box(21, 9, 7, 3, accent);
    box(23, 7, 3, 7, accent);
    dot(24, 10, warm);
  } else {
    box(4, 8, 23, 5, ink);
    box(8, 4, 16, 8, ink);
    box(10, 3, 12, 3, ink);
    box(9, 5, 14, 4, base);
    box(6, 8, 19, 4, base);
    box(6, 10, 19, 1, accent);
    box(10, 5, 4, 1, accent);
    if (actor === "captain") {
      box(8, 5, 16, 4, "#fff5cd");
      box(10, 3, 12, 2, "#fff5cd");
      box(16, 7, 3, 3, gold);
    }
    if (actor === "maker") {
      box(8, 7, 16, 5, ink);
      box(9, 8, 5, 3, "#75c1eb");
      box(18, 8, 5, 3, "#75c1eb");
    }
  }
  return c;
}

export function postalBoat() {
  const c = canvas(61, 40);
  for (let j = 0; j < 9; j++) {
    box(1 + j, 26 + j, 59 - 2 * j, 1, j < 2 ? "#ffd997" : j < 6 ? "#953546" : ink);
  }
  box(12, 10, 23, 16, ink);
  box(13, 12, 21, 14, "#ffe2ae");
  box(10, 10, 27, 3, "#ba4241");
  box(12, 9, 23, 1, "#fc8855");
  box(16, 3, 5, 6, wood);
  box(15, 3, 7, 2, ink);
  for (let i = 15; i <= 29; i += 6) {
    box(i, 15, 5, 6, ink);
    box(i + 1, 16, 3, 4, warm);
  }
  box(40, 1, 1, 21, ink);
  box(41, 1, 10, 6, "#e8544a");
  box(43, 2, 6, 4, "#fff5d8");
  for (let j = 0; j < 2; j++) {
    const x = 36 + j * 10;
    box(x, 17, 10, 9, ink);
    box(x + 1, 18, 8, 7, "#c27645");
    box(x + 1, 18, 8, 1, gold);
    line(x + 1, 24, x + 8, 18, "#864132");
  }
  glow(18, 17, 14, "#ff9947", "85");
  star(7, 24, warm);
  return c;
}

// Ground-anchored art for the walkable lake. Offscreen sprites share the
// cover's palette, masonry and roof, never the page's DOM or camera.
export function lakeProp(type, seed, season, lit) {
  const c = canvas(168, 148);
  g.translate(84, 132);
  rand = rng(seed);
  if (type === "pine") {
    const i = seed % 3;
    const base = ["#142438", "#1d2942", "#163142"][i];
    const tips = ["#375563", "#227075", "#376463"][i];
    pine(0, 0, 37 + rand() * 46, base, tips, season === 3);
  } else if (type === "shrub") bush(0, 0, 8 + rand() * 6, season);
  else if (type === "lamp") lamp(0, 0);
  else if (type === "gem") gem(0, 0, 22);
  else if (type === "seo") {
    g.scale(2, 2);
    tower(0, 0, !lit);
  } else if (type === "ai") {
    g.scale(1.6, 1.6);
    observatory();
  } else if (type === "startup") {
    g.scale(2.4, 2.4);
    market(0, 0);
  } else if (type === "tree") {
    g.scale(1.6, 1.6);
    greatTree();
  } else {
    const size = type === "home" ? 1 : 0.85;
    house(type === "home" ? -8 : 11, -6, size, season);
    if (type === "indie") {
      gem(-41, -6, 21);
      gem(-51, -2, 12);
    }
    if (type === "study") for (let j = 0; j < 5; j++) box(-38, -22 + j * 3, 12, 2, j % 2 ? gold : cyan);
    if (type === "life") {
      bush(-35, -4, 14, season);
      bush(55, -4, 12, season);
    }
  }
  return c;
}
export function skiff() {
  const c = canvas(64, 45);
  // The ferryman's red cap, brass lantern and pale sail stay visible in every scene.
  for (let j = 0; j < 8; j++) {
    box(
      3 + j,
      30 + j,
      57 - j * 2,
      1,
      j === 0 ? "#ffce88" : j === 1 ? "#a7533e" : j === 4 ? "#713540" : ink,
    );
  }
  box(40, 1, 2, 29, ink);
  box(41, 2, 11, 4, coral);
  box(49, 4, 7, 3, "#be4038");
  for (let j = 0; j < 18; j++) {
    box(42, 8 + j, 1 + j * 0.88, 1, ink);
    box(42, 8 + j, j * 0.8, 1, j === 12 || j === 13 ? "#cf4f39" : "#fff1bd");
  }
  box(11, 13, 1, 17, wood);
  box(8, 13, 8, 1, wood);
  lamp(11, 20);
  box(19, 21, 12, 9, ink);
  box(20, 22, 9, 7, "#40729c");
  box(24, 23, 3, 6, "#8fcece");
  box(17, 11, 14, 11, ink);
  box(20, 13, 11, 7, "#ffc482");
  box(27, 15, 2, 3, ink);
  box(18, 10, 12, 4, "#d24b3f");
  box(20, 8, 8, 3, "#f16546");
  box(18, 12, 16, 2, "#ff9953");
  box(17, 20, 13, 3, "#ec5242");
  box(14, 21, 6, 2, "#cf3b31");
  return c;
}
