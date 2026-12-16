import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-page";
import { noteSql } from "@/lib/admin-notes";
import { database } from "@/lib/cms-db";
import { NewPost } from "@/components/admin/new-post";
import { ChevronRight } from "lucide-react";
import { Scenery, IconTile } from "@/components/admin/scenery";
import { Pixel } from "@/components/lake/frame";
import { siteConfig } from "@/lib/site-config";
import { DeskQueue } from "@/components/admin/desk-queue";
import { PendingSync } from "@/components/admin/shell";
const date = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
export default async function AdminPage() {
  await requireAdminPage();
  const db = await database();
  const [
    { rows: items },
    { rows: jobs },
    { rows: active },
    { settings },
    {
      rows: [feedback],
    },
  ] = await Promise.all([
    db.query(`SELECT id,kind,updated_at, ${noteSql("coalesce(data->'zh',data->'en')")} AS note,published is not null as live,
coalesce(nullif(data->'zh'->>'cover',''),data->'en'->>'cover',data->>'image') cover,
length(coalesce(data->'zh'->>'content',''))+length(coalesce(data->'en'->>'content','')) as chars,coalesce(nullif(data->'zh'->>'title',''),nullif(data->'en'->>'title',''),nullif(data->>'name',''),nullif(left(coalesce(data->'zh'->>'content',data->'en'->>'content'),36),''),'未命名') title,
data IS DISTINCT FROM published AS draft,
CASE WHEN kind='posts' THEN (coalesce(data->'zh'->>'content','')='' OR coalesce(data->'en'->>'content','')='' OR
(SELECT count(DISTINCT locale)=1 FROM (SELECT locale FROM revisions WHERE content_id=content.id AND reason='publish' AND id>(SELECT coalesce(max(id),0) FROM revisions WHERE content_id=content.id AND reason='review') ORDER BY id DESC LIMIT 2) t)) END AS review
FROM content WHERE deleted_at IS NULL ORDER BY updated_at DESC`),
    db.query(
      `SELECT content_id AS id,'posts' kind,locale,due,error,snapshot->>'title' title,${noteSql("snapshot")} AS note FROM schedule ORDER BY due`,
    ),
    db.query(`WITH d AS (SELECT (now() AT TIME ZONE 'Asia/Shanghai')::date AS today),
    edits AS (SELECT (created_at AT TIME ZONE 'Asia/Shanghai')::date AS day FROM revisions WHERE created_at>now()-interval '85 days' UNION ALL SELECT (updated_at::timestamptz AT TIME ZONE 'Asia/Shanghai')::date FROM content WHERE deleted_at IS NULL)
    SELECT (today-i)::text AS day,count(edits.day)::int AS n FROM d CROSS JOIN generate_series(0,83) i LEFT JOIN edits ON edits.day=today-i GROUP BY today,i ORDER BY i DESC`),
    siteConfig(),
    db.query(
      "SELECT (SELECT count(*) FROM feedback WHERE status='pending')+(SELECT count(*) FROM comments WHERE status IN ('pending','reported')) n",
    ),
  ]);
  const drafts = items.filter((v) => v.draft),
    reviews = items.filter((v) => v.review);
  const hero = drafts.find((v) => v.kind === "posts");
  const now = new Date(),
    hour = Number(
      now.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        hourCycle: "h23",
        timeZone: "Asia/Shanghai",
      }),
    );
  const count = (kind: string) =>
    items.filter((v) => v.kind === kind && v.live).length;
  const chars = items.reduce((sum, v) => sum + Number(v.chars), 0);
  function list(title: string, rows: typeof items, empty: string, id: string) {
    return (
      <section className="sheet" id={id}>
        <h2>
          <IconTile i={id === "plan" ? 0 : id === "review" ? 4 : 1} />
          {title}
          {id === "recent" && <Link href="/admin/posts">全部文章 →</Link>}
        </h2>
        {rows.length === 0 ? (
          <p className="studio-empty">{empty}</p>
        ) : id !== "recent" ? (
          <DeskQueue
            rows={rows.map((v) => ({
              id: v.id,
              kind: v.note ? "notes" : v.kind,
              title: v.title,
              time: v.due || v.updated_at,
              locale: v.locale,
              error: v.error,
            }))}
          />
        ) : (
          rows.slice(0, 10).map((v) => (
            <Link
              className="entry"
              href={"/admin/" + (v.note ? "notes" : v.kind) + "/" + v.id}
              key={v.id + (v.locale || "")}
            >
              {v.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={v.cover} alt="" className="thumb" />
              ) : (
                <Pixel
                  kind={
                    v.kind === "projects"
                      ? 0
                      : 1 + (Number.parseInt(v.id.slice(0, 1), 16) % 3)
                  }
                />
              )}
              <div className="min-w-0">
                <span className="truncate block">{v.title}</span>
                <small>
                  {v.note ? "短记" : v.kind === "posts" ? "文章" : "作品"} ·{" "}
                  {v.draft ? (v.live ? "有未发布修改" : "草稿") : "已发布"}{" "}
                  {v.chars > 0
                    ? " · " + v.chars.toLocaleString() + " 字符"
                    : ""}
                </small>
              </div>
              <small>
                {Number.isFinite(Date.parse(v.updated_at))
                  ? date.format(Date.parse(v.updated_at))
                  : "日期未知"}
              </small>
              <ChevronRight size={14} />
            </Link>
          ))
        )}
      </section>
    );
  }
  return (
    <div className="desk dashboard">
      <PendingSync count={Number(feedback.n)} />
      <div className="studio-head">
        <h1 className="admin-title">工作台</h1>
        <Link href="/admin/home">首页定制　↗</Link>
        <a href="/" target="_blank" rel="noreferrer">
          查看网站　↗
        </a>
      </div>
      <section className="studio-welcome">
        <Scenery scene={settings.scene} />
        <div className="welcome-copy">
          <small>
            ✦　
            {now.toLocaleDateString("zh-CN", {
              month: "long",
              day: "numeric",
              weekday: "long",
              timeZone: "Asia/Shanghai",
            })}
            　/　北京
          </small>
          <h2>
            {hour < 5
              ? "夜深了"
              : hour < 12
                ? "早上好"
                : hour < 18
                  ? "下午好"
                  : "晚上好"}
            ，{settings.name}
          </h2>
          <p className="truncate">
            {hero ? "上次写到「" + hero.title + "」" : "今天，想写点什么？"}
          </p>
          <div className="studio-actions">
            {hero && (
              <Link
                href={(hero.note ? "/admin/notes/" : "/admin/posts/") + hero.id}
              >
                继续写作　→
              </Link>
            )}
            {!hero && <Link href="#new-content">开始创作　↓</Link>}
          </div>
        </div>
      </section>
      <section
        id="new-content"
        className="studio-creators"
        aria-label="新建内容"
      >
        <NewPost card />
        <NewPost card type="notes" />
        <NewPost card type="projects" />
      </section>
      <div className="studio-counts">
        {(
          [
            ["待完成", drafts.length, "#draft", 1],
            ["待译或复核", reviews.length, "#review", 4],
            ["排期", jobs.length, "#plan", 2],
            ["待审反馈", feedback.n, "/admin/feedback", 3],
          ] as const
        ).map(([label, n, href, icon]) => (
          <Link className="sheet" href={href} key={label}>
            <IconTile i={icon} />
            {label}
            <strong>{n}</strong>
          </Link>
        ))}
      </div>
      <div className="desk-columns">
        {list(
          "最近编辑",
          items,
          "新建文章、短记或作品后，就能在这里继续编辑。",
          "recent",
        )}
        {list("发布日历", jobs, "在文章编辑器中预约发布。", "plan")}
        {list("继续写作", drafts, "保存过的草稿会留在这里。", "draft")}
        {list("翻译与复核", reviews, "暂时没有待处理的译稿。", "review")}
      </div>
      <div className="desk-columns activity">
        <section className="sheet">
          <h2>
            <IconTile i={2} />
            创作日历 <small>近 84 天 · 北京时间</small>
          </h2>
          <div className="activity-days">
            {active.map((d) => (
              <i
                key={d.day}
                title={d.day + " · " + d.n + " 次记录"}
                data-level={Math.min(3, d.n)}
              />
            ))}
          </div>
          <p className="admin-muted">
            按版本记录和每篇内容的最近编辑日期统计，颜色越亮记录越多。
          </p>
        </section>
        <section className="sheet">
          <h2>
            <IconTile i={0} />
            创作成就
          </h2>
          {(
            [
              ["首篇文章", count("posts")],
              ["首个作品", count("projects")],
              ["写满十万字符", chars / 100000],
            ] as const
          ).map(([k, n]) => (
            <p key={k} className={n >= 1 ? "earned" : "admin-muted"}>
              {n >= 1 ? "✦" : "◇"}　{k}　
              {n >= 1 ? "已达成" : Math.floor(n * 100) + "%"}
            </p>
          ))}
        </section>
      </div>
    </div>
  );
}
