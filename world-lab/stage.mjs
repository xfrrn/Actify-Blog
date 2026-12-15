import { sprite, lake, skiff, scenery, postalBoat } from "./art.mjs";
import { itinerary } from "../src/lib/world/engine.ts";
import { paintMemory } from "./keepsakes.mjs";

const clamp = (n) => Math.max(0, Math.min(n, 1));
const ease = (n) => {
  const t = clamp(n);
  return t * t * t * (10 + t * (6 * t - 15));
};
const mix = (a, b, t) => a + (b - a) * t;

// A single camera travels with the ferryman. No map controls, destination pickers
// or event handlers on the scenery. Only a successful story action starts a shot.
export function makeStage(canvas, onMotion) {
  const g = canvas.getContext("2d", { alpha: false });
  const boat = skiff(),
    ferry = postalBoat(),
    sprites = new Map();
  const system = matchMedia("(prefers-reduced-motion: reduce)");
  let quiet = system.matches,
    active = false,
    world,
    story,
    view,
    cut,
    sky,
    trees,
    frame = 0;
  let width,
    height,
    scale,
    baseline,
    clock = 0,
    last = 0,
    resizeTimer;
  const rect = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  function glow(x, y, r, color) {
    const l = g.createRadialGradient(x, y, 0, x, y, r);
    l.addColorStop(0, color + "af");
    l.addColorStop(1, color + "00");
    g.fillStyle = l;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function resize() {
    if (!active) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = false;
    const available = Math.max(
      245,
      height - (width < 620 ? Math.min(height * 0.48, 314) : height <= 720 ? 255 : 310),
    );
    scale = Math.min(width / (width < 640 ? 172 : 226), (available - 76) / 111, 6);
    baseline = 76 + (available - 76) * 0.69;
    const w = Math.round(width / 2.5),
      h = Math.round(height / 2.5);
    sky = lake(w, h, false, false, {
      horizon: Math.round((76 + (available - 76) * 0.42) / 2.5),
      seed: story.seed,
    });
    trees = scenery(w, h, story.seed);
    draw();
  }
  function imageFor(key) {
    if (!sprites.has(key))
      sprites.set(
        key,
        sprite(
          world.islands.find((i) => i.key === key),
          true,
        ),
      );
    return sprites.get(key);
  }
  function background(distance) {
    const shift = width * 0.055 * (Math.cos(distance * 0.56) - 1);
    g.drawImage(sky, shift, 0, width * 1.12, height);
    for (let n = 1; n <= 115; n++) {
      const x = n * 0.618 - distance * (0.18 + (n % 4) * 0.087);
      const t = x - Math.floor(x);
      const y = baseline * 0.77 + ((n * 0.735) % 1) * (height - baseline * 0.77);
      g.globalAlpha = 0.16 + 0.15 * Math.sin(clock * 1.6 + n * 2.7);
      rect(t * width + Math.sin(n + clock) * 3, y, 3 + (n % 9), 2, n % 6 ? "#afe2ff" : "#ffd896");
    }
    for (let n = 0; n < 26; n++) {
      const x = width * ((n * 0.7921 + 0.11) % 1),
        y = baseline * (0.09 + ((n * 0.588) % 1) * 0.32);
      g.globalAlpha = 0.45 + 0.4 * Math.sin(clock + n * 2.7);
      rect(x, y, 2, 2, "#fff5da");
    }
    g.globalAlpha = 1;
  }
  function person(x, y, c, book = false) {
    rect(x - 3, y - 7, 7, 8, "#1b1730");
    rect(x - 2, y - 6, 5, 4, c);
    rect(x - 4, y - 13, 9, 7, "#21162f");
    rect(x - 3, y - 11, 6, 4, "#ffbf8e");
    rect(x - 2, y - 10, 1, 2, "#35233e");
    rect(x + 1, y - 10, 1, 2, "#35233e");
    rect(x - 4, y - 13, 8, 2, c);
    rect(x - 2, y - 15, 5, 2, c);
    if (book) {
      rect(x - 4, y - 6, 9, 4, "#fff4be");
      rect(x, y - 6, 1, 4, "#b46f48");
    }
  }
  function harbor(progress) {
    const t = ease(progress);
    // The lighthouse starts dark. The beam follows the incoming mail boat.
    const x = mix(Math.min(73, (width * 0.385) / scale), 44, t),
      y = mix(5, 25, t);
    if (progress > 0) {
      g.save();
      g.globalAlpha = ease(progress * 4);
      g.translate(-6, -50);
      g.rotate(Math.atan2(y + 37, x + 6) + Math.sin(clock * 0.7) * 0.038);
      const l = g.createLinearGradient(0, 0, 107, 0);
      l.addColorStop(0, "#fff6b6df");
      l.addColorStop(1, "#ffea9700");
      g.fillStyle = l;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(107, -17);
      g.lineTo(107, 17);
      g.fill();
      g.restore();
      g.save();
      g.globalAlpha = ease(progress * 4);
      glow(-6, -50, 27, "#ffbc56");
      rect(-10, -54, 9, 8, "#fff8bf");
      rect(-7, -56, 2, 13, "#ffffff");
      g.restore();
    }
    g.save();
    g.translate(x, y + Math.sin(clock * 1.93) * 0.57);
    g.scale(0.48 + 0.33 * t, 0.48 + 0.33 * t);
    g.drawImage(ferry, -30, -34);
    for (let j = 0; j < 6; j++)
      rect(-19 + Math.sin(clock + j * 4) * 7, 2 + j * 1.5, 30 - j * 3, 1, "#efb3746b");
    g.restore();
    // Low ribbons of mist lift when the boat finds the berth.
    for (let n = 0; n < 27; n++) {
      g.globalAlpha = (1 - t) * (0.05 + (n % 4) * 0.029);
      rect(
        43 + Math.cos(clock * 0.31 + n * 4) * 20,
        -17 + ((n * 7) % 33),
        9 + (n % 8) * 3,
        1 + (n % 3),
        "#e6f2ff",
      );
    }
    g.globalAlpha = 1;
    person(-25, 6, "#bd493d");
  }
  function library(progress) {
    person(-18, 8, "#40907c");
    if (!progress) return;
    g.save();
    g.globalAlpha = ease(progress);
    g.translate(20, 9 + 5 * (1 - ease(progress)));
    rect(-10, -20, 22, 21, "#311d2d");
    rect(-9, -19, 20, 2, "#d87b4e");
    rect(-11, -21, 24, 2, "#ffcd83");
    for (let j = 0; j < 2; j++) {
      for (let n = 0; n < 8; n++)
        rect(
          n * 2 - 7,
          -15 + j * 8 + (n % 2),
          1.5,
          6 - (n % 2),
          ["#8cebd2", "#ea6754", "#ffd894", "#9ca6ff"][n % 4],
        );
      rect(-9, -9 + j * 8, 20, 1, "#fcaa60");
    }
    glow(0, -13, 19, "#ffa762");
    g.restore();
  }
  function party(decor, progress) {
    if (!decor) {
      person(-19, 9, "#e57791", true);
      person(20, 8, "#699ac5");
      return;
    }
    for (let j = 0; j < 9; j++) {
      const u = ease(progress * 1.8 - j * 0.1),
        x = (j - 4) * 9;
      const strand = decor === "lantern";
      const y = strand ? -22 + Math.cos(j * 0.78 - 3.12) * 5 : 9 + Math.sin(j * 3.82 + clock * 0.4) * 3;
      g.save();
      g.globalAlpha = u;
      if (strand) {
        rect(x, y - 10, 1, 9, "#773743");
        glow(x, y, 14, "#ffa435");
        rect(x - 2, y - 3, 5, 6, "#ff8045");
        rect(x - 1, y - 2, 3, 4, "#fff5ad");
      } else {
        glow(x, y - 1, 14, "#43ffcb");
        rect(x - 2, y - 4, 5, 6, "#48bbbc");
        rect(x - 1, y - 3, 3, 4, "#c4ffe1");
        rect(x + Math.cos(j + clock) * 4, y - 10 + Math.sin(clock + j * 2) * 5, 1.2, 1.2, "#baffe8");
      }
      g.restore();
    }
    person(-19, 9, "#e57791", true);
    person(20, 8, "#699ac5", true);
    if (progress > 0.5) person(6, 11, "#b183df", true);
  }
  function island(state, x, z, progress = 1) {
    const key = state.island;
    if (state.moment?.crossing || x < -86 * z || x > width + 86 * z) return;
    g.save();
    g.translate(x, baseline);
    g.scale(z, z);
    g.drawImage(imageFor(key), -76, -104);
    if (key === story.harbor) harbor(state.lit ? (view.lit ? 1 : progress) : 0);
    if (key === story.library) library(state.shelf ? (view.shelf ? 1 : progress) : 0);
    if (key === story.garden) party(state.decor, view.decor ? 1 : progress);
    if (key === "home" && state.festival) {
      person(-14, 8, "#e57791", true);
      if (state.shelf) person(-2, 12, "#40907c", true);
      if (state.lit) person(14, 6, "#bd493d");
      if (state.visits?.some((v) => v.theme === "press")) person(26, 9, "#6595da");
    }
    const latest = state.visits?.findLast((v) => v.island === key);
    const shop = state.visits?.find((v) => v.island === key && v.theme === "shop");
    for (const visit of new Set([shop, latest])) {
      if (!visit) continue;
      const building = state.visits.length > (view.visits?.length || 0) && visit === latest;
      paintMemory(g, rect, glow, visit, building ? progress : 1, clock);
    }
    if (key === "home" || key === "indie") {
      for (let j = 0; j < 8; j++) {
        let u = (j + clock * 1.78) % 8;
        rect(
          (key === "home" ? 17 : 7) + u + Math.sin(u) * 2,
          (key === "home" ? -53 : -38) - u * 2,
          2 + u * 0.5,
          2 + u * 0.35,
          "rgba(255,207,171," + (0.3 - u * 0.035) + ")",
        );
      }
    }
    for (let j = 0; j < 16; j++) {
      const dx = Math.sin(j * 7.34) * 51 + Math.sin(j + clock) * 2,
        dy = Math.cos(j * 4.23) * 13 + 4 * Math.cos(clock + j);
      g.globalAlpha = 0.53 + 0.45 * Math.cos(j * 6.75 + clock * 1.74);
      rect(dx, dy, 1, 1, "#ffe49b");
    }
    g.restore();
  }
  function player(speed, carry, atSea, encounter, cover) {
    const z = scale * mix(0.66, 1.09, atSea);
    const x = width * 0.5 + mix(-41 + speed * 37, encounter === "ducks" ? -30 : 0, atSea) * scale;
    const y = baseline + mix(27, 9, atSea) * scale + Math.sin(clock * 2.2) * z * 0.65;
    g.save();
    g.translate(x, y);
    g.scale(z, z);
    for (let n = 0; n < 19; n++) {
      const age = (n * 0.62 + clock * 1.1) % 1;
      g.globalAlpha = (1 - age) * (0.25 + 0.6 * speed);
      rect(-19 - age * (18 + 84 * speed), age * 7 * Math.sin(4 * n), 3 + (n % 6), 1, "#caedff");
    }
    g.globalAlpha = 1;
    g.rotate(Math.sin(clock * 2.2) * 0.028 - 0.055 * speed);
    g.drawImage(boat, -32, -37);
    if (carry) {
      g.save();
      g.globalAlpha = carry;
      g.translate(0, (carry - 1) * 7);
      if (view.moment.id === "bound" || view.moment.id === "invite") {
        rect(-1, -13, 11, 6, "#8e3540");
        rect(0, -12, 9, 3, "#ffe9b8");
        rect(6, -12, 2, 5, "#72cbbe");
      } else {
        rect(0, -16, 10, 9, "#612e32");
        rect(1, -15, 8, 7, "#e8a452");
        rect(4, -15, 2, 7, "#ffd492");
      }
      if (cover) {
        rect(-1, -17, 12 * cover, 8, "#23658a");
        rect(-1, -17, 12 * cover, 4, "#86e5dd");
        rect(-1, -14, 12 * cover, 2, "#56b4c7");
        rect(3, -17, 2, cover * 9, "#fff0aa");
      }
      g.restore();
    }
    glow(-21, -17, 9, "#ffab44");
    g.restore();
  }
  function shower(amount) {
    if (!amount) return;
    g.save();
    g.globalAlpha = amount;
    rect(0, 0, width, height, "#343a6670");
    for (let n = 0; n < Math.min(370, width * 0.42); n++) {
      const t = (clock * (0.72 + 0.13 * (n % 4)) + n * 0.717) % 1;
      const x = (width + 70) * ((n * 0.61803) % 1) - 70 * t;
      const y = t * height;
      rect(x, y, 2, 6 + (n % 7), "#c9ecff70");
      rect(x - 1, y + 6 + (n % 7), 2, 4, "#9ccffc63");
      if (n % 5 === 0) {
        const surface = baseline + (((n * 0.207) % 1) - 0.2) * 100 * scale;
        rect(x - t * 10, surface, t * 20, 1.5, "#baecff70");
      }
    }
    g.restore();
  }
  function ducklings(amount, rescue) {
    g.save();
    g.translate(width * 0.5 + (1 - amount) * width * 0.55, baseline);
    g.scale(scale, scale);
    g.globalAlpha = amount;
    for (let j = 0; j < 4; j++) {
      const mom = j === 0,
        lag = j === 3 ? (1 - rescue) * 20 : 0;
      const x = 57 - j * 13 - lag + Math.sin(clock * 1.6 + j) * 0.7;
      const y = -5 + j * 4 + lag * 0.52 + Math.cos(clock * 3 + j) * 0.55;
      g.save();
      g.translate(x, y);
      if (!mom) g.scale(0.65, 0.65);
      const plumage = mom ? "#fff5d5" : "#ffd25c";
      rect(-10, 1, 17, 1, "#a3e1f8");
      rect(-13, 3, 9, 1, "#93b9ff80");
      rect(-8, -7, 14, 7, "#271d3d");
      rect(0, -14, 8, 12, "#271d3d");
      rect(-7, -6, 12, 5, plumage);
      rect(-8, -7, 4, 3, plumage);
      rect(1, -13, 6, 10, plumage);
      rect(-5, -5, 6, 3, mom ? "#ffc37c" : "#fa9036");
      rect(5, -11, 1, 2, "#231e30");
      rect(7, -9, 4, 2, "#ff843b");
      rect(-6, 5, 10, 1, "#ffd89560");
      g.restore();
    }
    g.restore();
  }
  function paperBoat(amount, lift) {
    g.save();
    g.globalAlpha = amount;
    g.translate(
      width * 0.5 + mix(36, -2, lift) * scale,
      baseline + (10 + Math.sin(clock * 3) - lift * 16) * scale,
    );
    g.scale(scale, scale);
    g.rotate(Math.sin(clock * 1.4) * 0.09);
    glow(0, -2, 15, "#febb51");
    if (lift < 0.5) {
      rect(-11, 1, 18, 1, "#f9b77a");
      rect(-8, 4, 10, 1, "#f8b96a77");
    }
    for (let i = 0; i < 6; i++) rect(-9 + i, -6 + i, 19 - 2 * i, 1, i > 3 ? "#f99e60" : "#ffecb8");
    for (let i = 0; i < 7; i++) rect(-i, -12 + i, 1 + i * 2, 1, "#ffcb77");
    rect(1, -10, 3, 6, "#bf5653");
    rect(2, -12, 2, 2, "#86f7e3");
    g.restore();
  }
  function meteorShower(amount, still) {
    g.save();
    for (let i = 0; i < 6; i++) {
      const progress = (i * 0.68 + clock * 0.24) % 1;
      const x = width * (0.21 + i * 0.14 - 0.16 * progress);
      const y = baseline * (0.12 + 0.31 * progress + i * 0.018);
      const brightness = amount * Math.sin(progress * Math.PI);
      g.globalAlpha = brightness;
      glow(x, y, 14, "#c5fcff");
      rect(x - 4, y, 10, 2, "#fffdda");
      rect(x, y - 4, 2, 10, "#fffdda");
      for (let j = 0; j < 19; j++) {
        const dx = x + j * 3,
          dy = y - j * 2;
        g.globalAlpha = brightness * (1 - j / 19);
        rect(dx, dy, 4, 2, i % 2 ? "#fff0bb" : "#a4e8fb");
        g.globalAlpha *= 0.45 + still * 0.4;
        rect(
          dx + Math.sin(j * 2 + clock * 4) * (1 - still) * 13,
          baseline * 1.41 - dy * 0.78,
          5,
          2,
          "#fbe6ae",
        );
      }
    }
    g.restore();
  }
  // Lanterns follow the camera, progressively lighting the water on the
  // final approach. Their colors come from the reader's actual decisions.
  function homeLights(state, intensity) {
    if (intensity <= 0) return;
    const visits = state.visits || [];
    const shop = visits.find((v) => v.theme === "shop");
    const count = Math.min(27, Math.floor(width / 30) + 4);
    g.save();
    for (let n = 0; n < count; n++) {
      const side = n % 2 ? 1 : -1;
      const row = Math.floor(n / 2);
      const depth = (row + 0.4) / (count * 0.5);
      const sway = Math.sin(clock * 0.48 + row * 1.73 + side);
      const spread = 0.19 + ((row * 7 + side + 2) % 11) * 0.021 + Math.sin(row * 0.92) * 0.038;
      const x = width * (0.5 + spread * side) + (sway - 12 * (1 - intensity)) * scale;
      const y =
        baseline * (0.73 + depth * 0.64) +
        scale * (Math.sin(clock * 2 + n) * 0.6 + Math.cos(row * 9 + side) * 3);
      const unit = scale * (0.18 + depth * 0.68);
      const v = n === count - 1 && shop ? shop : visits[n % Math.max(1, visits.length)];
      const cool = n % 4 === 0 || !v ? state.decor === "firefly" : v.pick === "cool";
      const color = cool ? "#54e7ff" : "#ff9847";
      const bright = cool ? "#c8fffc" : "#fff2a8";
      const visible = ease(intensity * 1.95 - depth * 0.95);
      if (!visible) continue;
      g.save();
      g.translate(x, y);
      g.scale(unit, unit);
      g.globalAlpha = visible;
      glow(0, -5, 20 + Math.sin(clock * 3 + n) * 1.8, color);
      rect(-6, -2, 13, 2, "#7d4051");
      rect(-5, 0, 11, 1, "#e9a265");
      rect(-3, -9, 7, 7, color);
      rect(-2, -8, 5, 5, bright);
      rect(-1, -7, 3, 3, "#ffffff");
      rect(-3, -10, 7, 1, "#913d52");
      rect(0, -12, 1, 2, bright);
      for (let i = 0; i < 7; i++) {
        g.globalAlpha = visible * (0.76 - 0.1 * i);
        rect(
          Math.sin(i * 1.17 + clock * 2 + n) * 3 - 5,
          2 + i * 2,
          10 - (i % 3) * 2,
          1,
          i % 2 ? color : bright,
        );
      }
      g.restore();
    }
    g.restore();
  }
  function draw() {
    if (!sky || !view || !active) return;
    const u = cut ? clamp((clock - cut.start) / cut.duration) : 0;
    // Hold the camera on the action before the skiff gains speed again.
    const leaving = view.moment?.crossing,
      entering = cut?.to.moment?.crossing;
    const encounter = leaving || entering;
    const resolution = leaving ? ease(u / 0.36) : 0;
    const t = ease(u),
      travel = cut?.travel ? (leaving ? ease((u - 0.32) / 0.68) : t) : 0;
    const atSea = leaving ? 1 - travel : entering ? travel : 0;
    const speed = Math.sin(travel * Math.PI);
    background(cut ? mix(view.distance, cut.to.distance, travel) : view.distance);
    const mid = width * (width < 620 ? 0.49 : 0.52);
    if (cut?.travel) {
      const span = encounter ? width * 0.55 + scale * 92 : width + scale * 172;
      island(view, mid - travel * span, scale);
      island(cut.to, mid + (1 - travel) * span, scale);
    } else island(cut?.to || view, mid, scale * (1 + 0.025 * Math.sin(t * Math.PI)), cut ? t : 1);
    if (view.island === "home" && view.festival) homeLights(view, 1 - travel);
    else if (cut?.to.island === "home" && cut.to.festival) homeLights(cut.to, ease((u - 0.34) / 0.66));
    const pickup =
      cut?.travel && ["docked", "bound", "parcel", "delivery", "invite"].includes(view.moment?.id);
    const loaded = leaving ? 1 : pickup ? ease(u * 5) : 0;
    const unloading = cut?.travel && !entering ? ease((u - 0.82) / 0.18) : 0;
    if (encounter === "meteor") meteorShower(atSea, resolution);
    const cargo = encounter === "paper" || encounter === "meteor" ? 0 : loaded * (1 - unloading);
    player(speed, cargo, atSea, encounter, leaving === "rain" ? resolution : 0);
    if (encounter === "paper") paperBoat(atSea, resolution);
    if (encounter === "ducks") ducklings(atSea, resolution);
    if (encounter === "rain") shower(atSea);
    const shift = width * (0.05 * speed + (width < 620 ? 0.162 : 0.012));
    g.drawImage(trees, -shift, 0, width + shift * 2, height);
  }
  function finish() {
    const done = cut.done;
    view = cut.to;
    cut = null;
    draw();
    done();
  }
  function tick(ts) {
    frame = 0;
    if (!active || quiet || document.hidden) return;
    if (ts - last >= (cut ? 15 : 32)) {
      clock += Math.min((ts - last) / 1000, 0.067);
      last = ts;
      if (cut && clock - cut.start >= cut.duration) finish();
      else draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function resume() {
    cancelAnimationFrame(frame);
    if (!active || document.hidden) return;
    if (quiet) {
      if (cut) finish();
      else draw();
    } else {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function motion(value) {
    quiet = value;
    onMotion(quiet);
    resume();
  }
  const cleanup = new AbortController();
  const { signal } = cleanup;
  window.addEventListener(
    "resize",
    () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 55);
    },
    { signal },
  );
  document.addEventListener("visibilitychange", resume, { signal });
  system.addEventListener("change", () => motion(system.matches), { signal });
  return {
    open(model, scenario, state) {
      world = model;
      story = scenario;
      view = state;
      active = true;
      cut = null;
      sprites.clear();
      onMotion(quiet);
      resize();
      resume();
    },
    move(to, done) {
      if (cut || !active) return;
      imageFor(to.island);
      const travel = to.distance !== view.distance;
      const legs = to.island !== view.island ? itinerary(world, view.island, to.island).length - 1 : 0;
      const duration =
        to.moment?.key === "festival"
          ? 3.8
          : to.moment?.crossing
            ? 1.85
            : view.moment?.crossing
              ? 2.85
              : travel
                ? Math.min(3.9, 2.05 + legs * 0.39)
                : to.moment?.id === "docked"
                  ? 2.35
                  : (to.visits?.length || 0) > (view.visits?.length || 0) || (to.decor && !view.decor)
                    ? 1.4
                    : 0.55;
      cut = { start: clock, to, travel, done, duration };
      if (quiet) finish();
    },
    toggle() {
      motion(!quiet);
    },
    close() {
      active = false;
      cut = null;
      cancelAnimationFrame(frame);
      clearTimeout(resizeTimer);
    },
    destroy() {
      this.close();
      cleanup.abort();
      sprites.clear();
    },
  };
}
