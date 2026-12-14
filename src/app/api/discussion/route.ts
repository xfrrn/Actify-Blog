import { z } from "zod";
import { database } from "@/lib/cms-db";
import { consumeLimit, clientIp } from "@/lib/admin-auth";
import { localeSchema, slugSchema } from "@/lib/cms-types";
import { readJson, json, apiError } from "@/lib/admin-http";
import { CmsError } from "@/lib/cms-store";
const schema = z.object({
  slug: slugSchema,
  locale: localeSchema,
  action: z.enum(["comment", "report", "read", "helpful", "project"]),
  parent: z.int().positive().optional(),
  website: z.literal(""),
  author: z.string().trim().min(1).max(60).optional(),
  body: z.string().trim().min(1).max(1500).optional(),
});
export async function POST(req: Request) {
  try {
    const input = schema.parse(await readJson(req, 10000));
    const { action, parent, locale, author, body } = input;
    await consumeLimit(
      "discussion:" + action + ":" + clientIp(req),
      action === "comment" || action === "report" ? 5 : 80,
      60,
    );
    const db = await database();
    const row = (
      await db.query(
        "SELECT id FROM content WHERE kind='posts' AND deleted_at IS NULL AND slug=$1 AND published ? $2",
        [input.slug, locale],
      )
    ).rows[0];
    if (!row) throw new CmsError(404, "Unavailable");
    if (
      parent &&
      !(
        await db.query(
          "SELECT 1 FROM comments WHERE id=$1 AND content_id=$2 AND status='published' AND locale=$3 AND ($4::boolean OR parent IS NULL)",
          [parent, row.id, locale, action === "report"],
        )
      ).rowCount
    )
      throw new CmsError(400, "Invalid comment");
    if (action === "comment") {
      if (!body || !author || body.includes("\0") || author.includes("\0"))
        throw new CmsError(400, "Invalid input");
      await db.query(
        "INSERT INTO comments(content_id,locale,author,body,parent) VALUES($1,$2,$3,$4,$5)",
        [row.id, locale, author, body, parent || null],
      );
    } else if (action === "report") {
      if (!parent) throw new CmsError(400, "Missing comment");
      await db.query(
        "UPDATE comments SET status='reported' WHERE id=$1 AND content_id=$2",
        [parent, row.id],
      );
    } else
      await db.query(
        "INSERT INTO article_stats(content_id,day,event,n) VALUES($1,(now() AT TIME ZONE 'Asia/Shanghai')::date,$2,1) ON CONFLICT(content_id,day,event) DO UPDATE SET n=article_stats.n+1",
        [row.id, action],
      );
    return json({ ok: true });
  } catch (e) {
    return apiError(e);
  }
}
