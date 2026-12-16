import { randomUUID } from "node:crypto";
import { readingStats } from "./markdown.ts";
import { database, transaction } from "./cms-db.ts";
import { reservePublished } from "./world/published.ts";
import { syncStory } from "./lake-ai/source.ts";
import {
  postSchema,
  projectSchema,
  slugSchema,
  emptyProject,
  emptyTranslation,
} from "./cms-types.ts";
import type {
  ContentRecord,
  Kind,
  PostData,
  ProjectData,
} from "./cms-types.ts";
import type { Locale } from "./i18n";
import type { PoolClient } from "pg";

export class CmsError extends Error {
  status: number;
  retryAfter?: number;
  constructor(status: number, message: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}
// Protect new references until the writer commits. Deletion holds FOR UPDATE
// on the same row and rechecks all committed sources before touching storage.
export async function lockMediaReferences(db: PoolClient, payload: unknown) {
  const text = JSON.stringify(payload);
  const pattern =
    /[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(?:jpg|png|webp|gif)/g;
  const files = [...new Set(text.match(pattern) ?? [])];
  if (!files.length) return;
  const { rows } = await db.query<{ filename: string }>(
    "SELECT filename FROM media WHERE filename=ANY($1::text[]) ORDER BY filename FOR KEY SHARE",
    [files],
  );
  if (rows.length === files.length) return;
  const present = new Set(rows.map((r) => r.filename));
  const origins = [process.env.R2_PUBLIC_URL, process.env.SITE_ORIGIN]
    .filter(Boolean)
    .map((origin) => origin!.replace(/\/+$/, ""));
  // Ignore unrelated external images, including other sites with UUID names.
  for (const match of text.matchAll(pattern)) {
    if (present.has(match[0])) continue;
    const prefix = text.slice(0, match.index);
    if (
      /(?:^|[\s"'(<])\/media\/$/.test(prefix) ||
      origins.some((origin) => prefix.endsWith(origin + "/media/"))
    )
      throw new CmsError(
        409,
        "内容引用的素材已删除或不存在，请重新选择图片后保存。",
      );
  }
}
type Row = {
  id: string;
  kind: Kind;
  slug: string;
  locked: boolean;
  version: number;
  data: PostData | ProjectData;
  published: PostData | ProjectData | null;
  first_published: Partial<Record<Locale | "project", string>>;
  deleted_at: string | null;
  updated_at: string;
};
function record<K extends Kind>(row: Row): ContentRecord<K> {
  return {
    id: row.id,
    kind: row.kind as K,
    slug: row.slug,
    locked: row.locked,
    version: row.version,
    data: row.data as ContentRecord<K>["data"],
    published: row.published as ContentRecord<K>["published"],
    firstPublished: row.first_published,
    deletedAt: row.deleted_at,
    updatedAt: row.updated_at,
  };
}
export async function getContent<K extends Kind>(
  kind: K,
  id: string,
): Promise<ContentRecord<K>> {
  const {
    rows: [row],
  } = await (
    await database()
  ).query<Row>("SELECT * FROM content WHERE kind = $1 AND id = $2", [kind, id]);
  if (!row) throw new CmsError(404, "内容不存在。");
  return record<K>(row);
}
export async function allContent<K extends Kind>(
  kind: K,
  client?: PoolClient,
): Promise<ContentRecord<K>[]> {
  return (
    await (client || (await database())).query<Row>(
      "SELECT * FROM content WHERE kind = $1 ORDER BY updated_at DESC, id DESC",
      [kind],
    )
  ).rows.map(record<K>);
}
export async function createContent<K extends Kind>(kind: K, note = false) {
  const id = randomUUID();
  const result = await (
    await database()
  ).query<Row>(
    "INSERT INTO content(id, kind, slug, data, updated_at) VALUES ($1, $2, $3, $4, $5) RETURNING *",
    [
      id,
      kind,
      `${note ? "note" : "untitled"}-${id.slice(0, 8)}`,
      JSON.stringify(
        kind === "posts"
          ? {
              zh: note
                ? { ...emptyTranslation(), note: true, hideFromBlog: true }
                : emptyTranslation(),
            }
          : emptyProject(),
      ),
      new Date().toISOString(),
    ],
  );
  return record<K>(result.rows[0]);
}
export async function updateContent<K extends Kind>(
  kind: K,
  id: string,
  input: {
    version: number;
    action: string;
    slug?: string;
    data?: unknown;
    locale?: "zh" | "en";
    due?: string;
    revision?: number;
    source?: "mcp";
  },
) {
  try {
    return await transaction(async (db) => {
      const {
        rows: [row],
      } = await db.query<Row>(
        "SELECT * FROM content WHERE kind=$1 AND id=$2 FOR UPDATE",
        [kind, id],
      );
      if (!row) throw new CmsError(404, "内容不存在。");
      const entry = record<K>(row);
      if (entry.version !== input.version)
        throw new CmsError(
          409,
          "此内容已在另一个页面更新。你的输入仍保留，请复制修改后重新载入。",
        );
      if (entry.deletedAt && input.action !== "restore")
        throw new CmsError(409, "请先从回收站恢复内容。");
      let { slug, data, published, deletedAt, locked } = entry;
      const locale = input.locale;
      const draft = locale ? (data as PostData)[locale] : undefined;
      async function checkpoint(reason: string, snapshot = draft) {
        if (!snapshot || kind !== "posts" || !locale)
          throw new CmsError(400, "请先保存该语言的草稿。");
        await db.query(
          "INSERT INTO revisions(content_id,locale,version,reason,snapshot) VALUES($1,$2,$3,$4,$5)",
          [id, locale, row.version, reason, snapshot],
        );
      }
      if (input.action === "checkpoint" || input.action === "review") {
        if (
          input.action === "review" &&
          (!(data as PostData).zh?.content || !(data as PostData).en?.content)
        )
          throw new CmsError(400, "需先完成双语草稿。");
        await checkpoint(input.action);
      } else if (input.action === "revert") {
        const previous = (
          await db.query(
            "SELECT snapshot FROM revisions WHERE content_id=$1 AND locale=$2 AND id=$3",
            [id, locale, input.revision],
          )
        ).rows[0];
        if (!locale || !previous) throw new CmsError(404, "历史版本不存在。");
        await checkpoint("before_restore");
        data = postSchema.parse({
          ...data,
          [locale]: previous.snapshot,
        }) as typeof data;
      } else if (input.action === "schedule" || input.action === "cancel") {
        if (kind !== "posts" || !locale || !draft)
          throw new CmsError(400, "请先创建译稿。");
        if (input.action === "schedule") {
          if (!input.due || !(Date.parse(input.due) > Date.now()))
            throw new CmsError(400, "请选择未来的时间。");
          if (
            !draft.title.trim() ||
            !draft.description.trim() ||
            !draft.date ||
            !draft.content.trim()
          )
            throw new CmsError(400, "请补全标题、摘要、日期与正文。");
          await checkpoint("schedule");
          await db.query(
            "INSERT INTO schedule(content_id,locale,due,slug,snapshot) VALUES($1,$2,$3,$4,$5) ON CONFLICT(content_id,locale) DO UPDATE SET due=excluded.due,slug=excluded.slug,snapshot=excluded.snapshot,error=NULL",
            [id, locale, input.due, slug, draft],
          );
        } else
          await db.query(
            "DELETE FROM schedule WHERE content_id=$1 AND locale=$2",
            [id, locale],
          );
      } else if (input.action === "save") {
        slug = slugSchema.parse(input.slug);
        if (entry.locked && slug !== entry.slug)
          throw new CmsError(400, "首次发布后不能修改文章地址。");
        data = (kind === "posts" ? postSchema : projectSchema).parse(
          input.data,
        ) as typeof data;
        await lockMediaReferences(db, data);
        if (input.source === "mcp" && kind === "posts" && locale) {
          if (draft) await checkpoint("before_mcp");
          await checkpoint("mcp", (data as PostData)[locale]);
        }
      } else if (input.action === "publish") {
        if (kind === "posts") {
          const locale = input.locale;
          if (!locale) throw new CmsError(400, "请选择发布语言。");
          const draft = (data as PostData)[locale];
          if (
            !draft?.title.trim() ||
            !draft.description.trim() ||
            !draft.content.trim() ||
            !draft.date
          )
            throw new CmsError(400, "发布前请填写标题、摘要、日期和正文。");
          await checkpoint("publish");
          published = { ...published, [locale]: draft } as typeof published;
        } else {
          const project = data as ProjectData;
          if (
            !project.name.trim() ||
            !project.description.zh.trim() ||
            !project.description.en.trim()
          )
            throw new CmsError(400, "请填写作品名称和中英文简介。");
          published = data;
        }
        locked = true;
      } else if (input.action === "unpublish") {
        if (kind === "posts") {
          if (!input.locale) throw new CmsError(400, "请选择撤回语言。");
          const translations = { ...(published as PostData | null) };
          delete translations[input.locale];
          published = (
            Object.keys(translations).length ? translations : null
          ) as typeof published;
        } else published = null;
      } else if (input.action === "trash") {
        deletedAt = new Date().toISOString();
        published = null;
      } else if (input.action === "restore") {
        deletedAt = null; // Restoring never silently republishes withdrawn content.
      } else throw new CmsError(400, "不支持的操作。");
      if (kind === "posts") {
        if (input.action === "trash")
          await db.query("DELETE FROM schedule WHERE content_id=$1", [id]);
        if (["publish", "unpublish"].includes(input.action))
          await db.query(
            "DELETE FROM schedule WHERE content_id=$1 AND locale=$2",
            [id, locale],
          );
        if (["save", "revert"].includes(input.action))
          await db.query(
            "UPDATE schedule SET error='草稿已更改，请重新预约' WHERE content_id=$1 AND (slug<>$2 OR snapshot IS DISTINCT FROM ($3::jsonb -> locale))",
            [id, slug, JSON.stringify(data)],
          );
      }
      const refreshStats =
        kind === "posts" &&
        ["publish", "unpublish", "trash"].includes(input.action);
      const result = await db.query<Row>(
        `UPDATE content SET slug=$1, data=$2, published=$3, deleted_at=$4, locked=$5,
          version=version+1, updated_at=$6,
          first_published=CASE WHEN $10::text IS NULL THEN first_published
            ELSE jsonb_build_object($10::text,now()) || first_published END,
          reading_stats=CASE WHEN $8 THEN $9::jsonb ELSE reading_stats END
          WHERE id=$7 RETURNING *`,
        [
          slug,
          JSON.stringify(data),
          published ? JSON.stringify(published) : null,
          deletedAt,
          locked,
          new Date().toISOString(),
          id,
          refreshStats,
          refreshStats && published
            ? readingStats(published as PostData)
            : null,
          input.action === "publish" ? (kind === "projects" ? "project" : locale) : null,
        ],
      );
      if (published && ["publish", "unpublish"].includes(input.action))
        await reservePublished(db, id);
      if (["publish", "unpublish", "trash"].includes(input.action))
        await syncStory(
          db,
          id,
          input.action === "publish" ? "publish" : "remove",
        );
      return record<K>(result.rows[0]);
    });
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      throw new CmsError(409, "这个地址已被使用，请换一个。");
    throw error;
  }
}

export async function publishedContent<K extends Kind>(kind: K) {
  return (
    await (
      await database()
    ).query<{
      slug: string;
      first_published: Row["first_published"];
      published: NonNullable<ContentRecord<K>["published"]>;
    }>(
      "SELECT slug,published,first_published FROM content WHERE kind = $1 AND deleted_at IS NULL AND published IS NOT NULL",
      [kind],
    )
  ).rows;
}
export async function publishDue() {
  // Match the editor's lock order. A second worker skips rows already in flight.
  return transaction(async (db) => {
    const items = await db.query(
      `SELECT id FROM content c WHERE EXISTS(SELECT 1 FROM schedule s WHERE s.content_id=c.id AND s.error IS NULL AND s.due<=now()) ORDER BY id LIMIT 25 FOR UPDATE SKIP LOCKED`,
    );
    let count = 0;
    for (const { id } of items.rows) {
      const jobs = await db.query(
        "SELECT locale FROM schedule WHERE content_id=$1 AND due<=now() AND error IS NULL FOR UPDATE",
        [id],
      );
      for (const { locale } of jobs.rows) {
        const result = await db.query(
          `UPDATE content c SET first_published=jsonb_build_object(s.locale,now()) || c.first_published,
          published=coalesce(c.published,'{}'::jsonb)||jsonb_build_object(s.locale,s.snapshot),locked=true,version=version+1,updated_at=$3
        FROM schedule s WHERE c.id=s.content_id AND c.id=$1 AND s.locale=$2 AND c.slug=s.slug AND c.data->s.locale=s.snapshot AND c.deleted_at IS NULL AND c.kind='posts' RETURNING c.version,c.published`,
          [id, locale, new Date().toISOString()],
        );
        if (!result.rowCount) {
          await db.query(
            "UPDATE schedule SET error='草稿不匹配，请检查' WHERE content_id=$1 AND locale=$2",
            [id, locale],
          );
          continue;
        }
        await db.query("UPDATE content SET reading_stats=$1 WHERE id=$2", [
          readingStats(result.rows[0].published),
          id,
        ]);
        await db.query(
          "INSERT INTO revisions(content_id,locale,version,reason,snapshot) SELECT content_id,locale,$3,'publish',snapshot FROM schedule WHERE content_id=$1 AND locale=$2",
          [id, locale, result.rows[0].version - 1],
        );
        await db.query(
          "DELETE FROM schedule WHERE content_id=$1 AND locale=$2",
          [id, locale],
        );
        await reservePublished(db, id);
        await syncStory(db, id, "publish");
        count++;
      }
    }
    return count;
  });
}
export async function importDraft(
  slug: string,
  locale: "zh" | "en",
  draft: unknown,
  source = "import",
) {
  const data = postSchema.parse({ [locale]: draft });
  return transaction(async (db) => {
    await lockMediaReferences(db, data);
    const result = await db.query(
      "INSERT INTO content(id,kind,slug,data,updated_at) VALUES($1,'posts',$2,$3,$4) ON CONFLICT(kind,slug) DO NOTHING RETURNING id",
      [randomUUID(), slugSchema.parse(slug), data, new Date().toISOString()],
    );
    if (result.rowCount)
      await db.query(
        "INSERT INTO revisions(content_id,locale,version,reason,snapshot) VALUES($1,$2,1,$3,$4)",
        [result.rows[0].id, locale, source, data[locale]],
      );
    return { created: !!result.rowCount, id: result.rows[0]?.id };
  });
}
