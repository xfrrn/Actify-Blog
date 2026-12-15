import { berth, chart, distance, routeKey } from "../src/lib/world/navigation.ts";
import { itinerary } from "../src/lib/world/engine.ts";
import { sprite, lake, boatImage, marker } from "./art.mjs";

const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(n, hi));
const mix = (a, b, u) => a + (b - a) * u;
const smooth = (t) => t * t * (3 - 2 * t);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const PI = Math.PI;

export function createMap(container, select, arrive) {
  const canvas = container.querySelector("canvas"),
    g = canvas.getContext("2d"),
    pins = container.querySelector("#pins");
  const boat = boatImage(),
    images = new Map(),
    labels = new Map();
  let world,
    sites,
    routes,
    chosen = "home",
    port = "home",
    journey,
    sky = [],
    base,
    width,
    height;
  let clock = 2,
    frame = 0,
    last = 0,
    visible = true,
    paused = still.matches,
    day = 0,
    sun = 0;
  let pulse = -10,
    light = -10,
    beacon = "",
    camera,
    tween,
    fitAll = false,
    dragged = false,
    waitResize;
  let wake = [],
    lastTrail = 0,
    follow = false,
    zoomOnArrival = false;
  let batch = [],
    bakeFrame = 0;
  let marked = "";
  const active = new Map();
  const screen = (p) => ({
    x: width / 2 + (p.x - camera.x) * camera.k,
    y: height / 2 + (p.y - camera.y) * camera.k,
  });
  const local = (x, y) => ({
    x: camera.x + (x - width / 2) / camera.k,
    y: camera.y + (y - height / 2) / camera.k,
  });
  const nowReduced = () => paused;
  function to(cam, instant = false) {
    follow = false;
    const bounds = world.islands;
    cam.k = clamp(cam.k, Math.min(0.025, base * 0.28), Math.max(1.6, base * 3));
    cam.x = clamp(
      cam.x,
      Math.min(...bounds.map((i) => i.x)) - 60,
      Math.max(...bounds.map((i) => i.x)) + 60,
    );
    cam.y = clamp(
      cam.y,
      Math.min(...bounds.map((i) => i.y)) - 50,
      Math.max(...bounds.map((i) => i.y)) + 110,
    );
    if (!camera || instant || nowReduced()) {
      camera = cam;
      tween = null;
    } else tween = { from: camera, to: cam, start: clock };
    render();
  }
  function overview(instant = false) {
    fitAll = true;
    const xs = world.islands.map((i) => i.x),
      ys = world.islands.map((i) => i.y);
    if (world.islands.length === 1) {
      to({ x: 510, y: 390, k: Math.min(width / 310, height / 290, 1.8) }, instant);
      return;
    }
    if (world.islands.some((i) => i.page)) {
      const north = Math.min(...ys),
        south = Math.max(...ys),
        west = Math.min(...xs),
        east = Math.max(...xs);
      const top = height * 0.24,
        bottom = Math.min(83, height * 0.18);
      const k = Math.min(
        (width - 45) / (east - west + 230),
        (height - top - bottom) / (south - north + 60),
      );
      to({ x: (west + east) / 2, y: (north + south) / 2 + (bottom - top) / 2 / k, k }, instant);
      return;
    }
    const x0 = Math.min(0, ...xs.map((x) => x - 124)),
      x1 = Math.max(1060, ...xs.map((x) => x + 124));
    const y0 = Math.min(0, ...ys.map((y) => y - 190)),
      y1 = Math.max(780, ...ys.map((y) => y + 160));
    const k = Math.min(width / (x1 - x0), height / (y1 - y0));
    to({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, k }, instant);
  }
  function center(key, instant = false, zoom = false) {
    fitAll = false;
    const at = sites.get(key);
    const k = zoom ? Math.max(base, 0.82, camera?.k || 0) : base;
    to({ x: at.x, y: at.y - 23, k }, instant);
  }
  function resize() {
    const b = container.getBoundingClientRect();
    if (!b.width || !b.height) return;
    width = Math.round(b.width);
    height = Math.round(b.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = false;
    base = Math.max(0.62, Math.min(width / 1060, height / 780));
    const W = Math.round(width * 0.53),
      H = Math.round(height * 0.53);
    sky = [lake(W, H), lake(W, H, true)];
    if (world) {
      if (fitAll) overview(true);
      else center(chosen, true);
    }
  }
  // Large jumps can replace dozens of sprites. Start with the selected island,
  // then paint the remaining shores within a small budget on subsequent frames.
  function bake(i) {
    const tex = images.get(i.key);
    tex.sprite = sprite(i);
    tex.start = tex.flash ? clock : -10;
  }
  function bakeNext() {
    const until = performance.now() + 5;
    do {
      bake(batch.shift());
    } while (batch.length && performance.now() < until);
    if (batch.length) bakeFrame = requestAnimationFrame(bakeNext);
    if (nowReduced()) render();
  }
  function update(data, focus, opts = {}) {
    const paths = chart(data);
    cancelAnimationFrame(bakeFrame);
    batch = [];
    routes = paths;
    world = data;
    sites = new Map(world.islands.map((i) => [i.key, i]));
    chosen = sites.has(focus) ? focus : "home";
    port = opts.move ? chosen : sites.has(port) ? port : "home";
    journey = null;
    wake = [];
    follow = false;
    for (const [key, b] of labels) {
      if (!sites.has(key)) {
        b.remove();
        labels.delete(key);
        images.delete(key);
      }
    }
    for (const i of data.islands) {
      const key = i.key,
        sign = JSON.stringify([i.style, i.items.map((e) => [e.index, e.kind, e.ability, e.status])]);
      if (images.get(key)?.sign !== sign) {
        images.set(key, {
          sign,
          old: opts.flash ? images.get(key)?.sprite : null,
          sprite: null,
          flash: opts.flash,
        });
      }
      if (!images.get(key).sprite) {
        if (key === chosen || data.islands.length <= 7) bake(i);
        else batch.push(i);
      }
      if (!labels.has(key)) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "pin";
        b.dataset.key = key;
        b.innerHTML = "<span></span><small></small>";
        b.addEventListener("click", () => select(key));
        b.addEventListener("focus", () => {
          if (b.matches(":focus-visible")) center(key, false, true);
        });
        pins.append(b);
        labels.set(key, b);
      }
      const button = labels.get(key);
      button.firstChild.textContent = i.name;
      button.lastChild.textContent = i.items.length || "";
      button.title = i.name + " · " + (i.items.length ? i.items.length + " 条内容" : "起点");
      button.setAttribute(
        "aria-label",
        i.name + "，" + (i.items.length ? i.items.length + " 条内容" : "起点"),
      );
      button.setAttribute("aria-pressed", String(key === chosen));
    }
    if (batch.length) bakeFrame = requestAnimationFrame(bakeNext);
    canvas.setAttribute(
      "aria-label",
      "可探索的湖泊。" + data.islands.length + " 座岛屿，" + routes.size + " 条航线。",
    );
    if (opts.flash) pulse = clock;
    if (!camera || opts.reset) overview(!camera || nowReduced());
    else if (opts.flash && fitAll && !world.islands.some((i) => i.page)) overview();
    else if (opts.flash) {
      const p = screen(sites.get(chosen));
      if (p.x < 108 || p.x > width - 108 || p.y < 155 || p.y > height - 105 || camera.k < 0.48)
        center(chosen, false, true);
    }
    render();
  }
  function go(key, zoom = false) {
    if (!sites.has(key)) return;
    chosen = key;
    for (const [k, b] of labels) b.setAttribute("aria-pressed", String(k === key));
    const p = screen(sites.get(key));
    const tiny = camera.k < 0.29 || (camera.k < 0.46 && world.islands.length > 7);
    zoomOnArrival = zoom || tiny;
    follow = zoomOnArrival || p.x < 44 || p.x > width - 44 || p.y < 87 || p.y > height - 67;
    if (follow) tween = null;
    if (!journey) depart();
    render();
  }
  function dock() {
    port = chosen;
    journey = null;
    if (follow) center(port, false, zoomOnArrival);
    follow = false;
    arrive(port);
  }
  function depart() {
    if (port === chosen || nowReduced()) {
      dock();
      return;
    }
    const path = itinerary(world, port, chosen);
    if (path.length < 2) return;
    const next = path[1],
      track = [...routes.get(routeKey(port, next))];
    if (port > next) track.reverse();
    let size = 0;
    const knots = track.map((p, i) => {
      if (i) size += distance(p, track[i - 1]);
      return { ...p, d: size };
    });
    journey = { next, knots, size, duration: clamp(size * 0.0027 + 0.52, 0.85, 2.35), start: clock };
  }
  function boatPoint() {
    if (!journey) return { ...berth(sites.get(port)), v: 0 };
    const { start, duration, size, knots } = journey;
    const u = clamp((clock - start) / duration),
      d = size * smooth(u);
    const idx = Math.max(
      1,
      knots.findIndex((p) => p.d >= d),
    );
    const a = knots[idx - 1],
      b = knots[idx];
    const f = (d - a.d) / (b.d - a.d || 1);
    return { x: mix(a.x, b.x, f), y: mix(a.y, b.y, f), v: 4 * u * (1 - u) };
  }
  function halo(x, y, r, color) {
    const light = g.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, color + "7f");
    light.addColorStop(1, color + "00");
    g.fillStyle = light;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function backdrop() {
    // Pan towards the southern shore and let the northern skyline leave the frame.
    // Extend the water under the bottom edge rather than drawing land in the sky.
    const edge = height * 0.205;
    let shore = edge;
    for (const i of world.islands) shore = Math.min(shore, screen(i).y - 26 * camera.k);
    const lift = Math.round(clamp(edge - shore, 0, edge + height * 0.09));
    const layer = (img) => g.drawImage(img, 0, -lift, width, Math.ceil(height * 1.3));
    if (day < 1) layer(sky[0]);
    if (day > 0) {
      g.globalAlpha = day;
      layer(sky[1]);
      g.globalAlpha = 1;
    }
    for (let j = 0; j < 174; j++) {
      const x = ((j * 0.618) % 1) * width + Math.sin(clock + j) * 3,
        y = (0.215 + 0.77 * ((j * 0.7353) % 1)) * height;
      g.fillStyle = "rgba(138,202,243," + (0.17 + 0.15 * Math.cos(clock * 1.4 + j)) + ")";
      g.fillRect(x, y, 3 + (j % 8), 1);
    }
    for (let j = 0; j < 5 && lift < height * 0.14; j++) {
      let x = ((clock * 7 + j * 17 + width * 0.18) % (width + 105)) - 50;
      let y = height * (0.142 + Math.sin(j * 1.616) * 0.012) - lift,
        z = 1.8 + Math.sin(clock * 3 + j) * 1.2;
      g.beginPath();
      g.moveTo(x - 4, y - z);
      g.lineTo(x, y);
      g.lineTo(x + 4, y - z);
      g.strokeStyle = "#422747";
      g.lineWidth = 1.6;
      g.stroke();
    }
  }
  function channels() {
    g.save();
    g.lineCap = "round";
    for (const { a, b, links } of world.lanes) {
      const track = routes.get(routeKey(a, b));
      const special = links.some((l) => l.type !== "harbor");
      const here = a === chosen || b === chosen,
        live = journey && ((port === a && journey.next === b) || (port === b && journey.next === a));
      if (!here && !live && world.lanes.length > 30 && special) continue;
      g.beginPath();
      for (let j = 0; j < track.length; j++) {
        const p = screen(track[j]);
        if (!j) g.moveTo(p.x, p.y);
        else g.lineTo(p.x, p.y);
      }
      g.strokeStyle = live ? "#ffe4a2" : special ? "#78efdbca" : here ? "#fbdfae9c" : "#93b0df68";
      g.lineWidth = live ? 3 : here ? 2 : 1.5;
      g.setLineDash(live ? [3, 8] : special ? [5, 6] : [1.3, 6]);
      g.lineDashOffset = live ? -clock * 13 : special ? -clock * 4 : 0;
      g.stroke();
    }
    g.restore();
  }
  function island(i, p) {
    const k = camera.k * 1.72,
      x = p.x,
      y = p.y,
      active = i.key === chosen;
    const b = labels.get(i.key);
    const show =
      (active && camera.k > 0.19) ||
      camera.k > 0.62 ||
      (!i.page && (camera.k > 0.4 || (world.islands.length <= 7 && camera.k >= 0.28)));
    const tx = Math.round(x),
      ty = Math.round(y + (show ? Math.max(23, 28 * k + 4) : 0));
    const hidden = x < 0 || x > width || y < 0 || y > height;
    const pos = [tx, ty, show, active, hidden].join(":");
    if (b.lastPosition !== pos) {
      b.lastPosition = pos;
      b.classList.toggle("dot", !show);
      b.classList.toggle("picked", active);
      b.style.transform = "translate(" + tx + "px," + ty + "px) translate(-50%,-50%)";
      b.style.visibility = hidden ? "hidden" : "visible";
    }
    if (x < -125 * k || x > width + 125 * k || y < -65 * k || y > height + 126 * k) return;
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    if (active) {
      halo(0, 4, 86, "#488ebd");
      g.beginPath();
      g.ellipse(0, 4, i.key === "home" ? 69 : 60, i.key === "home" ? 27 : 23, 0, 0, Math.PI * 2);
      g.strokeStyle = "#bffce594";
      g.lineWidth = 0.7;
      g.stroke();
    }
    const tex = images.get(i.key);
    if (!tex.sprite) {
      if (tex.old) g.drawImage(tex.old, -76, -104);
      else {
        halo(0, 2, 65, "#76cfef");
        g.fillStyle = "#e4efff";
        g.fillRect(-5, -5, 10, 10);
      }
      g.restore();
      return;
    }
    let u = nowReduced() ? 1 : smooth(clamp((clock - tex.start) / 0.65));
    if (tex.old && u < 1) {
      g.globalAlpha = 1 - u;
      g.drawImage(tex.old, -76, -104);
    } else tex.old = null;
    g.globalAlpha = u;
    g.drawImage(tex.sprite, -76, -104 + (tex.old ? 0 : 16 * (1 - u)));
    g.globalAlpha = 1;
    if (i.zone === "seo" && (!i.page || i.style % 3 === 1 || beacon === i.key)) {
      const lit = beacon === i.key,
        flare = lit ? 1 : 0,
        progress = nowReduced() ? 1 : smooth(clamp((clock - light) / 0.88));
      const hamlet = i.page && i.style % 3 !== 1;
      const x = hamlet ? -23 : -6,
        y = hamlet ? -21 : -50;
      g.save();
      g.translate(x, y);
      g.rotate(-0.18 + 0.17 * Math.sin(clock * 0.52) + flare * 0.32 * progress);
      const beam = g.createLinearGradient(0, 0, flare ? 175 : 115, 0);
      beam.addColorStop(0, lit ? "#ffe995dc" : "#ffda7887");
      beam.addColorStop(1, "#ffcc6500");
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(0, -1);
      g.lineTo(175, -21);
      g.lineTo(175, 21);
      g.lineTo(0, 1);
      g.closePath();
      g.fill();
      g.restore();
      halo(x, y, 10 + flare * 12, "#ffcc6a");
    }
    if (i.zone === "indie" && i.items.some((e) => e.status === "Live")) {
      g.save();
      g.translate(-15, -21);
      g.rotate(clock * 0.62);
      for (let j = 0; j < 4; j++) {
        g.rotate(PI / 2);
        g.fillStyle = "#432142";
        g.fillRect(-1, -16, 2, 16);
        g.fillStyle = "#ffcf92";
        g.fillRect(0, -16, 4, 11);
        g.fillStyle = "#d3836a";
        g.fillRect(0, -9, 4, 1);
      }
      g.fillStyle = "#613043";
      g.fillRect(-2, -2, 4, 4);
      g.restore();
    }
    if (i.zone === "home" || i.zone === "indie") {
      for (let n = 0; n < 8; n++) {
        const a = (n + clock * 1.56) % 8;
        g.fillStyle = "rgba(255,212,178," + (0.29 - 0.035 * a) + ")";
        g.fillRect(
          (i.zone === "home" ? 18 : 6) + Math.sin(a) * 2 + a,
          (i.zone === "home" ? -54 : -38) - a * 2,
          2 + a / 2,
          2 + a / 3,
        );
      }
    }
    for (let n = 0; n < 10; n++) {
      const dx = Math.sin(i.style + n * 7.4) * 51 + Math.cos(clock * 0.85 + n) * 3,
        dy = Math.cos(n * 3.75) * 15 - 6 + 4 * Math.sin(clock + n);
      g.globalAlpha = 0.52 + 0.45 * Math.sin(clock * 1.4 + n);
      g.fillStyle = i.zone === "life" ? "#ffb7d8" : "#ffe995";
      g.fillRect(dx, dy, 1.5, 1.5);
    }
    g.globalAlpha = 1;
    if (active && marked) {
      const item = i.items.find((e) => e.id === marked);
      if (item) {
        const { x, y } = marker(i, item);
        const offset = 2 * Math.sin(clock * 3);
        halo(x, y, 15, "#ffdd7c");
        g.fillStyle = "#fff1b5";
        g.fillRect(x - 1, y - 1, 3, 3);
        for (let n = 0; n < 5; n++) g.fillRect(x - n, y - 6 - n + offset, n * 2 + 1, 1);
      }
    }
    if (active && clock - pulse < 1.4 && !nowReduced()) {
      const a = (clock - pulse) / 1.4;
      g.globalAlpha = 1 - a;
      for (let j = 0; j < 24; j++) {
        g.fillStyle = j % 3 ? "#ffe6a1" : "#acffee";
        g.fillRect(Math.cos(j * 2.4) * (22 + 38 * a), 8 - Math.sin(PI * a * 0.62) * (24 + j * 2), 2, 2);
      }
    }
    g.restore();
  }

  function vessel() {
    const pos = boatPoint(),
      p = screen(pos),
      k = clamp(camera.k * 1.08, 0.26, 1.5);
    if (pos.v > 0.03 && clock - lastTrail > 0.044) {
      wake.push({ ...pos, time: clock });
      lastTrail = clock;
    }
    wake = wake.filter((x) => clock - x.time < 0.98);
    for (const mark of wake) {
      let a = clock - mark.time,
        l = screen(mark);
      g.globalAlpha = (1 - a) * mark.v * 0.65;
      g.fillStyle = "#c4f9ff";
      for (let d of [-1, 1]) g.fillRect(l.x, l.y + d * (1 + 8 * a) * k, 4 * k, 1.5 * k);
    }
    g.globalAlpha = 1;
    g.save();
    g.translate(p.x, p.y + Math.sin(clock * 2.45) * 1.56 * k);
    g.scale(k, k);
    g.rotate(Math.sin(clock * 2.45 + 0.7) * 0.029 - pos.v * 0.039);
    g.drawImage(boat, -24, -32);
    g.fillStyle = "#e6f8ffd1";
    g.fillRect(-22, 1, 44, 1);
    g.restore();
  }
  function render() {
    if (!world || !camera || !width) return;
    backdrop();
    channels();
    for (const i of world.islands) island(i, screen(i));
    vessel();
  }
  function tick(ms) {
    frame = 0;
    if (!visible || document.hidden || nowReduced()) return;
    if (
      ms - last >=
      (journey || tween || sun !== day || clock - pulse < 1.5 || clock - light < 1.2 ? 15.1 : 31.6)
    ) {
      let dt = Math.min(0.054, (ms - last) / 1000);
      last = ms;
      clock += dt;
      if (tween) {
        const a = smooth(clamp((clock - tween.start) / 0.58));
        camera = Object.fromEntries(["x", "y", "k"].map((k) => [k, mix(tween.from[k], tween.to[k], a)]));
        if (a === 1) tween = null;
      }
      if (day !== sun) day += Math.sign(sun - day) * Math.min(dt * 0.86, Math.abs(sun - day));
      if (journey && follow) {
        const point = boatPoint(),
          u = 1 - Math.exp(-dt * 5.2);
        camera = {
          x: mix(camera.x, point.x, u),
          y: mix(camera.y, point.y - 42, u),
          k: mix(camera.k, Math.max(camera.k, zoomOnArrival ? 0.72 : base), u),
        };
      }
      if (journey && clock - journey.start >= journey.duration) {
        port = journey.next;
        journey = null;
        depart();
      }
      render();
    }
    frame = requestAnimationFrame(tick);
  }
  function resume() {
    cancelAnimationFrame(frame);
    if (nowReduced()) {
      if (journey) dock();
      if (tween) camera = tween.to;
      tween = null;
      day = sun;
      wake = [];
      render();
    } else if (visible && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function zoom(factor, x = width / 2, y = height / 2, instant = false) {
    const p = local(x, y),
      k = clamp((tween?.to.k || camera.k) * factor, 0.085, Math.max(1.6, base * 3));
    fitAll = false;
    to({ x: p.x - (x - width / 2) / k, y: p.y - (y - height / 2) / k, k }, instant);
  }
  function pointer(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const p = pointer(e);
    if (!active.size) dragged = false;
    else dragged = true;
    active.set(e.pointerId, { ...p, anchor: p });
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = pointer(e),
      a = active.get(e.pointerId);
    if (!a) {
      const hit = hitTest(p);
      canvas.style.cursor = hit ? "pointer" : "grab";
      return;
    }
    if (!dragged && distance(p, a.anchor) < 5) return;
    dragged = true;
    fitAll = false;
    if (active.size === 2) {
      const b = [...active.values()].find((v) => v !== a);
      zoom(
        clamp(distance(p, b) / Math.max(1, distance(a, b)), 0.75, 1.3),
        (b.x + p.x) / 2,
        (b.y + p.y) / 2,
        true,
      );
    } else
      to({ x: camera.x - (p.x - a.x) / camera.k, y: camera.y - (p.y - a.y) / camera.k, k: camera.k }, true);
    Object.assign(a, p);
    canvas.style.cursor = "grabbing";
  });
  function hitTest(p) {
    const at = local(p.x, p.y);
    return world.islands.find((i) => Math.hypot((i.x - at.x) / 89, (i.y - 27 - at.y) / 68) < 1);
  }
  canvas.addEventListener("pointerup", (e) => {
    if (active.has(e.pointerId) && !dragged) {
      const at = hitTest(pointer(e));
      if (at) select(at.key);
    }
    active.delete(e.pointerId);
    canvas.style.cursor = "grab";
  });
  canvas.addEventListener("lostpointercapture", (e) => active.delete(e.pointerId));
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const p = pointer(e);
      zoom(Math.exp(clamp(-e.deltaY * 0.00135, -0.39, 0.39)), p.x, p.y, true);
    },
    { passive: false },
  );
  new ResizeObserver(() => {
    clearTimeout(waitResize);
    waitResize = setTimeout(resize, 65);
  }).observe(container);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    resume();
  }).observe(container);
  document.addEventListener("visibilitychange", resume);
  still.addEventListener("change", () => {
    paused = still.matches;
    resume();
    container.dispatchEvent(new Event("motionchange"));
  });
  resize();
  resume();
  return {
    go,
    update,
    zoom,
    overview,
    center,
    mark(id) {
      marked = id;
      render();
    },
    skip() {
      if (journey) {
        wake = [];
        dock();
        render();
      }
    },
    setLight(value) {
      if (beacon !== value) light = clock;
      beacon = value;
      render();
    },
    setDay(value) {
      sun = value ? 1 : 0;
      if (nowReduced()) day = sun;
      render();
    },
    pause(value) {
      paused = value;
      resume();
    },
    get paused() {
      return paused;
    },
    get travelling() {
      return Boolean(journey);
    },
  };
}
