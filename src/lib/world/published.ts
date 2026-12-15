import type { PoolClient } from "pg";
import { categoryOf, defaultCategories, type Category } from "../categories.ts";
import { normalize, type PublicEntry, type Snapshot } from "./engine.ts";
import type { Legend } from "../lake-ai/contract.ts";

// This module is server-only. Publication, not a visitor's GET, reserves a berth.
// Never select data, revision snapshots, schedules, full Markdown or admin settings.
const post = (lang: "zh" | "en") => {
  const body = "c.published->'" + lang + "'";
  return `CASE WHEN ${body}->>'title' IS NOT NULL AND coalesce(${body}->>'hideFromBlog','false') <> 'true'
    THEN jsonb_build_object('title',${body}->'title', 'category',${body}->'category',
      'tags',${body}->'tags', 'series',${body}->'series','chapter',${body}->'chapter',
      'note',${body}->'note','project',${body}->'project') END`;
};
const snapshotSQL = `
  SELECT c.id, c.kind, c.slug,
    CASE WHEN c.kind='projects' THEN substr(md5(c.published::text),1,14) END AS imprint,
    CASE WHEN c.kind='projects' THEN
    jsonb_build_object('name',c.published->'name','technologies',c.published->'technologies','status',c.published->'status')
    ELSE jsonb_strip_nulls(jsonb_build_object('zh',${post("zh")},'en',${post("en")})) END AS published,
    (SELECT jsonb_object_agg(b.zone,b.slot) FROM lake_berths b WHERE b.content_id=c.id) AS berths
    FROM content c WHERE c.published IS NOT NULL AND c.deleted_at IS NULL`;
type Row = Snapshot & { berths: Record<string, number> | null; imprint?: string; legend?: Legend; locale?: string };
type Query = Pick<PoolClient, "query">;
function place(row: Row, categories: Category[], english = false) {
  if (row.kind === "projects") return normalize(row);
  const published = { ...row.published };
  const sections: Partial<Record<"zh" | "en", Category>> = {};
  for (const lang of ["zh", "en"] as const) {
    const edition = published[lang];
    if (!edition) continue;
    const category = categoryOf(edition.category || "", categories);
    if (category && !category.visible) delete published[lang];
    else if (category) {
      sections[lang] = category;
      published[lang] = { ...edition, category: "@" + (category.island || category.slug) };
    }
  }
  // Geography and chapter order are shared across languages.
  const entry = normalize({ ...row, published });
  const section = published.zh ? sections.zh : sections.en;
  if (entry && section && !defaultCategories.some((c) => c.slug === section.slug)) {
    const list = categories.filter((c) => c.visible && !defaultCategories.some((d) => d.slug === c.slug));
    entry.district = {
      key: section.slug,
      order: list.indexOf(section),
      name: english ? section.en : section.zh,
    };
  }
  if (entry && english && published.en) entry.title = published.en.title;
  return entry;
}

export async function reservePublished(db: PoolClient, id?: string) {
  // All writers take the same transaction lock before reading category settings
  // or the last allocated index. Only changes to public content use this path.
  await db.query("SELECT pg_advisory_xact_lock(816274,3)");
  const categories: Category[] =
    (await db.query("SELECT settings->'categories' categories FROM site_config WHERE id=1")).rows[0]
      ?.categories ?? defaultCategories;
  const result = await db.query<Row>(
    snapshotSQL + (id ? " AND c.id=$1" : " ORDER BY c.id"),
    id ? [id] : [],
  );
  const missing = [];
  for (const row of result.rows) {
    const e = place(row, categories);
    if (e && row.berths?.[e.zone] === undefined) missing.push({ id: row.id, zone: e.zone });
  }
  if (!missing.length) return;
  await db.query(
    `WITH additions AS (
      SELECT id,zone,row_number() OVER(PARTITION BY zone ORDER BY id) AS n
      FROM jsonb_to_recordset($1::jsonb) AS r(id text,zone text)
    )
    INSERT INTO lake_berths(content_id,zone,slot)
    SELECT a.id,a.zone,coalesce(m.last_slot,-1)+a.n FROM additions a
      LEFT JOIN (SELECT zone,max(slot) last_slot FROM lake_berths GROUP BY zone) m USING(zone)`,
    [JSON.stringify(missing)],
  );
}
export async function initLake(db: PoolClient) {
  // DDL runs under the CMS bootstrap lock. Fresh databases and restores of
  // pre-lake backups need one backfill, not one full catalog scan per worker.
  const exists = await db.query("SELECT to_regclass('public.lake_berths') IS NOT NULL AS ready");
  if (exists.rows[0].ready) return;
  await db.query(`CREATE TABLE IF NOT EXISTS lake_berths (
    content_id text NOT NULL REFERENCES content(id) ON DELETE CASCADE,
    zone text NOT NULL,slot integer NOT NULL CHECK (slot>=0),
    PRIMARY KEY(content_id,zone), UNIQUE(zone,slot)
  )`);
  // Also handles restores of older databases. Existing addresses are never rewritten.
  await reservePublished(db);
}

export async function publishedLake(db: Query, english = false): Promise<PublicEntry[]> {
  // One statement observes a consistent pair of the current catalog and public berths.
  const {
    rows: [{ published, catalog }],
  } = await db.query<{
    published: Row[] | null;
    catalog: Category[] | null;
  }>(`WITH sources AS (${snapshotSQL}), visible AS (
      SELECT s.*, j.locale, j.result || jsonb_build_object('ref',j.ref) AS legend
      FROM sources s LEFT JOIN lake_stories j ON j.content_id=s.id AND j.active AND j.status='live'
    )
    SELECT json_agg(visible ORDER BY kind,slug) AS published,
      (SELECT settings->'categories' FROM site_config WHERE id=1) catalog
      FROM visible`);
  const entries: PublicEntry[] = [];
  const projects = new Set<string>();
  for (const row of published ?? []) {
    const e = place(row, catalog ?? defaultCategories, english);
    if (!e) continue;
    const slot = row.berths?.[e.zone];
    if (slot === undefined) continue;
    if (e.kind === "project") projects.add(e.slug);
    entries.push({
      ...(row.legend && row.locale && e.languages.includes(row.locale) ? { legend: row.legend } : {}),
      ...(e.district ? { district: e.district } : {}),
      ...(e.kind === "project" && row.imprint ? { imprint: row.imprint } : {}),
      slug: e.slug,
      kind: e.kind,
      title: e.title,
      languages: e.languages,
      zone: e.zone,
      project: e.project,
      series: e.series,
      chapter: e.chapter,
      status: e.status,
      ability: e.ability,
      id: (e.kind === "project" ? "work-" : "post-") + e.slug,
      index: slot,
    });
  }
  const stories = new Set(entries.flatMap(e => e.legend ? [e.legend.ref] : []));
  for (const e of entries) {
    if (!projects.has(e.project)) e.project = "";
    if (e.legend?.previous && !stories.has(e.legend.previous)) e.legend.previous = null;
  }
  return entries;
}
