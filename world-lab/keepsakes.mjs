// Each mark is anchored to the island where the delivery was made. Draw in native
// sprite coordinates so a memory glides in with the coast during later voyages.
export function paintMemory(g, rect, glow, visit, amount, time) {
  const warm = visit.pick === "warm",
    ink = "#201933",
    paper = "#fff1b9";
  const a = warm ? "#ffad4e" : "#75ebe1",
    b = warm ? "#c7463d" : "#386fbc";
  g.save();
  g.globalAlpha = amount;
  function move(x, y) {
    g.translate(x, y + (1 - amount) * 6);
  }
  function star(x, y) {
    glow(x, y, 8, a);
    rect(x - 2, y, 5, 1, paper);
    rect(x, y - 2, 1, 5, paper);
  }
  switch (visit.theme) {
    case "shop":
    case "market": {
      move(visit.theme === "shop" ? 18 : 5, 10);
      rect(-17, -24, 35, 26, ink);
      rect(-16, -23, 33, 22, "#8e4d42");
      rect(-14, -19, 29, 16, "#472640");
      rect(-12, -17, 25, 13, "#f1a457");
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 11; i++)
          rect(-11 + i * 2, -15 + j * 6 + (i % 2), 1.5, 4 - (i % 2), [a, paper, b, "#8c446f"][i % 4]);
        rect(-12, -11 + j * 6, 25, 1, ink);
      }
      rect(-17, -3, 35, 3, "#ffd075");
      rect(-18, 0, 37, 2, "#62363b");
      for (let i = 0; i < 9; i++) {
        const dx = i * 4 - 18;
        rect(dx, -24, 4, 6, i % 2 ? "#fff3c2" : a);
        rect(dx, -20, 4, 5, i % 2 ? "#f3c682" : b);
        rect(dx + 1, -15, 2, 1, i % 2 ? "#eda168" : b);
      }
      rect(-4, -31, 10, 7, ink);
      rect(-3, -30, 3, 5, paper);
      rect(1, -30, 4, 5, paper);
      rect(-17, -26, 34, 2, "#612c3c");
      glow(0, -11, 23, a);
      star(16, -14);
      break;
    }
    case "chapter":
    case "shelf": {
      move(-2, 14);
      rect(-12, -8, 25, 9, ink);
      for (let j = 0; j < 3; j++) {
        rect(-10 + j, -3 - j * 3, 20, 3, [b, "#884055", a][j]);
        rect(-8 + j, -3 - j * 3, 15, 1, paper);
      }
      rect(2, -10, 4, 12, b);
      rect(2, -10, 3, 10, a);
      rect(2, 0, 1, 2, a);
      rect(5, 0, 1, 2, a);
      star(3, -12);
      break;
    }
    case "stars": {
      move(-2, -54);
      const pts = warm
        ? [
            [-29, -5],
            [-20, -18],
            [-8, -12],
            [-15, 1],
            [-29, -5],
            [-15, 1],
            [-6, 7],
            [8, 4],
            [18, 11],
          ]
        : [
            [-31, -16],
            [-13, -7],
            [-5, 0],
            [6, -3],
            [17, -19],
            [25, -16],
            [17, -19],
            [5, -5],
            [1, -18],
            [-12, -22],
            [-18, -16],
          ];
      g.strokeStyle = a;
      g.lineWidth = 0.55;
      g.beginPath();
      for (const [x, y] of pts) g.lineTo(x, y);
      g.stroke();
      for (const [x, y] of pts) star(x, y);
      break;
    }
    case "press": {
      move(11, -4);
      rect(-1, -26, 3, 30, ink);
      rect(0, -26, 1, 30, "#edaf75");
      rect(-2, -26, 13, 2, ink);
      rect(5, -25, 2, 5, ink);
      rect(1, -21, 10, 13, ink);
      rect(2, -20, 8, 10, b);
      rect(3, -19, 6, 8, a);
      rect(5, -18, 2, 6, paper);
      glow(6, -15, 19 + Math.sin(time) * 2, a);
      star(6, -15);
      break;
    }
    case "garden": {
      move(0, 11);
      for (let i = 0; i < 13; i++) {
        const x = -33 + i * 5,
          y = Math.floor(Math.sin(i * 2) * 2);
        rect(x, y - 4, 1, 6, "#1a674e");
        rect(x + 1, y - 1, 2, 1, "#9ce376");
        rect(x - 2, y - 6, 5, 3, b);
        rect(x - 1, y - 7, 3, 5, a);
        rect(x, y - 5, 1, 1, paper);
      }
      break;
    }
    case "mail": {
      move(-13, 10);
      rect(-1, -14, 3, 15, ink);
      rect(0, -14, 1, 15, "#f0b467");
      rect(-7, -21, 16, 12, ink);
      rect(-6, -20, 14, 10, b);
      rect(-5, -18, 11, 2, ink);
      rect(-4, -16, 9, 5, "#ffedc7");
      rect(-1, -15, 3, 2, b);
      rect(7, -25, 1, 8, ink);
      rect(8, -25, 6, 4, a);
      star(9, -25);
      break;
    }
    case "photo": {
      move(2, 10);
      rect(-12, -19, 25, 19, ink);
      rect(-11, -18, 23, 17, a);
      rect(-9, -16, 19, 13, "#553d78");
      for (let i = 0; i < 10; i++) rect(-9 + i, -4 - i, 19 - i * 1.9, 1, "#31575f");
      rect(3, -14, 4, 4, paper);
      rect(-9, -7, 19, 4, b);
      star(-10, -18);
      break;
    }
  }
  g.restore();
}
