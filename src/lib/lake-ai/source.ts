import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { categoryIsland, isPublicCategory, categoryOf, defaultCategories, type Category } from "../categories.ts";
import { normalize } from "../world/engine.ts";
import type { PostData, ProjectData } from "../cms-types.ts";
import type { Precedent } from "./model.ts";
import type { Preferences } from "./contract.ts";

export async function initStories(db: PoolClient) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS lake_ai_config(
      id int PRIMARY KEY CHECK(id=1),version int NOT NULL DEFAULT 0,
      prefs jsonb NOT NULL, secret text NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS lake_stories(
      id serial PRIMARY KEY, ref uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
      content_id text NOT NULL REFERENCES content(id) ON DELETE CASCADE,
      digest text NOT NULL, title text NOT NULL, locale text NOT NULL, zone text NOT NULL,
      topics text[] NOT NULL DEFAULT '{}',
      version int NOT NULL DEFAULT 1, active boolean NOT NULL DEFAULT true,
      status text NOT NULL CHECK(status IN ('queued','working','review','live','rejected','failed','budget')),
      message text NOT NULL DEFAULT '', result jsonb, model text NOT NULL DEFAULT '',
      updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(content_id,digest)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS lake_story_current ON lake_stories(content_id) WHERE active;
    CREATE INDEX IF NOT EXISTS lake_story_queue ON lake_stories(status,id) WHERE active;
    CREATE TABLE IF NOT EXISTS lake_ai_usage(
      id serial PRIMARY KEY, story_id int REFERENCES lake_stories(id) ON DELETE SET NULL,
      month text NOT NULL, reserved bigint NOT NULL, cost bigint, started_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS lake_usage_month ON lake_ai_usage(month);
    CREATE INDEX IF NOT EXISTS lake_usage_story ON lake_ai_usage(story_id);
  `);
}

type Raw = {
  id: string;
  kind: "posts" | "projects";
  slug: string;
  version: number;
  published: PostData | ProjectData;
};
export async function categories(db: PoolClient): Promise<Category[]> {
  return (
    (await db.query("SELECT settings->'categories' AS catalog FROM site_config WHERE id=1")).rows[0]
      ?.catalog ?? defaultCategories
  );
}
// Read only the public edition. Translations share one adventure. Never pass the
// CMS row, draft, media links, analytics, credentials or reader data to a provider.
export async function readSource(db: PoolClient, id: string, list?: Category[]) {
  const {
    rows: [row],
  } = await db.query<Raw>(
    "SELECT id,kind,slug,version,published FROM content WHERE id=$1 AND published IS NOT NULL AND deleted_at IS NULL",
    [id],
  );
  if (!row) return null;
  return storySource(row, list ?? (row.kind === "projects" ? [] : await categories(db)));
}
export function storySource(row: Raw, catalog: Category[]) {
  const {id}=row;
  let source: {title:string;locale:string;zone:string;type:string;tags:string[];text:string;series?:string;project?:string}|undefined;
  if (row.kind === "projects") {
    const project = row.published as ProjectData;
    source = {
      title: project.name,
      locale: "zh",
      zone: "indie",
      type: "project",
      tags: project.technologies,
      text: project.description.zh || project.description.en,
    };
  } else {
    for (const locale of ["zh", "en"] as const) {
      const post = (row.published as PostData)[locale];
      if (!post?.title || post.hideFromBlog) continue;
      const category = categoryOf(post.category || "", catalog);
      if (category && !isPublicCategory(category, catalog)) continue;
      const edition = category ? { ...post, category: "@" + categoryIsland(category, catalog) } : post;
      const entry = normalize({ id, slug: row.slug, kind: "posts", published: { [locale]: edition } });
      if (!entry) continue;
      source = {
        title: post.title,
        locale,
        zone: entry.zone,
        type: entry.kind,
        tags: post.tags,
        series: post.series || "",
        project: post.project || "",
        text: post.description + "\n" + post.content,
      };
      break;
    }
  }
  if (!source) return null;
  const { zone, ...identity } = source;
  const digest = createHash("sha256").update(JSON.stringify(identity)).digest("hex");
  return { ...source, zone, digest, version: row.version };
}
export type StorySource = NonNullable<Awaited<ReturnType<typeof readSource>>>;

// Keep older related publications in reach without sending the whole archive.
export function topics(src: StorySource) {
  const keys = src.tags.map((t) => t.trim().toLowerCase()).filter(Boolean);
  if ("series" in src && src.series) keys.push("series/" + src.series.toLowerCase());
  if ("project" in src && src.project) keys.push("project/" + src.project);
  keys.push(
    ...(src.title.toLowerCase().match(/[a-z0-9]{3,}|翻译|摄影|笔记|星空|创业|工具|搜索/g) ?? []),
  );
  return Array.from(new Set(keys));
}

// Within the CMS publication transaction only. No provider I/O or billing here.
// Inactive editions keep their results so republishing does not bill twice.
export async function syncStory(
  db: PoolClient,
  id: string,
  why: "publish" | "remove" | "manual" | "catalog",
  list?: Category[],
) {
  const config: Preferences | undefined = (await db.query("SELECT prefs FROM lake_ai_config WHERE id=1"))
    .rows[0]?.prefs;
  const create = why === "manual" || (why === "publish" && config?.enabled && config.auto);
  if (
    !create &&
    !(await db.query("SELECT 1 FROM lake_stories WHERE content_id=$1 LIMIT 1", [id])).rowCount
  )
    return;
  const source = await readSource(db, id, list);
  await db.query(
    `UPDATE lake_stories SET active=false,version=version+1,
    status=CASE WHEN status IN ('queued','working','budget') THEN 'failed' ELSE status END,
    message=CASE WHEN status IN ('queued','working','budget') THEN '原文已变更，任务停止' ELSE message END
    WHERE content_id=$1 AND active AND digest IS DISTINCT FROM $2`,
    [id, source?.digest ?? null],
  );
  if (!source) return;
  const old = await db.query(
    `UPDATE lake_stories SET active=true, zone=$3,version=version+1,
      status=CASE WHEN status='working' THEN 'failed' ELSE status END,
      message=CASE WHEN status='working' THEN '岛屿变动，已停止采用本次结果' ELSE message END
    WHERE content_id=$1 AND digest=$2 AND (NOT active OR zone<>$3) RETURNING id`,
    [id, source.digest, source.zone],
  );
  if (!create || old.rowCount) return;
  const r = await db.query(
    `INSERT INTO lake_stories(content_id,digest,title,locale,zone,status,topics)
    VALUES($1,$2,$3,$4,$5,'queued',$6) ON CONFLICT(content_id,digest) DO NOTHING RETURNING id`,
    [id, source.digest, source.title, source.locale, source.zone, topics(source)],
  );
  return r.rows[0]?.id as number | undefined;
}
export async function refreshStories(db: PoolClient) {
  const { rows } = await db.query("SELECT DISTINCT content_id FROM lake_stories ORDER BY content_id");
  if (!rows.length) return;
  const list = await categories(db);
  for (const { content_id } of rows) await syncStory(db, content_id, "catalog", list);
}

export async function precedents(
  db: PoolClient,
  id: string,
  source: StorySource,
): Promise<Precedent[]> {
  return (
    await db.query(
      `SELECT ref,title AS subject,result->'zh'->>'npc' AS npc,
      result->'zh'->>'thread' AS thread, result->'zh'->>'ending' AS ending,
      result->>'tool' AS tool, topics && $4::text[] AS "sameSeries" FROM lake_stories
      WHERE active AND status='live' AND content_id<>$1 AND (zone=$2 OR topics && $3::text[])
      ORDER BY "sameSeries" DESC,(topics && $3::text[]) DESC,(zone=$2) DESC,updated_at DESC,id DESC LIMIT 12`,
      [
        id,
        source.zone,
        topics(source),
        "series" in source && source.series ? ["series/" + source.series.toLowerCase()] : [],
      ],
    )
  ).rows;
}
