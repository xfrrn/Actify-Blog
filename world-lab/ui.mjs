import { generate, regions, districts, levels, phases, capacity } from "../src/lib/world/engine.ts";
import { grow } from "./samples.mjs";
import { beacon } from "../src/lib/world/encounters.ts";
import { voyage } from "../src/lib/world/voyages.ts";
import { createPlayer } from "./player.mjs";
import { activeSize, initial, read, save, limit, parseSave } from "./storage.mjs";
import { sprite, lake } from "./art.mjs";
import { createMap } from "./map.mjs";

const $ = (id) => document.getElementById(id);
const all = (selector) => document.querySelectorAll(selector);
const xml = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const icon = (name) =>
  `<svg class="icon-svg" aria-hidden="true"><use href="/icons.svg#${name}"></use></svg>`;
const labels = { post: "文章", note: "短记", project: "作品" };
const symbols = { post: "Feather", note: "Leaf", project: "Box" };
for (const el of all("[data-icon]")) el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon));
for (const el of all("[data-close]")) el.onclick = () => el.closest("dialog").close();
let map;
const undoStacks = new Map();
let data,
  world,
  size,
  chosen = "home",
  view = "place",
  day = false,
  toastTimer,
  filter = "all",
  perPage = 24;
let fileProtected = false;
let focused = "";
const site = (key) => world.islands.find((i) => i.key === key);
const placeName = (key) => site(key)?.name || regions.home.name;
const record = (id) => data.records.find((e) => e.id === id);
const stats = () =>
  `${world.items.length} 条内容 · ${world.islands.length} 座岛屿 · ${world.lanes.length} 条航线`;
function pressed(selector, key, value) {
  for (const el of all(selector))
    el.setAttribute("aria-pressed", String(el.dataset[key] === String(value)));
}
function toast(message) {
  const box = $("toast");
  box.textContent = message;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (box.hidden = true), 3400);
}
function confirmChange(msg, fn) {
  $("confirm-text").textContent = msg;
  $("confirm").onclick = () => {
    $("question").close();
    fn();
  };
  $("question").showModal();
}
function persist() {
  const ok = !fileProtected && save(size, data);
  $("saved").textContent = ok ? "已存本机" : "仅本次会话";
  $("undo").disabled = !undoStacks.get(size)?.length;
  if (!ok) toast("存档不可写，关闭前请手动导出。");
  if (map && $("player").hidden) map.setLight(beacon(world, data.progress));
}
function change(next, focus = "home", opts = {}, model = generate(next.records, next.ledger)) {
  // Prepare and chart first. An invalid import cannot destroy the active world.
  const dest = model.islands.some((i) => i.key === focus) ? focus : "home";
  map?.update(model, dest, { ...opts, move: true });
  world = model;
  data = { ...next, ledger: model.ledger };
  chosen = dest;
  focused = opts.item || "";
  map?.mark(focused);
  $("count").textContent = stats();
  persist();
  if (map) show("place");
}
function switchSize(n) {
  let next;
  size = n;
  if (!undoStacks.has(size)) undoStacks.set(size, []);
  try {
    next = read(n);
    fileProtected = false;
  } catch {
    next = initial(n);
    fileProtected = true;
  }
  change(next, "home", { reset: true });
  pressed("[data-size]", "size", size);
  filter = "all";
  $("query").value = "";
  $("toast").hidden = true;
  if (fileProtected) toast("本机存档读取失败，已保留原文件。可在「存档」中恢复。");
}
function commit(next, dest, what, why, { reset = false, model, item } = {}) {
  const prev = data,
    stack = undoStacks.get(size);
  const log = [{ what, why }, ...next.log].slice(0, 40);
  change({ ...next, log }, dest, { flash: true, reset, item }, model);
  stack.push(prev);
  if (stack.length > 12) stack.shift();
  $("undo").disabled = false;
  toast(why);
}
$("undo").onclick = () => {
  const prev = undoStacks.get(size).pop();
  if (!prev) return;
  change(prev, chosen, { flash: true, reset: prev.ledger.seed !== data.ledger.seed });
  toast("已恢复上次修改前的世界");
};
for (const el of all("[data-size]"))
  el.onclick = () => {
    if (Number(el.dataset.size) === size) return;
    const go = () => {
      switchSize(Number(el.dataset.size));
      if (!fileProtected) toast("已切换到独立存档 · " + stats());
    };
    if ($("saved").textContent === "仅本次会话")
      confirmChange("当前存档没有保存到浏览器。切换会丢失本次修改，确定继续吗？", go);
    else go();
  };
