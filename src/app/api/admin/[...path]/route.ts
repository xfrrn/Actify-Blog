import { ownerReply } from "@/lib/discussion";
import { postCategory } from "@/lib/categories";
import { desk, editStories } from "@/lib/lake-ai/service";
import { impact } from "@/lib/world/impact";
import { moderate, reviewItem, reviewQueue } from "@/lib/drift/store";
import { bottleDesk, saveRules, testNote } from "@/lib/drift/rules";
import { editMail, mailSettings } from "@/lib/reader-mail";
import { searchMetrics } from "@/lib/search-metrics";
import { siteConfig, saveConfig } from "@/lib/site-config";
import { z } from "zod";
import {
  json,
  apiError,
  checkOrigin,
  readBytes,
  readJson,
} from "@/lib/admin-http";
import {
  requireSession,
  login,
  logout,
  requestToken,
  sessionCookie,
  sessionSeconds,
  clientIp,
  consumeLimit,
} from "@/lib/admin-auth";
import {
  importDraft,
  lockMediaReferences,
  allContent,
  createContent,
  getContent,
  updateContent,
  CmsError,
} from "@/lib/cms-store";
import { database, transaction } from "@/lib/cms-db";
import { deleteMedia, getMedia, listMedia, uploadImage } from "@/lib/media";
import {
  summarizeContent,
  type PostData,
  type ProjectData,
} from "@/lib/cms-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
const edit = z.object({
  version: z.number().int().positive(),
  action: z.enum([
    "save",
    "publish",
    "unpublish",
    "trash",
    "restore",
    "schedule",
    "cancel",
    "checkpoint",
    "review",
    "revert",
  ]),
  due: z.iso.datetime().optional(),
  revision: z.int().positive().optional(),
  slug: z.string().optional(),
  data: z.unknown().optional(),
  locale: z.enum(["en", "zh"]).optional(),
});
const pageNumber = (params: URLSearchParams) =>
  Math.max(
    1,
    Math.min(100000, Number.parseInt(params.get("page") || "1", 10) || 1),
  );
