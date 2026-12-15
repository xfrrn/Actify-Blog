import { database } from "./cms-db.ts";
import { isNote } from "./notes.ts";

export type Metric = "reads" | "visits" | "likes" | "comments" | "readers";
export type Day = Record<Metric, number> & { date: string; jumps: number; replies: number };
export type Ranked = {
  type: "article" | "note" | "project";
  url: string;
  title: string;
  views: number;
  comments: number;
  likes: number;
};
export type Report = {
  days: Day[];
  audience: { total: number; subscribed: number; legacy: number; saved: number; queue: number };
  top: Ranked[];
};
type Row = Omit<Ranked, "type" | "url"> & {
  kind: "posts" | "projects";
  slug: string;
  zh: boolean;
  note: boolean;
  tags: string[];
  category: string;
};
export const periods = [7, 28, 90] as const;
export type Period = (typeof periods)[number];
export function periodFor(input: unknown): Period {
  return periods.find((n) => String(n) === input) ?? 28;
}

// The two periods share one snapshot. Keep all days, including quiet days, so a
// point at the same offset in the preceding period is always comparable.
export async function insights(span: Period): Promise<Report> {
  const db = await database();
  const {
    rows: [report],
  } = await db.query<Omit<Report, "top"> & { top: Row[] }>(
    `
    WITH window_end AS (
      SELECT (now() AT TIME ZONE 'Asia/Shanghai')::date AS today, $1::int AS span
    ), bounds AS (
      SELECT today, today - span + 1 AS start, today - span*2 + 1 AS first_day FROM window_end
    ), interactions AS (
      SELECT content_id,day,event,n,0 AS replies FROM article_stats,bounds
        WHERE day BETWEEN first_day AND today
      UNION ALL
      SELECT c.content_id, (c.created_at AT TIME ZONE 'Asia/Shanghai')::date,
        'comment',1,(c.parent IS NOT NULL)::int
      FROM comments c CROSS JOIN bounds
      WHERE c.status='published' AND NOT c.by_owner
        AND c.created_at >= (first_day::timestamp AT TIME ZONE 'Asia/Shanghai')
        AND c.created_at < ((today+1)::timestamp AT TIME ZONE 'Asia/Shanghai')
        AND (c.parent IS NULL OR EXISTS (
          SELECT FROM comments p WHERE p.id=c.parent AND p.parent IS NULL
            AND p.content_id=c.content_id AND p.locale=c.locale AND p.status='published'
        ))
    ), daily AS (
      SELECT i.day,
        sum(n) FILTER(WHERE event='read' AND a.kind='posts') AS reads,
        sum(n) FILTER(WHERE event='read' AND a.kind='projects') AS visits,
        sum(n) FILTER(WHERE event='helpful') AS likes,
        sum(n) FILTER(WHERE event='project' AND a.kind='posts') AS jumps,
        sum(n) FILTER(WHERE event='comment') AS comments,
        sum(replies) AS replies
      FROM interactions i JOIN content a ON a.id=i.content_id GROUP BY i.day
    ), registrations AS (
      SELECT (registered_at AT TIME ZONE 'Asia/Shanghai')::date AS day,count(*) AS n
      FROM readers,bounds
      WHERE NOT registration_pending AND registered_at >= (first_day::timestamp AT TIME ZONE 'Asia/Shanghai')
      GROUP BY 1
    ), calendar AS (
      SELECT today-i AS day FROM bounds,generate_series(0,today-first_day) i
    ), series AS (
      SELECT day::text AS date,coalesce(reads,0) AS reads,coalesce(visits,0) AS visits,
        coalesce(likes,0) AS likes,coalesce(comments,0) AS comments,coalesce(jumps,0) AS jumps,
        coalesce(replies,0) AS replies,coalesce(r.n,0) AS readers
      FROM calendar LEFT JOIN daily USING(day) LEFT JOIN registrations r USING(day)
    ), popular AS (
      SELECT content_id,coalesce(sum(n) FILTER(WHERE event='read'),0) AS views,
        coalesce(sum(n) FILTER(WHERE event='helpful'),0) AS likes,
        coalesce(sum(n) FILTER(WHERE event='comment'),0) AS comments
      FROM interactions,bounds WHERE day>=start AND event IN ('read','helpful','comment') GROUP BY content_id
    ), items AS (
      SELECT kind,slug,views,likes,comments, published ? 'zh' AS zh,
        CASE WHEN kind='projects' THEN published->>'name' ELSE post->>'title' END AS title,
        post->'note' AS note,post->>'category' AS category,post->'tags' AS tags
      FROM popular JOIN content ON id=content_id
      CROSS JOIN LATERAL (SELECT coalesce(published->'zh',published->'en') AS post) lang
      WHERE deleted_at IS NULL AND published IS NOT NULL
    )
    SELECT (SELECT json_agg(series ORDER BY date) FROM series) AS days,
      (SELECT json_build_object(
        'total',count(*),'subscribed',count(*) FILTER (WHERE subscribed),
        'legacy',count(*) FILTER (WHERE registered_at IS NULL),
        'saved',(SELECT count(*) FROM bookmarks),
        'queue',(SELECT count(*) FROM comments WHERE status IN ('pending','reported'))
      ) FROM readers WHERE NOT registration_pending) AS audience,
      (SELECT coalesce(json_agg(items ORDER BY views DESC,likes DESC,comments DESC,kind,slug),'[]')
        FROM items WHERE title IS NOT NULL) AS top
  `,
    [span],
  );
  // No email addresses, private drafts, comment bodies or full texts enter the dashboard.
  const counts = { article: 0, note: 0, project: 0 };
  const top: Ranked[] = [];
  for (const item of report.top) {
    const { kind, slug, zh, title, views, likes, comments } = item;
    const type =
      kind === "projects"
        ? "project"
        : isNote({
              note: item.note,
              category: item.category || "",
              tags: item.tags || [],
            })
          ? "note"
          : "article";
    if (++counts[type] > 10) continue;
    top.push({
      type,
      url: kind === "projects" ? "/projects/" + slug : (zh ? "/zh/blog/" : "/blog/") + slug,
      title,
      views,
      likes,
      comments,
    });
  }
  return { ...report, top };
}