function show(tab) {
  view = tab;
  pressed("[data-view]", "view", view);
  for (const id of ["place", "book", "history"]) $(id).hidden = id !== view;
  $("panel").scrollTop = 0;
  if (view === "place") renderPlace();
  else if (view === "book") renderBook();
  else renderHistory();
}
for (const el of all("[data-view]")) el.onclick = () => show(el.dataset.view);
function travel(key, zoom = false, item = "") {
  chosen = key;
  focused = item;
  map.mark(item);
  map.go(key, zoom);
  show("place");
  if (matchMedia("(max-width: 820px)").matches && window.scrollY > 60)
    window.scrollTo({ top: 0, behavior: "instant" });
}
function arrived(key) {
  if (view === "place" && key === chosen && world) renderPlace();
}
function entryRow(item, locate = false) {
  const { id, title, kind, object, island, source } = item;
  const detail = locate ? labels[kind] + " · " + placeName(island) : object + " · " + source;
  return `<div class="entry">
    <button class="row" data-find="${island}" data-item="${id}">
      <i>${icon(symbols[kind])}</i>
      <span><b>${xml(title)}</b><small>${xml(detail)}</small></span>
    </button>
    <button class="icon" data-edit="${id}" title="编辑" aria-label="编辑 ${xml(title)}">${icon("Pencil")}</button>
  </div>`;
}
function itemInfo(item) {
  if (!item) return "";
  const related = [];
  function link(e, label) {
    if (e)
      related.push(
        `<button data-find="${e.island}" data-item="${e.id}">${icon("Route")}<span>${xml(label)} · ${xml(e.title)}</span>${icon("ArrowRight")}</button>`,
      );
  }
  if (item.project)
    link(
      world.items.find((e) => e.kind === "project" && e.slug === item.project),
      "关联作品",
    );
  if (item.kind === "project") {
    for (const e of world.items.filter((e) => e.project === item.slug).slice(0, 3)) link(e, "相关文章");
  }
  if (item.series) {
    const chapters = world.items
      .filter((e) => e.series === item.series)
      .sort((a, b) => a.chapter - b.chapter || a.id.localeCompare(b.id, "en"));
    const current = chapters.indexOf(item);
    link(chapters[current - 1], "上一章");
    link(chapters[current + 1], "下一章");
  }
  const series = item.series
    ? " · " + item.series + (item.chapter ? " 第 " + item.chapter + " 章" : "")
    : "";
  const tags = item.tags.map((t) => "#" + xml(t)).join("　");
  return `<section class="item-info">
    <div class="entry"><b>${xml(item.title)}</b><button class="icon" data-edit="${item.id}" aria-label="编辑地标内容">${icon("Pencil")}</button></div>
    <p>${xml(item.source + series)} · ${xml(item.object)} · 第 ${item.index + 1} 号位</p>
    ${tags ? "<small>" + tags + "</small>" : ""}${related.join("")}
  </section>`;
}
function routesFor(i) {
  const connected = world.lanes
    .filter((l) => [l.a, l.b].includes(i.key))
    .map((l) => {
      const k = l.a === i.key ? l.b : l.a;
      const link = l.links.find((x) => x.type !== "harbor");
      const text = link
        ? link.type === "series"
          ? "同一系列"
          : "关联作品"
        : k === "home"
          ? "返回起点"
          : regions[site(k).zone].category;
      return `<button class="route ${link ? "related" : ""}" data-travel="${k}">
      <i>${icon(link ? "Route" : "Anchor")}</i><b>${placeName(k)}</b>
      <small>${text}</small>${icon("ChevronRight")}</button>`;
    });
  return connected.length
    ? `<h3>${icon("Navigation")}相连航线<small>${connected.length}</small></h3>${connected.join("")}`
    : "";
}
function renderPlace() {
  const i = site(chosen),
    home = i.zone === "home",
    area = regions[i.zone];
  const { story: scenario, interrupted, current, job } = voyage(world, data.progress);
  const local = scenario.moments.filter((m) => !m.crossing && m.island === i.key);
  const titles = [...new Set(local.map((m) => m.chapter))];
  const sources = [...new Set(local.flatMap((m) => m.sources.map((e) => e.title)))];
  const desc = home ? "从这里出发" : area.category + " · " + phases[i.tier - 1];
  const next = levels[i.tier];
  const tip = next
    ? `再添 ${next - i.items.length} 条成为${phases[i.tier]}`
    : `本岛共 ${capacity} 个固定位置`;
  const explanation = home
    ? "出海文章关联已上线的翻译作品，会触发邮船求助。带章号的系列文章和生活短记还能让故事继续。"
    : titles.length
      ? "场景由 " + sources.map((s) => "《" + s + "》").join("、") + " 生成。"
      : "这座岛暂时没有主线事件，可以继续编辑内容。";
  const preview = map.travelling ? "航行中 · 直接抵达" : world.items.length ? "继续试玩" : "模拟发布第一篇";
  const contents = home
    ? ""
    : `<h3>${icon("BookOpen")}岛上内容<small>${i.items.length}</small></h3>
      <p class="caption">${tip}</p>
      ${[...i.items]
        .reverse()
        .map((e) => entryRow(e))
        .join("")}`;
  $("place").innerHTML = `<div class="card-art">
      <div><small>${desc}</small><h2>${i.name}</h2></div></div>
      ${focused ? itemInfo(i.items.find((e) => e.id === focused)) : '<p class="description">' + area.detail + "</p>"}
      <section class="quest">
        <div class="quest-top">${icon("ScrollText")}<strong>${xml(titles.join(" · ") || "故事预览")}</strong></div>
        <p>${xml(explanation)}</p>
        ${interrupted ? "<p>当前内容已无法接上上次的事件。恢复相关内容可以继续，直接试玩会从可用的故事开始。</p>" : ""}
        ${current.visits ? "<p>已完成 " + current.visits.length + " 封来信 · " + (job ? "下一封关联《" + xml(world.items.find((e) => e.id === job.id)?.title) + "》" : "已读完。发布新内容可收到下一封信。") + "</p>" : ""}
        <button id="perform" class="primary">${icon("Ship")}${preview}${icon("ArrowRight")}</button>
        <details><summary>如何体验故事？</summary><p>地图只用于创作。玩家的位置取决于已完成的事件，切换岛屿不会改变试玩进度。</p></details>
      </section>
      ${routesFor(i)}${contents}
      <p class="hint">${icon("MoveDiagonal")}点击岛屿启航，拖动地图，滚轮或双指缩放。</p>`;
  const pic = lake(300, 110, day, true);
  const ctx = pic.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite(i), 138, -19, 154, 144);
  pic.setAttribute("aria-hidden", "true");
  $("place").firstChild.prepend(pic);
  $("perform").onclick = () => {
    if (map.travelling) return map.skip();
    if (!world.items.length) return edit();
    startPlayer();
  };
}
function renderBook(reset = true) {
  if (reset) perPage = 24;
  pressed("[data-filter]", "filter", filter);
  const term = $("query").value.trim().toLowerCase();
  const off = filter === "off";
  let entries = off
    ? data.records
        .filter((e) => !e.published)
        .map((r) => {
          const p = r.previous.zh || r.previous;
          return { id: r.id, title: p.name || p.title, tags: p.technologies || p.tags, series: p.series };
        })
    : world.items.filter((e) => filter === "all" || e.kind === filter);
  entries = entries
    .filter((e) => [e.title, ...e.tags, e.series].join(" ").toLowerCase().includes(term))
    .reverse();
  const rows = entries
    .slice(0, perPage)
    .map((e) =>
      off
        ? `<div class="entry"><b>${xml(e.title)}</b><button class="outline" data-recover="${e.id}">恢复</button></div>`
        : entryRow(e, true),
    );
  $("results").innerHTML =
    `<p class="caption">${entries.length} 条内容${!off ? " · 点击标题定位，铅笔编辑" : ""}</p>` +
    (rows.join("") || '<p class="description">这里还没有相符的内容。</p>') +
    (entries.length > perPage ? '<button class="outline more" id="more">加载更多</button>' : "");
  if ($("more"))
    $("more").onclick = () => {
      perPage += 24;
      renderBook(false);
    };
}
$("query").oninput = () => renderBook();
for (const el of all("[data-filter]"))
  el.onclick = () => {
    filter = el.dataset.filter;
    renderBook();
  };
