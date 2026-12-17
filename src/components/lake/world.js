// Pixel scenery. All coordinates are in the resolution of the virtual canvas.
export const World = (() => {
  const { floor: F, round: R, abs, sin, cos, pow, sqrt, PI, min, max } = Math;
  const roll = (seed) => () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  let g, rand, w, h;
  function layer(width, height) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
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
    for (let i = 0; i <= l; i++)
      dot(x + ((X - x) * i) / l, y + ((Y - y) * i) / l, c, s);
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
        if (lit && rand() > 0.21)
          box(x + i, v, 1, max(1, z * 0.24), cap ? "#c6bfdf" : lit);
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
    for (let j = 0; j < b; j++)
      if (rand() < 0.25) box(x, y + j, rand() * a, 1, "#ffb32c");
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
      box(
        l,
        yy,
        57,
        1,
        j % 5 === 4
          ? "#301a35"
          : ["#63243b", "#913641", "#7a2e42", "#50213c"][j % 5],
      );
      if (j % 5 === 0)
        for (let i = 1; i < 54; i += 6)
          box(l + i, yy, 4, 1, rand() > 0.44 ? "#c75142" : "#e57146");
      if (snow && j % 5 < 3)
        box(l, yy, 56, 1, j % 5 === 0 ? "#f6eced" : "#a9a7cc");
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
  function laptop(x, y) {
    box(x - 18, y - 1, 37, 4, "#120f26");
    box(x - 18, y - 1, 37, 1, "#fa9854");
    for (let a of [-14, 13]) box(x + a, y + 2, 3, 12, "#130e21");
    box(x - 10, y - 15, 21, 15, ink);
    box(x - 9, y - 14, 19, 12, "#5c689d");
    box(x - 8, y - 13, 17, 10, "#262846");
    for (let i = 0; i < 4; i++)
      box(
        x - 7 + (i % 2) * 2,
        y - 12 + i * 2,
        4 + rand() * 7,
        1,
        i % 2 ? "#89ffdf" : "#ffb279",
      );
    box(x - 12, y - 2, 25, 2, "#c8b8cd");
    glow(x, y - 8, 14, "#96cfff", "55");
    box(x + 13, y - 6, 5, 5, "#ff9d69");
    box(x + 13, y - 6, 5, 1, "#ffecc4");
  }
  function mailbox(x, y) {
    box(x - 2, y - 14, 4, 16, wood);
    box(x - 1, y - 15, 1, 14, "#cf774b");
    box(x - 9, y - 23, 19, 13, ink);
    box(x - 7, y - 25, 15, 2, ink);
    box(x - 8, y - 22, 17, 11, "#8d2545");
    box(x - 7, y - 23, 14, 2, "#ff8560");
    box(x - 8, y - 21, 9, 10, "#de4036");
    box(x - 7, y - 19, 7, 2, ink);
    box(x - 7, y - 17, 6, 4, "#fff0c0");
    dot(x - 5, y - 16, "#eb9059", 2);
    box(x + 5, y - 30, 2, 13, "#ff9353");
    box(x + 6, y - 30, 7, 5, "#ff472b");
  }
  const palettes = [
    [
      "#343376",
      "#6769ba",
      "#da96b8",
      "#ffdeae",
      "#ffe8ae",
      "#b4779c",
      "#785886",
      "#4a396b",
      "#2d2754",
      "#a481bc",
    ],
    [
      "#1c427d",
      "#4176ba",
      "#78bfce",
      "#ffd593",
      "#fff3b0",
      "#7a91b4",
      "#577198",
      "#305575",
      "#202e52",
      "#568cb1",
    ],
    [
      "#171738",
      "#493d87",
      "#ab578f",
      "#ff966f",
      "#ffdb88",
      "#bf657f",
      "#894877",
      "#613469",
      "#35224d",
      "#a75687",
    ],
    [
      "#080b25",
      "#191b46",
      "#333d87",
      "#6b72b2",
      "#c7c9ed",
      "#51518d",
      "#34376c",
      "#272552",
      "#171832",
      "#384581",
    ],
  ];
  // Same geometry, clock and weather. The water reflects the new sky naturally.
  const pastel = [
    ["#acc5e6", "#c5d8ee", "#f4d8d9", "#ffdbad", "#ffedc4", "#d19ca8", "#a77e9d", "#70678c", "#494567", "#e6bfb6"],
    ["#91c6e5", "#abdbed", "#c9ecea", "#ffebc7", "#fff0cd", "#94b6c8", "#7895ad", "#537795", "#36536e", "#93d3d1"],
    ["#b3b7de", "#d4c9e9", "#ffd2cd", "#ffbd92", "#ffe2aa", "#d98e92", "#b47188", "#885e80", "#533f64", "#f5ae9e"],
    palettes[3],
  ];
  function build(c, time, season, weather, light) {
    w = c.width;
    h = c.height;
    let small = w < 445,
      scale = small ? 0.72 : 1,
      night = time === 3;
    let lake = R(h * 0.65),
      sx = R(w * (small ? 0.226 : 0.267)),
      sy = lake - R(h * (night ? 0.185 : time === 1 ? 0.16 : 0.124)),
      sun = R(min(24, w * 0.055));
    let hx = R(w * (small ? 0.779 : 0.757)),
      hy = lake + R(h * 0.098),
      fx = R(w * 0.43),
      fy = R(h * 0.848),
      mx = R(w * 0.861),
      my = R(h * 0.901),
      lx = R(w * 0.146),
      ly = R(h * 0.866);
    g = c.getContext("2d");
    rand = roll(5318);
    const p = (light ? pastel : palettes)[time];
    box(0, 0, w, lake, grad(0, lake, p.slice(0, 5)));
    let stars = [];
    for (let i = 0; i < (w * h) / 300; i++) {
      let x = rand() * w,
        y = rand() * lake * 0.78;
      if (rand() > y / lake + (time === 1 ? 0.66 : 0)) {
        dot(x, y, "#fff9c982");
        if (rand() < 0.084 && y > h * 0.115) stars.push([x, y, rand() * 10]);
      }
    }
    glow(sx, sy, sun * 3.6, night ? "#a6b6ff" : "#ffe480", "bc");
    ball(sx, sy, sun, night ? "#fffde6" : "#fff6bc");
    if (night)
      for (let i = 0; i < 11; i++)
        ball(
          sx + (rand() - 0.6) * sun,
          sy + (rand() - 0.4) * sun,
          sun * rand() * 0.19,
          "#e0ddec",
        );
    for (let i = 0; i < 37; i++) {
      let x = rand() * w,
        y = lake * (0.27 + rand() * 0.64),
        a = 6 + rand() * w * 0.106;
      if (abs(x - w * 0.5) < w * 0.19 && y < lake * 0.72) continue;
      g.globalAlpha = 0.25 + rand() * 0.22;
      for (let j = 0; j < 14; j++) {
        let dy = rand() * 6,
          xx = x + (rand() - 0.5) * a;
        box(
          xx,
          y + dy,
          a * (0.11 + rand() * 0.61),
          1 + rand() * 1.5,
          night
            ? "#aab1ff"
            : dy >= 4
              ? "#ffdb9e"
              : y < lake * 0.5
                ? "#e595bd"
                : "#ffbb94",
        );
      }
      g.globalAlpha = 1;
    }
    for (let k = 0; k < 4; k++) {
      let local = roll(200 + k),
        last = 0;
      for (let x = 0; x < w; x++) {
        let u = x / w,
          dx = abs(u - 0.285);
        last = last * 0.93 + (local() - 0.5) * 3.5;
        let hh = (0.21 - 0.054 * k) * h;
        let a =
          hh *
          (0.49 +
            0.21 * sin(u * 18 + 4 * k) +
            0.09 * sin(42 * u + k) +
            0.11 * cos(u * 7 + k) +
            0.47 * min(1, dx * 3));
        let y = min(
          lake - 1,
          R(lake - a + last - 2 + max(0, 1 - dx * 7) * hh * 0.41),
        );
        box(x, y, 1, lake - y, p[5 + k]);
        if (k <= 1 && local() < 0.4) box(x, y, 1, rand() * 3, "#fda98152");
        if (k >= 2 && x % 2 === 0 && rand() > 0.26)
          pine(x, y + 4, 3 + rand() * (k === 2 ? 7 : 13), p[5 + k]);
      }
    }
    let temp = layer(w, lake);
    temp.getContext("2d").drawImage(c, 0, 0);
    box(0, lake, w, h - lake, grad(lake, h - lake, [p[9], p[7], p[8], ink]));
    for (let j = 0; j < h - lake; j++) {
      g.globalAlpha = 0.61 * (1 - j / (h - lake));
      g.drawImage(
        temp,
        R(7 * (rand() - 0.5)),
        lake - 1 - j,
        w,
        1,
        0,
        lake + j,
        w,
        1,
      );
      g.globalAlpha = 1;
      for (let k = 0; k < w / 5; k++) {
        let x = rand() * w,
          r = abs(x - sx) < sun * (0.24 + rand() * 0.95);
        box(
          x,
          lake + j,
          rand() * (r ? 9 : 5),
          1,
          r
            ? night
              ? "#ebe4ff8c"
              : "#ffcf76b0"
            : rand() < 0.55
              ? "#ffd8cd33"
              : "#1712353d",
        );
      }
    }
    for (let i = 0; i < 68; i++) {
      let x = rand() * w;
      if (x > w * 0.09 && x < w * 0.69) continue;
      pine(
        x,
        lake + 3 + rand() * 7,
        19 + rand() * 70,
        "#241b41",
        "#3c2852",
        season === 3,
      );
    }
    for (let i = 0; i < 14; i++) {
      let x = rand() > 0.48 ? rand() * w * 0.1 : w - rand() * w * 0.115;
      pine(x, hy + 3, 86 + rand() * 75, "#19142e", "#38213e", season === 3);
    }
    let edge = [];
    for (let x = 0; x < w; x++) {
      let u = x / w,
        y =
          u < 0.32
            ? h * (0.744 + u * 0.67 + 0.5 * u * u)
            : u > 0.54
              ? h * (0.93 - 0.23 * Math.min(1, (u - 0.54) * 6))
              : h * 1.06;
      y = R(y + sin(u * 32) * 4 + rand() * 3);
      edge.push(y);
      box(x, y, 1, h - y, ink);
      box(x, y, 1, 4 + rand() * 9, season === 3 ? "#9c93bd" : "#47314d");
      if (u > 0.54 || u < 0.26) {
        let depth = h - y,
          green = season === 3;
        if (depth > 1)
          box(
            x,
            y,
            1,
            depth,
            grad(y, depth, [
              green ? "#b1aac9" : "#4f2943",
              green ? "#665983" : "#281936",
              ink,
            ]),
          );
        if (depth > 5) {
          box(x, y, 1, 1 + (x % 4), green ? "#d0cbe3" : "#65324a");
          for (let j = 1; j < 6; j++) {
            let yo = y + ((x * x * 27 + j * 89) % R(depth));
            if (x % 2)
              box(x, yo, 1 + (x % 3), 1, green ? "#e0daf22b" : "#d37d5930");
          }
        }
      }
    }
    for (let i = 0; i < 32; i++) {
      let x = R(rand() * w);
      if (x < w * 0.095 || x > w * 0.87)
        bush(x, hy + rand() * 13, 7 + rand() * 10, season);
    }
    // sunlit path
    for (let j = 0; j < h - hy; j++) {
      let x = hx - scale * 12 + sin(j * 0.087) * 6 - j * 0.51 * scale;
      box(
        x - 10 - j * 0.16,
        hy + j,
        20 + j * 0.36,
        1,
        season === 3 ? "#dad3d5" : "#97544a",
      );
      for (let i = 0; i < 4; i++)
        box(
          x + (rand() - 0.5) * (21 + j * 0.3),
          hy + j,
          rand() * 5,
          1,
          season === 3 ? "#f3ebef" : "#b46950",
        );
    }
    house(hx, hy, scale, season);
    for (let i = 0; i < 7; i++)
      bush(
        hx + scale * (i < 3 ? -59 + i * 7 : 26 + i * 4),
        hy + 6,
        6 + rand() * 5,
        season,
      );
    // pier
    for (let x = fx - 11; x < w * 0.686; x += 6) {
      box(x, fy, 5, 5, wood);
      box(x, fy, 5, 1, "#ec9255");
      box(x, fy + 2, 4, 1, "#904137");
    }
    for (let x = fx - 10; x < w * 0.67; x += 27) {
      box(x, fy - 3, 4, 14, ink);
      box(x, fy - 3, 4, 1, "#db7651");
      box(x - 4, fy + 10, 16, 1, "#ffae8840");
    }
    if (!small) lamp(fx + 43, fy - 6);
    for (let i = 0; i < 36; i++) {
      let x = R(rand() * w);
      if (x < w * 0.185 || x > w * 0.9)
        bush(
          x,
          max(edge[x] + 9, ly + rand() * 20),
          6 + rand() * 15,
          season,
          true,
        );
    }
    box(lx - 23, ly + 11, 44, 3, "#281b37");
    box(lx - 24, ly + 10, 47, 1, season === 3 ? "#eddae9" : "#65304c");
    laptop(lx, ly);
    mailbox(mx, my);
    for (let i = 0; i < 80; i++) {
      let x = R(rand() * w),
        y = R(h * (0.96 + 0.028 * cos(x * 0.032) + rand() * 0.054));
      box(x, y, 10, h, ink);
      if (x < w * 0.34 || x > w * 0.61) {
        line(x, y, x + rand() * 5, y - rand() * 9, "#473051");
        dot(
          x,
          y - rand() * 8,
          ["#ffaf68", "#ed8683", "#937fc8"][i % 3],
          1 + rand(),
        );
      }
    }
    for (let x = 0; x < w; x++) {
      let y = h - 2 - R(rand() * 6);
      box(x, y, 1, h - y, ink);
    }
    if (weather === 1 || weather === 3) box(0, 0, w, h, "#12153852");
    // Cache the soft sprite once. Dozens of live fireflies share this texture.
    const spark = layer(10, 10);
    const context = g;
    g = spark.getContext("2d");
    glow(5, 5, 4, "#ffcc32", "ab");
    dot(5, 5, warm);
    g = context;
    const rain = weather === 1 || weather === 3;
    const flakes = [];
    if (weather || season === 0 || season === 2) {
      const random = roll(367),
        snow = weather === 2;
      for (let i = 0; i < (rain ? 365 : snow ? 225 : 33); i++)
        flakes.push({
          speed: (rain ? 183 : snow ? 18 : 10) * (0.55 + random()),
          y: random() * h,
          x: random() * w,
          size: random() > 0.6 ? 2 : 1,
        });
    }
    return {
      w,
      h,
      lake,
      edge,
      spark,
      flakes,
      sx,
      sy,
      stars,
      fx,
      fy,
      hx,
      hy,
      lx,
      ly,
      mx,
      my,
      scale,
      night,
      weather,
      season,
    };
  }
  function smooth(n) {
    const u = min(1, max(0, n));
    return u * u * (3 - 2 * u);
  }
  function ripple(x, y, u, size, color) {
    if (u < 0 || u >= 1) return;
    const radius = (0.2 + u * 0.8) * size;
    g.globalAlpha = (1 - u) * 0.9;
    for (let i = 0; i < 18; i++) {
      const a = (i * PI) / 9;
      box(
        x + radius * cos(a),
        y + radius * 0.23 * sin(a),
        1 + radius * 0.1,
        1,
        color,
      );
    }
    g.globalAlpha = 1;
  }
  function character(x, y, t, pose = 0, age = -1) {
    let bounce = R(sin(t * 2) * 0.6),
      a = y - 19 + bounce;
    // backpack, boots, jacket and scarf
    box(x - 4, y - 5, 8, 5, ink);
    box(x - 5, y - 2, 3, 4, "#764450");
    box(x - 4, a + 8, 9, 9, ink);
    box(x - 3, a + 9, 7, 6, "#5474a2");
    box(x - 3, a + 9, 2, 5, "#90b7db");
    box(x - 6, a + 6, 12, 4, "#ac3e35");
    box(x - 6, a + 6, 11, 2, "#ff8242");
    box(x + 4, a + 9, 4, 5, "#683344");
    box(x + 5, a + 10, 2, 2, "#bb5847");
    box(x - 5, a - 3, 11, 10, ink);
    box(x - 5, a + 1, 8, 5, "#ffc284");
    dot(x - 3, a + 2, ink, 2);
    box(x - 6, a - 4, 11, 5, "#bc3f37");
    box(x - 4, a - 6, 7, 2, "#d95530");
    box(x - 8, a - 1, 14, 2, "#ff9053");
    if (pose) box(x - 6, a + 11, 4, 3, "#ffbb72");
    else {
      let py = a + 10;
      box(x - 8, py, 6, 3, "#e06b3e");
      dot(x - 8, py, warm, 2);
      const strike =
        smooth((age - 0.15) / 0.28) * (1 - smooth((age - 0.74) / 0.55));
      const arc = smooth((age - 0.32) / 0.66);
      const tipX = x - 27 + strike * 14,
        tipY = y - 20 - strike * 14;
      const pull = arc * (1 - smooth((age - 1.04) / 0.4));
      const bobX = x - 36 + pull * 36;
      const bobY =
        y +
        7 +
        sin(t * 3) +
        4 * sin(PI * smooth(age / 0.3)) -
        pull * 47 -
        18 * sin(PI * arc);
      line(x - 5, py + 2, tipX, tipY, "#29172b");
      line(tipX, tipY, bobX, bobY, "#fff8d89f");
      dot(bobX, bobY, "#ffb54d", 2);
      ripple(x - 36, y + 9, (t * 0.86) % 1, 8, "#ffe8bc");
      if (age >= 0.32) {
        ripple(x - 36, y + 8, age - 0.32, 21, "#ffecd3");
        ripple(x - 36, y + 8, age - 0.53, 12, "#fff8dc");
        const jump = smooth((age - 0.32) / 0.5);
        if (jump < 1)
          for (let i = -3; i <= 3; i++)
            dot(
              x - 36 + i * jump * 5,
              y + 6 - (10 + abs(i % 2) * 6) * 4 * jump * (1 - jump),
              "#eaf7ff",
              1.5,
            );
        const xx = x - 36 + 36 * arc,
          yy = y + 6 - 47 * arc - 18 * sin(PI * arc) + sin(t * 3);
        glow(xx, yy, 11, "#ffaa32", "99");
        box(xx - 6, yy, 12, 6, "#ffbf5d");
        box(xx - 4, yy - 1, 7, 1, warm);
        dot(xx + 4, yy + 1, ink, 2);
        dot(xx - 9, yy + 1 + sin(t * 12), gold, 4);
        if (arc === 1) star(xx + 10, yy - 2, warm);
      }
    }
  }
  function animate(c, b, data, t, age, waves, lit) {
    let {
      w,
      h,
      lake,
      sx,
      stars,
      fx,
      fy,
      hx,
      hy,
      lx,
      ly,
      mx,
      my,
      scale,
      night,
      weather,
      season,
    } = data;
    g = c.getContext("2d");
    g.drawImage(b, 0, 0);
    for (let [x, y, p] of stars) {
      g.globalAlpha = 0.55 + 0.43 * sin(t * 2 + p);
      star(x, y, "#fff6da");
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 61; i++) {
      let x = sx + cos(i * 71.2 + t * 0.5) * w * 0.052,
        y = lake + 1 + R((h * 0.26 * i) / 62);
      g.globalAlpha = 0.44 + 0.37 * sin(t * 1.7 + i * 4);
      box(x, y, 3 + (i % 7), 1, night ? "#f3eeff" : "#fffec9");
    }
    for (let i = 0; i < 10; i++) {
      let a = (i + t * 1.96) % 10;
      g.globalAlpha = 0.45 - 0.043 * a;
      box(
        hx + 24 * scale + sin(a * 0.7) * 3 + a * 0.94,
        hy - 89 * scale - a * 2,
        scale * (4 + a * 0.8),
        scale * (3 + a * 0.38),
        "#f7b9bd",
      );
    }
    g.globalAlpha = 1;
    for (const wave of waves) {
      const u = (t - wave.at) / 1.3;
      ripple(wave.x, wave.y, u, 26, "#ffe8be");
      ripple(wave.x, wave.y, u - 0.16, 17, "#d3faff");
    }
    const flicker = 0.6 + 0.13 * sin(t * 4) + 0.08 * sin(t * 2.1);
    g.globalAlpha = min(1, flicker + lit.home * 0.35);
    for (const dx of [-37, 17, 37])
      glow(
        hx + dx * scale,
        hy - 21 * scale,
        (18 + lit.home * 12) * scale,
        "#ff9739",
        "82",
      );
    g.globalAlpha = 1;
    if (sin(t * 4) > 0 || lit.work > 0.2) box(lx - 6, ly - 5, 3, 1, "#bffaf0");
    if (lit.work > 0) glow(lx, ly - 8, 21 * lit.work, "#adf5ff", "88");
    if (lit.post > 0) {
      const y = my - 19 - 10 * lit.post;
      box(mx - 7, y, 10, 6, warm);
      line(mx - 7, y, mx - 2, y + 3, wood);
      line(mx - 2, y + 3, mx + 2, y, wood);
    }
    character(fx, fy, t, 0, age);
    const caught = age > 0.42;
    let x = fx + 16,
      y = fy - 6 - (caught ? sin(PI * smooth((age - 0.42) / 0.56)) * 6 : 0);
    box(x - 4, y, 8, 6, "#f89b54");
    box(x - 4, y - 2, 2, 2, "#ffb070");
    box(x + 2, y - 2, 2, 2, "#ffb070");
    box(x - 3, y + 2, 5, 4, "#ffefae");
    if (caught) {
      dot(x - 3, y + 1, ink, 2);
      dot(x + 1, y + 1, ink, 2);
    } else {
      box(x - 3, y + 2, 2, 1, ink);
      box(x + 1, y + 2, 2, 1, ink);
    }
    line(x + 4, y + 4, x + 8, y + 2 + sin(t * 2) * 2, gold, 2);
    if (!weather) {
      for (let i = 0; i < 36; i++) {
        let x = w * (0.03 + ((i * 0.371) % 1)) * 0.98 + sin(t * 0.6 + i) * 5,
          y = h * (0.821 + 0.116 * cos(i * 43)) + sin(t * 0.7 + i) * 5;
        g.globalAlpha = 0.46 + 0.46 * cos(t * 1.5 + i);
        g.drawImage(data.spark, R(x) - 5, R(y) - 5);
      }
      g.globalAlpha = 1;
      let u = t % 16;
      if (u < 1.2) {
        let x = w * (0.87 - 0.19 * u),
          y = h * (0.075 + 0.19 * u);
        for (let k = 0; k < 20; k++) {
          g.globalAlpha = (1 - k / 20) * sin((PI * u) / 1.2);
          dot(x + k, y - k * 0.49, "#ffffe2");
        }
        g.globalAlpha = 1;
      }
      for (let i = 0; i < 4; i++) {
        let x = ((t * 6 + w * 0.32 + i * 10) % (w + 40)) - 20,
          y = h * (0.53 + 0.027 * cos(i * 2)) + 0.6 * sin(t + i),
          v = 1.3 + sin(t * 4 + i) * 0.7;
        line(x - 3, y - v, x, y, "#432249");
        line(x, y, x + 3, y - v, "#432249");
      }
    }
    if (data.flakes.length) {
      const snow = weather === 2,
        rain = weather === 1 || weather === 3;
      g.fillStyle = rain
        ? "#b4cef570"
        : snow
          ? "#fffcf2cc"
          : season === 0
            ? "#ffaecfdd"
            : "#ff975bce";
      for (let i = 0; i < data.flakes.length; i++) {
        const flake = data.flakes[i];
        const y = (flake.y + flake.speed * t) % h;
        const x = (flake.x + sin(t + i) * 4 - y * (rain ? 0.28 : 0.13) + w) % w;
        if (rain) {
          g.fillRect(R(x), R(y), 1, 3);
          g.fillRect(R(x) - 1, R(y) + 3, 1, 2);
        } else g.fillRect(R(x), R(y), flake.size, snow ? flake.size : 1);
      }
      if (rain) {
        for (let i = 0; i < 21; i++) {
          const x = R(w * (0.14 + 0.45 * ((i * 0.371) % 1)));
          const y = lake + 4 + ((i * 31) % R(h * 0.16));
          if (y < data.edge[x] - 4)
            ripple(
              x,
              y,
              (t * (1.4 + (i % 3) * 0.17) + i * 0.32) % 1,
              3 + (i % 4),
              "#c6e1ff",
            );
        }
        const flash = (t + 6) % 17;
        if (weather === 3 && flash < 1)
          box(0, 0, w, h, "rgba(196,195,255," + 0.15 * sin(flash * PI) + ")");
      }
    }
  }
  function mount(c, prefs, events = {}) {
    let catchTimer,
      resizeTimer,
      lastScene,
      b,
      scene,
      transition,
      raf = 0,
      then = 0,
      due = 0,
      frame = 0,
      cast,
      focus,
      hover,
      visible = true,
      alive = true;
    const waves = [];
    const lit = { home: 0, work: 0, post: 0 };
    const root = c.parentElement;
    const fishSpot = root.querySelector("#spot-fish");
    function finishCatch() {
      cast = undefined;
      fishSpot?.removeAttribute("data-fishing");
      events.onCatch?.(false);
    }
    function showCatch() {
      if (!cast || cast.shown) return;
      cast.shown = true;
      events.onCatch?.(true);
      catchTimer = setTimeout(() => {
        finishCatch();
        if (alive && scene) draw();
      }, 2800);
    }
    function draw() {
      const age = cast ? frame - cast.at : -1;
      if (cast && age >= 0.32 && !cast.splash) {
        events.cue?.("splash");
        cast.splash = true;
      }
      if (cast && age >= 0.98 && !cast.shown) {
        events.cue?.("catch");
        showCatch();
      }
      while (waves.length && frame - waves[0].at > 1.55) waves.shift();
      animate(c, b, scene, frame, age, waves, lit);
      if (transition) {
        const progress = smooth((frame - transition.at) / 0.62);
        if (progress < 1) {
          g.globalAlpha = 1 - progress;
          g.drawImage(transition.canvas, 0, 0);
          g.globalAlpha = 1;
        } else transition = undefined;
      }
    }
    function resize(appearanceChanged = false) {
      let W = c.clientWidth,
        H = c.clientHeight;
      if (!W || !H) return;
      const height = H / W > 1 ? 354 : 304;
      const width = R(min(930, max(240, (height * W) / H)));
      const signature = [
        width,
        height,
        prefs.time,
        prefs.season,
        prefs.weather,
        prefs.light && prefs.time !== 3,
      ].join(":");
      if (lastScene === signature) return;
      lastScene = signature;
      // Blend from the frame that was actually visible, including an interrupted
      // blend. Never stretch an old landscape across a new aspect ratio.
      transition = undefined;
      if (
        scene &&
        !appearanceChanged &&
        !prefs.paused &&
        visible &&
        !document.hidden &&
        c.width === width &&
        c.height === height
      ) {
        const snapshot = layer(width, height);
        snapshot.getContext("2d").drawImage(c, 0, 0);
        transition = { canvas: snapshot, at: frame };
      } else if (!appearanceChanged) waves.length = 0;
      if (c.width !== width) c.width = width;
      if (c.height !== height) c.height = height;
      b = layer(width, height);
      scene = build(b, prefs.time, prefs.season, prefs.weather, prefs.light);
      const { w, h, fx, fy, lx, ly, hx, hy, mx, my, scale } = scene;
      const locationData = {
        home: [hx, hy - 43 * scale, 114 * scale, 86 * scale],
        work: [lx, ly - 8, 36, 30],
        post: [mx, my - 16, 24, 31],
        fish: [fx + 3, fy - 13, 34, 30],
      };
      for (let [id, [x, y, a, d]] of Object.entries(locationData)) {
        let el = c.parentElement.querySelector("#spot-" + id);
        if (!el) continue;
        el.style.cssText =
          "left:" +
          (x / w) * 100 +
          "%;top:" +
          (y / h) * 100 +
          "%;width:" +
          (a / w) * 100 +
          "%;height:" +
          (d / h) * 100 +
          "%";
      }
      draw();
      if (prefs.paused) previewFrame(c);
    }
    function tick(t) {
      if (
        !alive ||
        !c.isConnected ||
        !visible ||
        document.hidden ||
        prefs.paused
      )
        return;
      raf = requestAnimationFrame(tick);
      if (!scene || t + 1 < due) return;
      const dt = min(0.08, max(0, (t - then) / 1000));
      then = t;
      const old = frame;
      frame += dt;
      // Carry fractional frame time forward on 60, 90 and 120 Hz displays.
      const interval =
        1000 / (transition || (cast && !cast.shown) || waves.length ? 60 : 30);
      due = due && t - due < interval ? due + interval : t + interval;
      if (scene.weather === 3 && (frame + 6) % 17 < (old + 6) % 17)
        events.cue?.("thunder");
      for (const key in lit) {
        const target = (hover || focus) === key ? 1 : 0;
        lit[key] += (target - lit[key]) * (1 - Math.exp(-dt * 10));
        if (Math.abs(lit[key] - target) < 0.006) lit[key] = target;
      }
      draw();
    }
    function resume() {
      cancelAnimationFrame(raf);
      then = performance.now();
      due = 0;
      if (alive && visible && !document.hidden && !prefs.paused)
        raf = requestAnimationFrame(tick);
    }
    const size = new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      if (!scene) resize();
      else resizeTimer = setTimeout(resize, 90);
    });
    const vis = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      events.view?.(visible);
      resume();
    });
    const controller = new AbortController(),
      options = { signal: controller.signal };
    document.addEventListener("visibilitychange", resume, options);
    for (const key in lit) {
      const element = root.querySelector("#spot-" + key);
      if (!element) continue;
      element.addEventListener(
        "pointerenter",
        () => {
          hover = key;
        },
        options,
      );
      element.addEventListener(
        "pointerleave",
        () => {
          hover = undefined;
        },
        options,
      );
      element.addEventListener(
        "focus",
        () => {
          focus = key;
        },
        options,
      );
      element.addEventListener(
        "blur",
        () => {
          focus = undefined;
        },
        options,
      );
    }
    c.addEventListener(
      "click",
      (e) => {
        if (!scene || prefs.paused || e.button !== 0) return;
        const x = R((e.offsetX * scene.w) / c.clientWidth),
          y = R((e.offsetY * scene.h) / c.clientHeight);
        if (
          x < scene.w * 0.12 ||
          x > scene.w * 0.64 ||
          y < scene.lake + 4 ||
          y > min(scene.edge[x] - 4, scene.fy + 16) ||
          (x > scene.fx - 14 && y > scene.fy - 6)
        )
          return;
        if (waves.length && frame - waves[waves.length - 1].at < 0.12) return;
        if (waves.length >= 5) waves.shift();
        waves.push({ x, y, at: frame });
        events.cue?.("tap", (x / scene.w) * 2 - 1);
      },
      options,
    );
    size.observe(c);
    vis.observe(c);
    resize();
    resume();
    return {
      destroy() {
        alive = false;
        clearTimeout(catchTimer);
        clearTimeout(resizeTimer);
        controller.abort();
        size.disconnect();
        vis.disconnect();
        cancelAnimationFrame(raf);
        events.view?.(false);
      },
      update(next) {
        const stopping = next.paused && !prefs.paused;
        const appearanceChanged = prefs.light !== next.light;
        prefs = next;
        if (stopping) {
          transition = undefined;
          waves.length = 0;
          if (cast) {
            cast.at = frame - 1.5;
            cast.splash = true;
            showCatch();
          }
        }
        resize(appearanceChanged);
        if (stopping && scene) {
          draw();
          previewFrame(c);
        }
        resume();
      },
      catch() {
        if (!scene || (cast && !cast.shown)) return;
        clearTimeout(catchTimer);
        if (cast) finishCatch();
        fishSpot?.setAttribute("data-fishing", "true");
        cast = {
          at: prefs.paused ? frame - 1.5 : frame,
          splash: prefs.paused,
          shown: false,
        };
        if (!prefs.paused) events.cue?.("cast");
        draw();
      },
    };
  }
  // Small hand-drawn vignettes for the journal and map.
  const thumbnails = new Map();
  function cover(c, kind) {
    const cached = thumbnails.get(kind);
    if (cached) {
      c.width = cached.width;
      c.height = cached.height;
      c.getContext("2d").drawImage(cached, 0, 0);
      previewFrame(c);
      return;
    }
    w = c.width = 144;
    h = c.height = 82;
    g = c.getContext("2d");
    rand = roll(88 + kind);
    let palettes = [
      ["#2d224e", "#e9697d", "#feaf73"],
      ["#131731", "#394987", "#72bcc4"],
      ["#2a1d54", "#86579e", "#e5949e"],
      ["#403758", "#aa5161", "#f2bf7a"],
    ];
    box(0, 0, w, h, grad(0, h, palettes[kind % 4]));
    for (let i = 0; i < 80; i++) dot(rand() * 144, rand() * 54, "#fffadb9c");
    ball(36, 29, 10, "#fff4b5");
    glow(36, 29, 23, "#ffc575", "a1");
    for (let i = 0; i < 3; i++)
      for (let x = 0; x < 144; x++)
        box(
          x,
          43 + sin(x * 0.07 + i * 3) * 10 + i * 9 + rand() * 3,
          1,
          60,
          ["#632f6270", "#422c56", "#241937"][i],
        );
    for (let i = 0; i < 28; i++) {
      let x = rand() * w;
      if (x < 27 || x > 108) pine(x, 77, 14 + rand() * 54, ink, "#362147");
    }
    box(0, 70, 144, 12, ink);
    if (kind === 0) {
      house(82, 70, 0.56, 1);
    }
    if (kind === 1 || kind === 5) {
      g.save();
      g.scale(2, 2);
      laptop(37, 34);
      g.restore();
      lamp(25, 60);
    }
    if (kind === 2) {
      character(74, 70, 0);
      lamp(95, 63);
    }
    if (kind === 3) {
      mailbox(72, 70);
      lamp(92, 62);
    }
    if (kind === 4) {
      g.save();
      g.translate(73, 71);
      g.scale(2, 2);
      character(0, 0, 0, 1);
      g.restore();
    }
    if (kind === 8) {
      g.save();
      g.translate(83, 68);
      g.scale(2, 2);
      character(0, 0, 0, 1);
      g.restore();
      box(45, 68, 54, 3, wood);
      laptop(63, 56);
      lamp(103, 58);
    }
    if (kind === 6) {
      for (let i = 0; i < 3; i++) {
        let x = 52 + i * 21,
          y = 54 + (i % 2) * 6;
        ball(x, y, 9, ink);
        ball(x, y, 7, ["#78d9ff", "#ff8556", "#a596f9"][i]);
        box(x - 4, y - 16, 9, 13, ink);
        box(x - 2, y - 14, 5, 11, "#9fcadd");
        dot(x - 4, y, "#fff", 2);
        glow(x, y, 15, "#6fffee", "69");
      }
    }
    if (kind === 7) {
      for (let x = 45; x < 102; x += 6) {
        let l = 17 + rand() * 13;
        box(x, 69 - l, 5, l, x % 4 === 1 ? "#e78749" : "#9869a6");
        box(x, 74 - l, 5, 2, warm);
      }
      box(37, 69, 74, 2, "#dc7941");
      lamp(33, 60);
    }
    // Cache only the eight deterministic icons. Never retain a mounted canvas.
    if (Number.isInteger(kind) && kind >= 0 && kind < 8) {
      const copy = layer(w, h);
      copy.getContext("2d").drawImage(c, 0, 0);
      thumbnails.set(kind, copy);
    }
    previewFrame(c);
  }
  // The editor's script-free iframe displays canvas fallback content.
  function previewFrame(c) {
    if (c.ownerDocument !== document)
      c.style.background =
        "url(" + c.toDataURL() + ") center/100% 100% no-repeat";
  }
  return { mount, cover };
})();
