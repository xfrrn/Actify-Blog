import { database, transaction } from "./cms-db.ts";
import { CmsError } from "./cms-store.ts";
import type { Kind } from "./cms-types.ts";
import type { Locale } from "./i18n.ts";

export type DiscussionTarget = { kind: Kind; slug: string; locale: Locale };
export type Message = {
  id: number;
  author: string;
  body: string;
  owner: boolean;
  at: string;
};
export type Thread = Message & { replies: Message[]; more: boolean };
export type DiscussionPage = {
  threads: Thread[];
  more: boolean;
  total: number;
  helpful: number;
};

const pageSize = 8;
const firstReplies = 3;
// Translations are published independently. A project is published as one bilingual record.
const published = `kind=$1 AND slug=$2 AND deleted_at IS NULL AND published IS NOT NULL
  AND (kind='projects' OR published ? $3)`;
const fields = "id,author,body,by_owner AS owner,created_at AS at";
const values = (t: DiscussionTarget) => [t.kind, t.slug, t.locale];

// Limit roots before joining child pages, so a long conversation won't crowd out the others.
// Keep totals and threads in the same database snapshot, including when the last page is empty.
export async function discussion(t: DiscussionTarget, before?: number): Promise<DiscussionPage> {
  const {
    rows: [page],
  } = await (
    await database()
  ).query<DiscussionPage>(
    `
    WITH source AS (SELECT id FROM content WHERE ${published}),
    roots AS (
      SELECT ${fields} FROM comments WHERE content_id=(SELECT id FROM source)
      AND locale=$3 AND status='published' AND parent IS NULL AND ($4::int IS NULL OR id<$4)
      ORDER BY id DESC LIMIT $5
    )
    SELECT
      coalesce((SELECT json_agg(thread ORDER BY thread.id DESC) FROM (
        SELECT r.*, coalesce((
          SELECT json_agg(child ORDER BY child.id) FROM (
            SELECT ${fields} FROM comments WHERE parent=r.id AND content_id=s.id
              AND locale=$3 AND status='published' ORDER BY id LIMIT $6
          ) child
        ),'[]') replies FROM roots r
      ) thread),'[]') threads,
      (SELECT count(*)::int FROM comments c WHERE c.content_id=s.id AND c.locale=$3 AND c.status='published'
        AND (c.parent IS NULL OR EXISTS (SELECT 1 FROM comments root WHERE root.id=c.parent
          AND root.content_id=s.id AND root.locale=$3 AND root.status='published' AND root.parent IS NULL))) total,
      (SELECT coalesce(sum(n),0)::int FROM article_stats WHERE content_id=s.id AND event='helpful') helpful
    FROM source s`,
    [...values(t), before ?? null, pageSize + 1, firstReplies + 1],
  );
  if (!page) throw new CmsError(404, "Unavailable");
  return {
    ...page,
    more: page.threads.length > pageSize,
    threads: page.threads.slice(0, pageSize).map((r) => ({
      ...r,
      more: r.replies.length > firstReplies,
      replies: r.replies.slice(0, firstReplies),
    })),
  };
}

export async function replies(t: DiscussionTarget, parent: number, after: number) {
  const { rows } = await (
    await database()
  ).query<Message>(
    `
    WITH source AS (SELECT id FROM content WHERE ${published})
    SELECT ${fields} FROM comments WHERE content_id=(SELECT id FROM source) AND locale=$3 AND status='published'
      AND parent=$4 AND id>$5 AND EXISTS(SELECT 1 FROM comments p WHERE p.id=$4
        AND p.content_id=(SELECT id FROM source) AND p.locale=$3 AND p.status='published' AND p.parent IS NULL)
    ORDER BY id LIMIT $6`,
    [...values(t), parent, after, pageSize + 1],
  );
  return { replies: rows.slice(0, pageSize), more: rows.length > pageSize };
}

export type EventType = "comment" | "report" | "read" | "helpful" | "project";
export async function respond(
  input: DiscussionTarget & {
    action: EventType;
    parent?: number;
    author?: string;
    body?: string;
  },
) {
  const { action, locale, parent, author, body } = input;
  if (
    (action === "comment" && (!author || !body)) ||
    (action === "report" && !parent) ||
    (parent && action !== "comment" && action !== "report")
  )
    throw new CmsError(400, "Invalid input");
  return transaction(async (db) => {
    const source = (
      await db.query(`SELECT id FROM content WHERE ${published} FOR SHARE`, values(input))
    ).rows[0];
    if (!source) throw new CmsError(404, "Unavailable");
    if (parent) {
      const { rowCount } = await db.query(
        `
        SELECT id FROM comments c WHERE id=$1 AND content_id=$2 AND locale=$3 AND status='published'
        AND (parent IS NULL OR ($4::boolean AND EXISTS(SELECT 1 FROM comments p
          WHERE p.id=c.parent AND p.content_id=$2 AND p.locale=$3 AND p.status='published' AND p.parent IS NULL)))
        FOR UPDATE`,
        [parent, source.id, locale, action === "report"],
      );
      if (!rowCount) throw new CmsError(409, "Comment unavailable");
    }
    if (action === "comment") {
      await db.query(
        "INSERT INTO comments(content_id,locale,author,body,parent) VALUES($1,$2,$3,$4,$5)",
        [source.id, locale, author, body, parent ?? null],
      );
    } else if (action === "report") {
      await db.query("UPDATE comments SET status='reported' WHERE id=$1", [parent]);
    } else {
      await db.query(
        `INSERT INTO article_stats(content_id,day,event,n) VALUES($1,(now() AT TIME ZONE 'Asia/Shanghai')::date,$2,1)
        ON CONFLICT(content_id,day,event) DO UPDATE SET n=article_stats.n+1`,
        [source.id, action],
      );
    }
  });
}

// Only called after Studio's administrator session and origin have been checked.
export async function ownerReply(parent: number, body: string) {
  const { rowCount } = await (
    await database()
  ).query(
    `
    INSERT INTO comments (content_id,locale,author,body,parent,status,by_owner)
    SELECT c.content_id,c.locale,coalesce(nullif((SELECT settings->>'name' FROM site_config WHERE id=1),''),'Actify'),
      $2,c.id,'published',true
    FROM comments c JOIN content a ON a.id=c.content_id
    WHERE c.id=$1 AND c.status='published' AND c.parent IS NULL
    AND a.deleted_at IS NULL AND a.published IS NOT NULL AND (a.kind='projects' OR a.published ? c.locale)
    FOR SHARE OF c,a`,
    [parent, body],
  );
  if (!rowCount) throw new CmsError(409, "请先公开主评论，并确认对应内容仍在发布中。");
}
