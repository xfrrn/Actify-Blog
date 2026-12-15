import { SearchPanel } from "@/components/admin/search-panel";
import { requireAdminPage } from "@/lib/admin-page";
import { database } from "@/lib/cms-db";
import { Experiments } from "@/components/admin/lab";
import { getPostIndex } from "@/lib/posts";
import Link from "next/link";
export default async function Page() {
  await requireAdminPage();
  const db = await database(),
    experiments = await db.query("SELECT * FROM experiments ORDER BY id DESC");
  const results =
    await db.query(`WITH calendar AS (SELECT (now() AT TIME ZONE 'Asia/Shanghai')::date AS today)
 SELECT kind,slug,event,sum(n) FILTER(WHERE day>today-28) recent,sum(n) FILTER(WHERE day<=today-28) previous FROM article_stats JOIN content ON content.id=content_id CROSS JOIN calendar WHERE day>today-56 GROUP BY kind,slug,event ORDER BY kind,slug,event`);
  const { rows: trend } = await db.query(
    `SELECT (today-i)::text AS date,sum(n)::int AS reads FROM (SELECT (now() AT TIME ZONE 'Asia/Shanghai')::date today) t CROSS JOIN generate_series(0,27) i LEFT JOIN article_stats ON day=today-i AND event='read' GROUP BY today,i ORDER BY i DESC`,
  );
  const max = Math.max(1, ...trend.map((r) => r.reads || 0));
  const posts = [
    ...(await getPostIndex("zh")).filter((p) => p.language === "zh"),
    ...(await getPostIndex("en")).filter((p) => p.language === "en"),
  ];
  return (
    <div className="desk space-y-5">
      <h1 className="admin-title">SEO 实验室</h1>
      <section className="sheet">
        <h2>阅读趋势 · 近 28 天</h2>
        <div className="trend-chart">
          {trend.map((r) => (
            <div
              key={r.date}
              title={r.date + " · " + (r.reads ?? "无记录")}
              style={{
                height:
                  (r.reads ? Math.max(3, (100 * r.reads) / max) : 1) + "%",
              }}
            />
          ))}
        </div>
        <div className="studio-head">
          <span>{trend[0]?.date}</span>
          <span className="ml-auto">{trend[27]?.date}</span>
        </div>
        {!trend.some((r) => r.reads) && (
          <p className="admin-muted">暂无阅读记录</p>
        )}
      </section>
      <section className="sheet">
        <h2>站内事件 · 最近 28 天 / 前 28 天</h2>
        <p>
          按北京时间汇总。页面打开 4
          秒后可见记一次阅读，重复访问会重复统计。无记录显示未知。
        </p>
        {results.rows.length ? (
          results.rows.map((r) => (
            <div key={r.kind + r.slug + r.event} className="entry">
              {r.kind==="projects"?"作品 / ":""}{r.slug} ·{" "}
              {r.event === "read"
                ? "阅读"
                : r.event === "project"
                  ? "作品跳转"
                  : "有帮助"}
              　{r.recent ?? "未知"} / {r.previous ?? "未知"}
            </div>
          ))
        ) : (
          <p className="studio-empty">暂无事件</p>
        )}
      </section>
      <SearchPanel />
      <section className="sheet">
        <h2>已发布文章检查</h2>
        {posts.length === 0 && <p>暂无文章</p>}
        {posts.map((p) => {
          const issues = [
            posts.some(
              (a) =>
                a.slug !== p.slug &&
                (a.seoTitle || a.title) === (p.seoTitle || p.title),
            ) && "标题重复",
            p.cover && !p.coverAlt && "封面缺说明",
            /!\[(?:图片说明)?\]\(/.test(p.content) && "图片缺说明",
            !posts.some(
              (a) => a.slug !== p.slug && a.content.includes("/blog/" + p.slug),
            ) && "未找到正文入链",
            ...[...p.content.matchAll(/\]\(\/(?:zh\/)?blog\/([a-z0-9-]+)/g)]
              .filter((m) => !posts.some((a) => a.slug === m[1]))
              .map((m) => "失效链接 " + m[1]),
          ].filter(Boolean);
          return (
            <Link
              className="entry flex-wrap"
              key={p.slug + p.language}
              href={(p.language === "zh" ? "/zh" : "") + "/blog/" + p.slug}
            >
              {p.title} · {issues.join("、") || "通过"}
            </Link>
          );
        })}
      </section>
      <section className="sheet">
        <h2>SEO 实验记录 · 仅后台可见</h2>
        <Experiments items={experiments.rows} />
      </section>
    </div>
  );
}
