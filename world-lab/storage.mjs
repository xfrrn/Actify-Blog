import { districts, generate } from "../src/lib/world/engine.ts";
import { freshProgress } from "../src/lib/world/encounters.ts";
import { parseProgress } from "../src/lib/world/progress.ts";
import { samples } from "./samples.mjs";

const prefix = "actify-world-lab:1:";
export const limit = 2000;
export function initial(size) {
  const records = samples(size);
  return {
    format: "actify-lake-1",
    records,
    progress: freshProgress(),
    ledger: generate(records).ledger,
    log: [],
  };
}
function valid(ok) {
  if (!ok) throw Error("不是可用的实验室存档，或数据超出了允许范围。");
}
function text(s, n = 120) {
  valid(typeof s === "string" && s.length <= n && !s.includes("\0"));
  return s;
}
function integer(n, max = 4294967295, min = 0) {
  valid(Number.isInteger(n) && n >= min && n <= max);
  return n;
}
function list(a, max, read) {
  valid(Array.isArray(a) && a.length <= max);
  return a.map(read);
}
function idOf(id) {
  valid(/^[a-z0-9-]+$/.test(text(id, 100)));
  return id;
}
function parsePost({ zh: p }) {
  valid(
    p && districts.includes(p.category?.slice(1)) && p.category[0] === "@" && typeof p.note === "boolean",
  );
  return {
    zh: {
      title: text(p.title),
      category: p.category,
      note: p.note,
      tags: list(p.tags, 30, (s) => text(s, 50)),
      project: p.project === "" ? "" : idOf(p.project),
      series: text(p.series, 100),
      chapter: integer(p.chapter, 9999),
    },
  };
}
function parseProject(p) {
  valid(["Building", "Archived", "Live"].includes(p.status));
  return {
    name: text(p.name),
    technologies: list(p.technologies, 30, (s) => text(s, 60)),
    status: p.status,
  };
}

// Read only fields the lab writes. Never turn imported HTML, URLs or paths into DOM nodes.
export function parseSave(raw) {
  valid(typeof raw === "string" && raw.length <= 3000000);
  const data = JSON.parse(raw);
  valid(data?.format === "actify-lake-1" && data.ledger?.version === 1);
  const ids = new Set(),
    slugs = new Set();
  const records = list(data.records, limit, (row) => {
    const { kind, id, slug } = row;
    valid((kind === "posts" || kind === "projects") && !ids.has(idOf(id)) && !slugs.has(idOf(slug)));
    ids.add(id);
    slugs.add(slug);
    const load = kind === "posts" ? parsePost : parseProject;
    const result = { id, kind, slug, published: null };
    if (row.published === null) result.previous = load(row.previous);
    else result.published = load(row.published);
    return result;
  });
  const next = new Map();
  const slots = list(data.ledger.slots, limit * districts.length, (slot) => {
    const { id, index, zone } = slot;
    valid(ids.has(id) && districts.includes(zone) && index === (next.get(zone) || 0));
    next.set(zone, index + 1);
    return { id, index, zone };
  });
  const progress = parseProgress(data.progress);
  const log = list(data.log, 40, (v) => ({ what: text(v.what, 240), why: text(v.why, 500) }));
  const ledger = generate(records, {
    version: 1,
    seed: integer(data.ledger.seed, 4294967295, 1),
    slots,
  }).ledger;
  return { format: data.format, records, ledger, progress, log };
}
export function activeSize() {
  try {
    const v = localStorage.getItem(prefix + "active");
    if (["0", "10", "100", "1000"].includes(v)) return Number(v);
  } catch {}
  return 10;
}
export function read(size) {
  const raw = localStorage.getItem(prefix + size);
  return raw === null ? initial(size) : parseSave(raw);
}
export function save(size, data) {
  try {
    localStorage.setItem(prefix + size, JSON.stringify(data));
    localStorage.setItem(prefix + "active", String(size));
    return true;
  } catch {
    return false;
  }
}
