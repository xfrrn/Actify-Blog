import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-page";
import { database } from "@/lib/cms-db";
import { NewPost } from "@/components/admin/new-post";
import {
  CalendarClock,
  Languages,
  PencilLine,
  Inbox,
  ChevronRight,
} from "lucide-react";
const date = (value: string) =>
  new Date(value).toLocaleString("zh-CN", {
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
    {
      rows: [feedback],
    },
  ] = await Promise.all([
    db.query(`SELECT id,kind,updated_at,coalesce(nullif(data->'zh'->>'title',''),nullif(data->'en'->>'title',''),nullif(data->>'name',''),'未命名') title,
data IS DISTINCT FROM published AS draft,
CASE WHEN kind='posts' THEN (coalesce(data->'zh'->>'content','')='' OR coalesce(data->'en'->>'content','')='' OR
(SELECT count(DISTINCT locale)=1 FROM (SELECT locale FROM revisions WHERE content_id=content.id AND reason='publish' AND id>(SELECT coalesce(max(id),0) FROM revisions WHERE content_id=content.id AND reason='review') ORDER BY id DESC LIMIT 2) t)) END AS review
FROM content WHERE deleted_at IS NULL ORDER BY updated_at DESC`),
    db.query(
      "SELECT content_id AS id,'posts' kind,locale,due,error,snapshot->>'title' title FROM schedule ORDER BY due",
    ),
    db.query(
      "SELECT (SELECT count(*) FROM feedback WHERE status='pending')+(SELECT count(*) FROM comments WHERE status IN ('pending','reported')) n",
    ),
  ]);
  const drafts = items.filter((v) => v.draft),
    reviews = items.filter((v) => v.review);
  function list(title: string, rows: typeof items, empty: string, id: string) {
    return (
      <section className="sheet" id={id}>
        <h2>{title}</h2>
        {rows.length === 0 ? (
          <p className="studio-empty">{empty}</p>
        ) : (
          (id === "recent" ? rows.slice(0, 10) : rows).map((v) => (
            <Link
              className="entry"
              href={"/admin/" + v.kind + "/" + v.id}
              key={v.id + (v.locale || "")}
            >
              <span className="truncate">{v.title}</span>
              <small>
                {v.error ||
                  (v.due ? v.locale + " · " + date(v.due) : date(v.updated_at))}
              </small>
              <ChevronRight size={14} />
            </Link>
          ))
        )}
      </section>
    );
  }
  return (
    <div className="desk">
      <div className="studio-head">
        <h1 className="admin-title">工作台</h1>
        <small>北京时间</small>
      </div>
      <section className="studio-welcome">
        <div>
          <small>ACTIFY　/　FIELD JOURNAL</small>
          <h2>今天，想写点什么？</h2>
          <div className="flex gap-3">
            <NewPost />
            <NewPost note />
          </div>
        </div>
        <div className="studio-land" aria-hidden="true">
          <i />
          <b />
        </div>
      </section>
      <div className="studio-counts">
        {(
          [
            ["待完成", drafts.length, "#draft", PencilLine],
            ["待译或复核", reviews.length, "#review", Languages],
            ["排期", jobs.length, "#plan", CalendarClock],
            ["待审反馈", feedback.n, "/admin/feedback", Inbox],
          ] as const
        ).map(([label, n, href, Icon]) => (
          <Link className="sheet" href={href} key={label}>
            <Icon size={19} />
            {label}
            <strong>{n}</strong>
          </Link>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {list("继续写作", drafts, "保存过的草稿会留在这里。", "draft")}
        {list("发布日历", jobs, "在文章编辑器中预约发布。", "plan")}
        {list("最近更新", items, "还没有文章或作品。", "recent")}
        {list("翻译与复核", reviews, "暂时没有待处理的译稿。", "review")}
      </div>
    </div>
  );
}