function cookie(token: string, age: number) {
  return `${sessionCookie}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}
async function handle(request: Request, context: Context) {
  try {
    const { path } = await context.params;
    const [section, id] = path;
    if (path.length > 2) throw new CmsError(404, "接口不存在。");
    const method = request.method;
    if (method !== "GET") checkOrigin(request);
    if (section === "login" && method === "POST" && !id) {
      await consumeLimit(`login:${clientIp(request)}`, 10, 600);
      await consumeLimit("login:global", 100, 600);
      const { username, password } = z
        .object({
          username: z.string().min(1).max(128),
          password: z.string().min(1).max(256),
        })
        .parse(await readJson(request, 4096));
      const token = await login(username, password);
      const response = json({ ok: true });
      response.headers.set("Set-Cookie", cookie(token, sessionSeconds));
      return response;
    }
    await requireSession(request);
    if (section === "logout" && method === "POST" && !id) {
      await logout(requestToken(request));
      const response = json({ ok: true });
      response.headers.set("Set-Cookie", cookie("", 0));
      return response;
    }
    if (method !== "GET") await consumeLimit("admin:write", 120, 60);
    if (section === "reader-mail" && !id) {
      if (method === "GET") return json(await mailSettings());
      if (method === "POST") {
        const data = await readJson(request, 2048);
        if (data?.action === "verify") await consumeLimit("admin:qq-verify", 5, 300);
        return json(await editMail(data));
      }
    }
    if (section === "lake" && id === "bottle-rules") {
      if (method === "GET") return json(await bottleDesk());
      if (method === "PATCH") return json(await saveRules(await readJson(request, 64 * 1024)));
      if (method === "POST") return json(await testNote(await readJson(request, 64 * 1024)));
    }
    if (section === "lake" && id === "bottles") {
      if (method === "GET") {
        const q = new URL(request.url).searchParams;
        if (q.has("id")) return json(await reviewItem(q.get("id")));
        return json(await reviewQueue(q.get("status") || "live", pageNumber(q)));
      }
      if (method === "POST") return json(await moderate(await readJson(request, 1024)));
    }
    if (section === "lake" && id === "impact" && method === "POST") {
      return json(await impact(await readJson(request)));
    }
    if (section === "lake" && !id) {
      if (method === "GET") return json(await desk(pageNumber(new URL(request.url).searchParams)));
      if (method === "POST") {
        await editStories(await readJson(request, 8192));
        return json({ ok: true });
      }
    }
    if (section === "settings" && !id) {
      if (method === "GET") return json(await siteConfig());
      if (method === "PATCH")
        return json(await saveConfig(await readJson(request, 256 * 1024)));
    }
    const params = new URL(request.url).searchParams;
    if (section === "experiments" && method === "PATCH") {
      const field = z.string().max(3000);
      const { details, version, key } = z
        .object({
          details: z.object({
            title: field.trim().min(1),
            hypothesis: field,
            target: field,
            start: field,
            end: field,
            baseline: field,
            change: field,
            control: field,
            result: field,
            review: field,
          }),
          version: z.int(),
          key: z.int(),
        })
        .parse(await readJson(request));
      return await transaction(async (db) => {
        await lockMediaReferences(db, details);
        const query = key
          ? await db.query(
              "UPDATE experiments SET details=$1,version=version+1 WHERE id=$2 AND version=$3 RETURNING *",
              [details, key, version],
            )
          : await db.query(
              "INSERT INTO experiments(details) VALUES($1) RETURNING *",
              [details],
            );
        if (!query.rowCount) throw new CmsError(409, "实验已更新，请刷新。");
        return json(query.rows[0]);
      });
    }
    if (section === "comments" && !id && method === "POST") {
      const { parent, body } = z.object({
        parent: z.int().positive().max(2147483647),
        body: z.string().trim().min(1).max(1500).refine((text) => !text.includes("\0")),
      }).parse(await readJson(request, 10000));
      await ownerReply(parent, body);
      return json({ ok: true });
    }
    if (section === "comments" && method === "PATCH") {
      const { key, status } = z
        .object({
          key: z.int().positive(),
          status: z.enum(["published", "hidden"]),
        })
        .parse(await readJson(request));
      await (
        await database()
      ).query("UPDATE comments SET status=$1 WHERE id=$2", [status, key]);
      return json({ ok: true });
    }
    if (section === "search-metrics" && method === "GET" && !id) {
      try {
        return json(await searchMetrics());
      } catch {
        throw new CmsError(
          502,
          "无法读取 SEO-Worker，请检查只读权限及项目范围。",
        );
      }
    }
    if (section === "import" && method === "GET" && !id)
      return json({
        posts: (
          await (
            await database()
          ).query("SELECT slug FROM content WHERE kind='posts'")
        ).rows,
      });
    if (section === "import" && method === "POST" && !id) {
      const { slug, locale, draft } = z
        .object({
          slug: z.string(),
          locale: z.enum(["en", "zh"]),
          draft: z.unknown(),
        })
        .parse(await readJson(request));
      return json(await importDraft(slug, locale, draft));
    }
    if (section === "export" && method === "GET" && !id) {
      const db = await database();
      return json({
        posts: await allContent("posts"),
        projects: await allContent("projects"),
        media: (await db.query("SELECT * FROM media")).rows,
        settings: await siteConfig(),
      });
    }
    if (section === "history" && id && method === "GET") {
      const db = await database(),
        locale = z.enum(["en", "zh"]).parse(params.get("locale"));
      const key = [id, locale];
      if (params.has("revision"))
        return json(
          (
            await db.query(
              "SELECT snapshot FROM revisions WHERE content_id=$1 AND locale=$2 AND id=$3",
              [
                ...key,
                z.coerce
                  .number()
                  .int()
                  .positive()
                  .parse(params.get("revision")),
              ],
            )
          ).rows[0] ?? null,
        );
      return json({
        items: (
          await db.query(
            "SELECT id,version,reason,created_at,snapshot->>'title' title FROM revisions WHERE content_id=$1 AND locale=$2 ORDER BY id DESC",
            key,
          )
        ).rows,
        job:
          (
            await db.query(
              "SELECT due,error FROM schedule WHERE content_id=$1 AND locale=$2",
              key,
            )
          ).rows[0] || null,
      });
    }
    const page = pageNumber(params);
    if (section === "session" && method === "GET" && !id)
      return json({
        pending: (
          await (
            await database()
          ).query(
            "SELECT ((SELECT count(*) FROM feedback WHERE status='pending')+(SELECT count(*) FROM comments WHERE status IN ('pending','reported')))::int AS n",
          )
        ).rows[0].n,
      });
    if (section === "media" && id && method === "GET")
      return json(await getMedia(id));
    if (section === "media" && id && method === "DELETE") {
      return json(await deleteMedia(id));
    }
    if (section === "media" && id && method === "PATCH") {
      // A logical folder is the first segment of the display name. Storage keys never change.
      if (params.get("move") === "1") {
        const { folder, previous } = z
          .object({
            folder: z
              .string()
              .trim()
              .max(40)
              .refine(
                (v) => !/[\\/\p{Cc}]/u.test(v) && v !== "." && v !== "..",
              ),
            previous: z.string().max(296),
          })
          .parse(await readJson(request, 2048));
        const name = (folder ? folder + "/" : "") + previous.split("/").at(-1);
        const moved = await (
          await database()
        ).query(
          "UPDATE media SET name=$1 WHERE id=$2 AND name=$3 RETURNING name",
          [name, id, previous],
        );
        if (!moved.rowCount)
          throw new CmsError(409, "素材已变更，请刷新页面。");
        return json(moved.rows[0]);
      }
      const { alt, previous } = z
        .object({
          alt: z
            .string()
            .max(500)
            .refine((v) => !v.includes("\0")),
          previous: z.string().max(500),
        })
        .parse(await readJson(request, 8192));
      const result = await (
        await database()
      ).query("UPDATE media SET alt=$1 WHERE id=$2 AND alt=$3 RETURNING alt", [
        alt,
        id,
        previous,
      ]);
      if (!result.rowCount) throw new CmsError(409, "素材已变更，请刷新页面。");
      return json(result.rows[0]);
    }
    if (section === "media" && !id) {
      if (method === "GET")
        return json(
          await listMedia(
            page,
            (params.get("q") || "").slice(0, 255),
            params.get("unused") === "true",
            params.get("folder") || "",
          ),
        );
      if (method === "POST") {
        await consumeLimit("admin:upload", 20, 60);
        let name = "image";
        try {
          name = decodeURIComponent(request.headers.get("x-filename") || name);
        } catch {
          throw new CmsError(400, "文件名无效。");
        }
        return json(
          await uploadImage(
            await readBytes(request, 10 * 1024 * 1024),
            name,
            request.headers.get("content-type") || "",
          ),
          201,
        );
      }
    }
    if (section === "feedback" && !id) {
      if (method === "GET") {
        const status = z
          .enum(["pending", "published", "hidden"])
          .parse(params.get("status") || "pending");
        const db = await database();
        return json({
          items: (
            await db.query(
              "SELECT * FROM feedback WHERE status=$1 ORDER BY id DESC LIMIT 20 OFFSET $2",
              [status, (page - 1) * 20],
            )
          ).rows,
          total: (
            await db.query(
              "SELECT count(*)::int AS n FROM feedback WHERE status=$1",
              [status],
            )
          ).rows[0].n,
        });
      }
      if (method === "PATCH") {
        const body = z
          .object({
            id: z.number().int().positive(),
            status: z.enum(["published", "hidden"]),
          })
          .parse(await readJson(request));
        if (
          !(
            await (
              await database()
            ).query("UPDATE feedback SET status=$1 WHERE id=$2", [
              body.status,
              body.id,
            ])
          ).rowCount
        )
          throw new CmsError(404, "反馈不存在。");
        return json({ ok: true });
      }
    }
    if (section === "posts" || section === "projects") {
      const kind = section;
      if (method === "GET" && id) return json(await getContent(kind, id));
      if (method === "POST" && !id) return json(await createContent(kind), 201);
      if (method === "PATCH" && id)
        return json(
          await updateContent(kind, id, edit.parse(await readJson(request))),
        );
      if (method === "GET") {
        const entries = await allContent(kind);
        const query = (params.get("q") || "").toLocaleLowerCase();
        const status = params.get("status") || "all";
        const locale = params.get("locale");
        const category = params.get("category");
        const catalog =
          kind === "posts" ? (await siteConfig()).settings.categories : [];
        const label = (value: string) =>
          postCategory(value, catalog, "zh", true).category;
        const categories = [
          ...new Set(
            kind === "posts"
              ? entries.flatMap((entry) =>
                  !entry.deletedAt
                    ? Object.values(entry.data as PostData)
                        .map((translation) => label(translation.category))
                        .filter(Boolean)
                    : [],
                )
              : [],
          ),
        ].sort();
        const filtered = entries.filter((entry) => {
          if (status === "trash" ? !entry.deletedAt : entry.deletedAt)
            return false;
          if (kind === "posts")
            return Object.entries(entry.data as PostData).some(
              ([lang, post]) => {
                const published = (entry.published as PostData | null)?.[
                  lang as "zh" | "en"
                ];
                return (
                  (!locale || lang === locale) &&
                  (!category || label(post.category) === category) &&
                  post.title.toLocaleLowerCase().includes(query) &&
                  (status !== "published" || !!published) &&
                  (status !== "draft" ||
                    JSON.stringify(post) !== JSON.stringify(published))
                );
              },
            );
          if (status === "published" && !entry.published) return false;
          if (
            status === "draft" &&
            JSON.stringify(entry.data) === JSON.stringify(entry.published)
          )
            return false;
          return (entry.data as ProjectData).name
            .toLocaleLowerCase()
            .includes(query);
        });
        const items = filtered.slice((page - 1) * 20, page * 20);
        return json({
          items:
            params.get("view") === "cards"
              ? items.map(summarizeContent)
              : items,
          total: filtered.length,
          categories,
        });
      }
    }
    throw new CmsError(404, "接口不存在。");
  } catch (error) {
    return apiError(error);
  }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