function renderHistory() {
  const p = data.progress;
  const next = [10, 100, 1000].find((n) => n > world.items.length);
  const n = Math.min(next - world.items.length, limit - data.records.length);
  const found = [...p.found];
  if (p.mirror) found.unshift("船长的译文");
  if (beacon(world, p) && !found.includes("港口明信片")) found.unshift("港口明信片");
  $("history").innerHTML = `${
    n > 0
      ? `<section class="quest">
    <div class="quest-top">${icon("Trees")}<strong>继续生长</strong></div>
    <p>在当前地图追加 ${n} 条样本。已有内容、地标和旅途进度都会保留。</p>
    <button class="primary" id="grow">推演到 ${world.items.length + n} 条${icon("ArrowRight")}</button>
  </section>`
      : ""
  }
    <h3>${icon("Box")}旅途收藏<small>${found.length}</small></h3>
    <div class="collection">${found.map((t) => `<span>${xml(t)}</span>`).join("") || '<p class="description">在岛上完成奇遇，收集旅途中的纪念品。</p>'}</div>
    <h3>${icon("History")}世界变迁</h3>
    <p class="caption">地形种子 ${world.ledger.seed} · 最近 40 次变化</p>
    ${data.log.map((l) => `<article><b>${xml(l.what)}</b><p>${xml(l.why)}</p></article>`).join("")}
    <article><b>湖畔小屋</b><p>世界从一处栈桥开始。每条内容都有独立位置，撤回再恢复仍能回到原址。</p></article>`;
  if ($("grow"))
    $("grow").onclick = () => {
      const records = grow(data.records, n);
      const expanded = generate(records, data.ledger);
      const added = expanded.islands.length - world.islands.length;
      const upgraded = expanded.islands.filter((i) => site(i.key) && site(i.key).tier < i.tier).length;
      commit(
        { ...data, records, ledger: expanded.ledger },
        "home",
        "追加 " + n + " 条样本",
        (added ? "新岛 +" + added + " · " : "") +
          (upgraded ? upgraded + " 座聚落升级 · " : "") +
          expanded.items.length +
          " 条内容",
        { reset: true, model: expanded },
      );
    };
}
$("panel").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.travel) travel(d.travel);
  if (d.find) travel(d.find, true, d.item);
  if (d.edit) edit(record(d.edit));
  if (d.recover) {
    const row = record(d.recover);
    const { previous, ...rest } = row;
    replace({ ...rest, published: previous }, "恢复");
  }
};
function setDay(enabled) {
  day = enabled;
  map.setDay(day);
  $("day").innerHTML = icon(day ? "Sun" : "Moon") + (day ? "白昼" : "夜晚");
  $("day").setAttribute("aria-pressed", String(day));
  if (world && view === "place") renderPlace();
}
function pause() {
  const stop = map.paused;
  $("pause").innerHTML = icon(stop ? "Play" : "Pause");
  $("pause").title = stop ? "继续动画" : "暂停动画";
  $("pause").setAttribute("aria-label", $("pause").title);
}
$("day").onclick = () => setDay(!day);
$("pause").onclick = () => {
  map.pause(!map.paused);
  pause();
};
$("lake").addEventListener("motionchange", pause);
$("plus").onclick = () => map.zoom(1.32);
$("minus").onclick = () => map.zoom(1 / 1.32);
$("fit").onclick = () => map.overview();
$("aim").onclick = () => map.center(chosen, false, true);

