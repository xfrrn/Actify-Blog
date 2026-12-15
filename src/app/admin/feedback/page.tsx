import Link from "next/link";
import { database } from "@/lib/cms-db";
import { Moderate } from "@/components/admin/lab";
import { requireAdminPage } from "@/lib/admin-page";
import { FeedbackList } from "@/components/admin/feedback-list";
export default async function FeedbackPage() {
  await requireAdminPage();
  const rows = (
    await (
      await database()
    ).query(
      "SELECT c.*,a.slug FROM comments c JOIN content a ON c.content_id=a.id WHERE c.status!='hidden' ORDER BY (c.status='published'), c.id DESC LIMIT 100",
    )
  ).rows;
  return (
    <>
      <div className="desk !pb-0">
        <Link className="block mb-3 text-sm underline" href="/admin/lake/bottles">星落湖 · 漂流瓶管理与举报 →</Link>
        <section className="sheet">
          <h2>文章评论与举报</h2>
          {!rows.length && <p>暂无评论</p>}
          {rows.map((c) => (
            <div key={c.id} className="border-t py-3 break-all">
              <small>
                {c.slug} · {c.locale} · {c.author} ·{" "}
                {c.status === "published"
                  ? "已公开"
                  : c.status === "reported"
                    ? "举报待审"
                    : "待审核"}
              </small>
              <p className="my-2">{c.body}</p>
              <Moderate id={c.id} />
            </div>
          ))}
        </section>
      </div>
      <FeedbackList />
    </>
  );
}
