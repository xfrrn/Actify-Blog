import { after } from "next/server";
import { cookies } from "next/headers";
import {
  begin,
  finish,
  startSchema,
  finishSchema,
  users,
  usersInput,
} from "@/lib/studio-owner";
import {
  authenticateAgent,
  checkAgentRoute,
  connectionInput,
  connections,
} from "@/lib/mcp-access";
import { ownerReply } from "@/lib/discussion";
import { listPage } from "@/lib/admin-library";
import { desk, editStories } from "@/lib/lake-ai/service";
import { impact } from "@/lib/world/impact";
import { moderate, reviewItem, reviewQueue } from "@/lib/drift/store";
import { bottleDesk, saveRules, testNote } from "@/lib/drift/rules";
import { editMail, mailSettings } from "@/lib/reader-mail";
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
  allContent,
  createContent,
  getContent,
  updateContent,
  CmsError,
} from "@/lib/cms-store";
import { database } from "@/lib/cms-db";
import { deleteMedia, getMedia, listMedia, uploadImage } from "@/lib/media";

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
// Bound the entire form before parsing. The extra bytes cover multipart framing only.
async function receiveImage(request: Request) {
  const limit = 10 * 1024 * 1024;
  const mime = request.headers.get("content-type") || "";
  if (/^multipart\/form-data\s*;/i.test(mime)) {
    const bytes = await readBytes(request, limit + 16 * 1024);
    let form: FormData;
    try {
      form = await new Response(new Uint8Array(bytes), {
        headers: { "Content-Type": mime },
      }).formData();
    } catch {
      throw new CmsError(400, "图片表单不完整，请重新选择图片。");
    }
    const file = form.get("file");
    if (!file || typeof file === "string" || [...form.keys()].length !== 1)
      throw new CmsError(400, "请每次上传一张图片。");
    if (file.size > limit) throw new CmsError(413, "图片不能超过 10MB。");
    return uploadImage(
      Buffer.from(await file.arrayBuffer()),
      file.name,
      file.type,
    );
  }

  // Existing MCP clients and older editor tabs send the image as the raw body.
  let name: string;
  try {
    name = decodeURIComponent(request.headers.get("x-filename") || "image");
  } catch {
    throw new CmsError(400, "文件名无效。");
  }
  return uploadImage(await readBytes(request, limit), name, mime);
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
    if (
      section === "access" &&
      method === "POST" &&
      (id === "start" || id === "verify")
    ) {
      const body = await readJson(request, 2048);
      const session = requestToken(request) || "";
      if (body?.action?.purpose !== "login") await requireSession(request);
      const ip = clientIp(request);
      const scope = body?.action?.purpose === "login" ? "public" : "owner";
      await consumeLimit(
        `studio:${scope}:${id}:${ip}`,
        id === "start" ? 10 : 25,
        600,
      );
      await consumeLimit(
        `studio:${scope}:${id}:all`,
        id === "start" ? 90 : 180,
        600,
      );
      const jar = await cookies();
      const name = "actify-studio-" + scope;
      const options = {
        path: "/api/admin/access",
        httpOnly: true,
        sameSite: "strict" as const,
        secure: process.env.NODE_ENV === "production",
      };
      if (id === "start") {
        const input = startSchema.parse(body);
        const challenge = await begin(input, session, ip);
        if (input.action.purpose === "login") {
          // Public response never discloses who owns the mailbox, even by SMTP latency.
          after(async () => {
            try {
              await challenge.send();
            } catch {
              console.warn("Studio sign-in delivery failed");
            }
          });
        } else await challenge.send();
        jar.set(name, challenge.ticket, { ...options, maxAge: 300 });
        return json({ ok: true });
      }
      const result = await finish(
        finishSchema.parse(body),
        jar.get(name)?.value || "",
        session,
      );
      jar.set(name, "", { ...options, maxAge: 0 });
      if ("grant" in result)
        return json({ grant: result.grant, id: result.id });
      const response = json({ ok: true });
      if (result.token || result.bound)
        response.headers.set(
          "Set-Cookie",
          cookie(result.token || "", result.token ? sessionSeconds : 0),
        );
      return response;
    }
    const bearer = request.headers.get("authorization");
    const agent = bearer ? await authenticateAgent(bearer) : null;
    if (agent) checkAgentRoute(agent.mode, method, section, id);
    else await requireSession(request);
    if (section === "mcp" && !id && method === "POST") {
      await consumeLimit("studio:mcp:" + clientIp(request), 100, 60);
      return json(
        await connections(
          connectionInput.parse(await readJson(request, 1024)),
          requestToken(request)!,
        ),
      );
    }
    if (section === "users" && !id && method === "POST") {
      await consumeLimit("studio:users:" + clientIp(request), 100, 60);
      return json(
        await users(
          usersInput.parse(await readJson(request, 2048)),
          requestToken(request)!,
        ),
      );
    }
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
        if (data?.action === "verify")
          await consumeLimit("admin:qq-verify", 5, 300);
        return json(await editMail(data));
      }
    }
    if (section === "lake" && id === "bottle-rules") {
      if (method === "GET") return json(await bottleDesk());
      if (method === "PATCH")
        return json(await saveRules(await readJson(request, 64 * 1024)));
      if (method === "POST")
        return json(await testNote(await readJson(request, 64 * 1024)));
    }
    if (section === "lake" && id === "bottles") {
      if (method === "GET") {
        const q = new URL(request.url).searchParams;
        if (q.has("id")) return json(await reviewItem(q.get("id")));
        return json(
          await reviewQueue(q.get("status") || "live", pageNumber(q)),
        );
      }
      if (method === "POST")
        return json(await moderate(await readJson(request, 1024)));
    }
    if (section === "lake" && id === "impact" && method === "POST") {
      return json(await impact(await readJson(request)));
    }
    if (section === "lake" && !id) {
      if (method === "GET")
        return json(await desk(pageNumber(new URL(request.url).searchParams)));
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
    if (section === "comments" && !id && method === "POST") {
      const { parent, body } = z
        .object({
          parent: z.int().positive().max(2147483647),
          body: z
            .string()
            .trim()
            .min(1)
            .max(1500)
            .refine((text) => !text.includes("\0")),
        })
        .parse(await readJson(request, 10000));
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
        ...(agent ? { agent } : {}),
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
        return json(await receiveImage(request), 201);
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
      if (method === "POST" && !id)
        return json(
          await createContent(
            kind,
            kind === "posts" && params.get("type") === "note",
          ),
          201,
        );
      if (method === "PATCH" && id) {
        const input = edit.parse(await readJson(request));
        if (
          agent?.mode === "drafts" &&
          !["save", "checkpoint"].includes(input.action)
        )
          throw new CmsError(403, "草稿权限仅限保存和记录版本。");
        return json(await updateContent(kind, id, input));
      }
      if (method === "GET") {
        return json(
          await listPage(kind, params, page, params.get("view") === "cards"),
        );
      }
    }
    throw new CmsError(404, "接口不存在。");
  } catch (error) {
    return apiError(error);
  }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