let editing, kind;
for (const z of districts) $("category").add(new Option(regions[z].category, z));
function edit(row) {
  if (!row && data.records.length >= limit)
    return toast("当前世界已达 " + limit + " 条，请切换到其他存档。");
  $("form").reset();
  const id = crypto.randomUUID();
  editing = row || { id, slug: "sim-" + id };
  const entry = world.items.find((e) => e.id === editing.id);
  $("title").value = entry?.title || "";
  $("tags").value = entry?.tags.join(", ") || "";
  $("status").value = entry?.status || "Building";
  $("category").value = entry?.zone || (chosen === "home" ? "seo" : site(chosen).zone);
  $("series").value = entry?.series || "";
  $("chapter").value = entry?.chapter || "";
  $("project").replaceChildren(new Option("不关联", ""));
  for (const e of world.items)
    if (e.kind === "project")
      $("project").add(new Option(e.title + (e.status === "Archived" ? "（已归档）" : ""), e.slug));
  if (entry?.project && !world.items.some((e) => e.kind === "project" && e.slug === entry.project))
    $("project").add(new Option("原作品已撤回", entry.project));
  $("project").value = entry?.project || "";
  $("editor-heading").textContent = row ? "编辑模拟内容" : "模拟发布";
  $("apply").textContent = row ? "保存修改" : "模拟发布";
  $("withdraw").hidden = !row;
  for (const b of all("[data-kind]"))
    b.disabled = !!row && (row.kind === "projects") !== (b.dataset.kind === "project");
  setKind(entry?.kind || "post");
  $("editor").showModal();
  $("title").focus();
}
function setKind(type) {
  kind = type;
  const work = type === "project";
  for (const el of all("[data-post]")) el.hidden = work;
  for (const el of all("[data-project]")) el.hidden = !work;
  $("chapter").disabled = work;
  $("name-label").textContent = work ? "作品名称" : "标题";
  $("tags-label").textContent = work ? "技术栈" : "标签";
  if (type === "note" && !editing.kind) $("category").value = "life";
  pressed("[data-kind]", "kind", type);
  preview();
}
for (const b of all("[data-kind]")) b.onclick = () => setKind(b.dataset.kind);
$("publish").onclick = () => edit();
function fromForm() {
  const title = $("title").value.trim();
  const tags = $("tags")
    .value.split(/[,，、]/)
    .map((t) => t.trim())
    .filter(Boolean);
  $("tags").setCustomValidity(
    tags.length > 30 || tags.some((t) => t.length > (kind === "project" ? 60 : 50))
      ? "请缩短标签，每篇最多 30 个。"
      : "",
  );
  $("title").setCustomValidity(title ? "" : "请输入标题");
  const common = { id: editing.id, slug: editing.slug };
  if (kind === "project")
    return {
      ...common,
      kind: "projects",
      published: { name: title, technologies: tags, status: $("status").value },
    };
  return {
    ...common,
    kind: "posts",
    published: {
      zh: {
        title,
        tags,
        note: kind === "note",
        category: "@" + $("category").value,
        series: $("series").value.trim(),
        chapter: Number($("chapter").value),
        project: $("project").value,
      },
    },
  };
}
function projectChange(row) {
  const records = record(row.id)
    ? data.records.map((r) => (r.id === row.id ? row : r))
    : [...data.records, row];
  const next = generate(records, data.ledger);
  const item = next.items.find((e) => e.id === row.id),
    before = world.items.find((e) => e.id === row.id);
  const island = next.islands.find((i) => i.key === (item || before).island);
  const dest = island?.key || "home";
  const title = (item || before).title;
  let why;
  if (!item) why = placeName(before.island) + (island ? "少了一件藏品" : "已隐入雾中") + "，原址保留";
  else {
    const prev = site(dest);
    const effect = !prev
      ? "新岛浮现"
      : island.tier !== prev.tier
        ? "成长为" + phases[island.tier - 1]
        : item.object;
    why =
      (before && before.island !== dest ? placeName(before.island) + " → " : "") +
      island.name +
      " · " +
      effect;
    if (item.ability) why += " · " + item.ability;
  }
  const diff = next.lanes.length - world.lanes.length;
  if (diff) why += " · 航线 " + (diff > 0 ? "+" : "") + diff;
  return { next: { ...data, records, ledger: next.ledger }, title, why, dest, model: next };
}
function preview() {
  const row = fromForm();
  // A blank form is valid for previewing a destination, never for publication.
  if (row.kind === "projects") row.published.name ||= "未命名作品";
  else row.published.zh.title ||= "未命名文章";
  const { why } = projectChange(row);
  $("effect").textContent = "地图预览　" + why;
}
function replace(row, action) {
  const { next, title, why, dest, model } = projectChange(row);
  commit(next, dest, action + "「" + title + "」", why, { model, item: row.published ? row.id : "" });
  if ($("editor").open) $("editor").close();
}
$("form").oninput = preview;
$("form").onsubmit = (e) => {
  e.preventDefault();
  const row = fromForm();
  if ($("form").reportValidity()) replace(row, editing.kind ? "修改" : "发布");
};
$("withdraw").onclick = () =>
  confirmChange("从模拟地图撤回这条内容？之后可以从内容簿恢复，原来的位置会保留。", () => {
    replace({ ...editing, previous: editing.published, published: null }, "撤回");
  });
