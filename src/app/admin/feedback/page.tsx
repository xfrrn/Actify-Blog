import Link from "next/link";
import { database } from "@/lib/cms-db";
import { Moderate } from "@/components/admin/moderate";
import { requireAdminPage } from "@/lib/admin-page";
import { FeedbackList } from "@/components/admin/feedback-list";
import { ExternalLink, Mail, Waves } from "lucide-react";
import { Portrait } from "@/components/blog/portrait";
import "./moderation.css";

const filters = { active: "收件箱", review: "待处理", published: "已公开", hidden: "已隐藏" };
export default async function FeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ comments?: string; p?: string }>;
}) {
  await requireAdminPage();
  const { comments = "", p } = await searchParams;
  const filter = Object.hasOwn(filters, comments) ? comments : "active";
  const page = Math.max(1, Math.min(100000, Number.parseInt(p || "1", 10) || 1));
  const { rows } = await (
    await database()
  ).query(
    `
    SELECT c.*,a.slug,a.kind,
      CASE WHEN a.kind='posts' THEN a.published->c.locale->>'title' ELSE a.published->>'name' END title,
      a.deleted_at IS NULL AND a.published IS NOT NULL AND (a.kind='projects' OR a.published ? c.locale) available,
      a.published->c.locale->>'note'='true' note, par.author parent_author,par.status parent_status, left(par.body,90) AS excerpt
    FROM comments c JOIN content a ON c.content_id=a.id LEFT JOIN comments par ON par.id=c.parent
    WHERE CASE $1::text WHEN 'active' THEN c.status!='hidden'
      WHEN 'review' THEN c.status IN ('pending','reported') ELSE c.status=$1 END
    ORDER BY (c.status='published'), c.id DESC LIMIT 21 OFFSET $2`,
    [filter, (page - 1) * 20],
  );
  const url = (n: number) => "/admin/feedback?comments=" + filter + "&p=" + n;
  return (
    <>
      <div className="desk moderation !pb-0">
        <div className="studio-head">
          <h1 className="admin-title">评论与举报</h1>
          <a href="#reader-feedback">
            <Mail size={15} />
            湖畔信箱
          </a>
          <Link href="/admin/lake/bottles">
            <Waves size={16} />
            漂流瓶管理
          </Link>
        </div>
        <section className="sheet">
          <div className="review-channel">
            {Object.entries(filters).map(([key, label]) => (
              <Link
                key={key}
                href={"/admin/feedback?comments=" + key}
                aria-current={key === filter ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </div>
          {!rows.length && <p className="admin-muted">暂无评论</p>}
          {rows.slice(0, 20).map((c) => {
            const project = c.kind === "projects";
            const path =
              (project ? "/projects/" : c.locale === "zh" ? "/zh/blog/" : "/blog/") +
              c.slug +
              "#comments";
            return (
              <div key={c.id} className="review-item wrap-anywhere">
                <Portrait author={c.author} owner={c.by_owner} />
                <div className="flex gap-2 items-center text-sm flex-wrap">
                  <b>{c.author}</b>
                  {c.by_owner && <strong>站长</strong>}
                  {c.parent && <span>回复 {c.parent_author}</span>}
                  <small className="admin-muted">
                    {c.created_at.toLocaleString("zh-CN", {
                      timeZone: "Asia/Shanghai",
                      hour12: false,
                    })}
                  </small>
                  <span className="review-state" data-status={c.status}>
                    {c.status === "published"
                      ? "已公开"
                      : c.status === "reported"
                        ? "举报待审"
                        : c.status === "hidden"
                          ? "已隐藏"
                          : "待审核"}
                  </span>
                </div>
                <small className="admin-muted">
                  {project ? "作品" : c.note ? "短记" : "文章"} · {c.locale} ·{" "}
                  {c.available ? (
                    <Link
                      className="underline"
                      href={path}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {c.title || c.slug} <ExternalLink size={12} className="inline" />
                    </Link>
                  ) : (
                    c.slug + "（未公开）"
                  )}
                  {c.parent && c.parent_status !== "published" && " · 主评论未公开，本回复暂不可见"}
                </small>
                {c.excerpt && <blockquote>{c.excerpt}</blockquote>}
                <p className="my-3 whitespace-pre-wrap">{c.body}</p>
                <Moderate
                  id={c.id}
                  status={c.status}
                  allowReply={c.available && !c.parent && c.status === "published"}
                />
              </div>
            );
          })}
          <nav aria-label="评论分页" className="flex gap-4 mt-2 text-sm">
            {page > 1 && <Link href={url(page - 1)}>上一页</Link>}
            {rows.length > 20 && <Link href={url(page + 1)}>下一页</Link>}
          </nav>
        </section>
      </div>
      <div id="reader-feedback">
        <FeedbackList />
      </div>
    </>
  );
}