$("open-save").onclick = () => {
  $("meta").textContent = stats();
  $("save-error").textContent = "";
  $("seed").value = data.ledger.seed;
  $("vault").showModal();
};
$("export").onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "actify-lake-" + size + "-" + data.ledger.seed + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$("roll").onclick = () => ($("seed").value = crypto.getRandomValues(new Uint32Array(1))[0] || 1);
$("reshape").onclick = () => {
  if (!$("seed").reportValidity()) return;
  const seed = Number($("seed").value);
  if (seed !== data.ledger.seed)
    commit(
      { ...data, ledger: { ...data.ledger, seed } },
      chosen,
      "更换地形种子",
      "种子 " + data.ledger.seed + " → " + seed,
      { reset: true },
    );
  $("vault").close();
};
$("import").onclick = () => $("restore").click();
$("restore").onchange = async () => {
  const file = $("restore").files[0];
  $("restore").value = "";
  if (!file) return;
  const fail = () =>
    ($("save-error").textContent = "无法读取，请使用实验室导出的 JSON 存档（最多 5 MB）。");
  try {
    if (file.size > 5000000) return fail();
    const next = parseSave(await file.text());
    if (!$("vault").open) return;
    confirmChange(
      "将当前存档替换为文件里的世界（" + next.records.length + " 条记录）。确定恢复吗？",
      () => {
        const locked = fileProtected;
        try {
          fileProtected = false;
          commit(next, "home", "从文件恢复", "已恢复 " + next.records.length + " 条记录", { reset: true });
          $("vault").close();
        } catch {
          fileProtected = locked;
          fail();
        }
      },
    );
  } catch {
    fail();
  }
};
let studioPaused;
const player = createPlayer({
  icon,
  xml,
  confirmChange,
  leave() {
    // Do not chart or bake the creator's islands until the map is visible.
    if (!map) {
      map = createMap($("lake"), travel, arrived);
      map.update(world, chosen, { move: true, reset: true });
      setDay(day);
    } else map.pause(studioPaused);
    map.setLight(beacon(world, data.progress));
    pause();
    show("place");
    $("play").focus({ preventScroll: true });
  },
  commit(progress, what, why) {
    data = { ...data, progress, log: [{ what, why }, ...data.log].slice(0, 40) };
    persist();
    $("unsaved").hidden = $("saved").textContent !== "仅本次会话";
  },
});
function startPlayer() {
  if (map) {
    studioPaused = map.paused;
    map.pause(true);
  }
  $("unsaved").hidden = $("saved").textContent !== "仅本次会话";
  player.open(world, data.progress);
}
$("play").onclick = startPlayer;
switchSize(activeSize());
startPlayer();
