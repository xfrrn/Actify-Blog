import { z } from "zod";
import { cookies } from "next/headers";
import {
  mailEnabled,
  requestCode,
  verifyCode,
  issueLogin,
  redeem,
  revoke,
  reader,
  unsubscribe,
} from "@/lib/readers";
import { json, apiError, readJson } from "@/lib/admin-http";
import { clientIp, consumeLimit } from "@/lib/admin-auth";
import { database } from "@/lib/cms-db";
import { localeSchema, slugSchema } from "@/lib/cms-types";
import { createHash } from "node:crypto";
const name = "actify-reader";
const challenge = "actify-reader-challenge";
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
async function session() {
  return (await cookies()).get(name)?.value || "";
}
const token = z.string().regex(/^[a-f0-9]{64}$/);
const schema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("code"), email, locale: localeSchema }),
  z.strictObject({ action: z.literal("verify"), email, code: z.string().regex(/^\d{6}$/) }),
  z.object({
    action: z.literal("request"),
    locale: localeSchema,
    email,
  }),
  z.object({ action: z.literal("login"), token }),
  z.object({ action: z.literal("unsubscribe"), token }),
  z.object({ action: z.literal("logout") }),
  z.object({
    action: z.literal("subscribe"),
    locale: localeSchema,
    topic: z.string().trim().max(100),
    enabled: z.boolean(),
  }),
  z.object({
    action: z.literal("bookmark"),
    slug: slugSchema,
    enabled: z.boolean(),
  }),
]);
export async function GET() {
  const s = await session();
  return json({ enabled: await mailEnabled(), profile: s ? await reader(s) : null });
}
export async function POST(req: Request) {
  try {
    const body = schema.parse(await readJson(req, 4096)),
      s = await session();
    await consumeLimit("reader:" + clientIp(req), 100, 60);
    const jar = await cookies();
    const secure = !/^http:\/\/127\.0\.0\.1(:\d+)?$/.test(process.env.SITE_ORIGIN || "");
    if (body.action === "request" || body.action === "code") {
      if (!(await mailEnabled())) return json({ error: "Email disabled" }, 503);
      await consumeLimit("reader:ip:" + clientIp(req), 6, 900);
      await consumeLimit(
        "reader:email:" + createHash("sha256").update(body.email).digest("hex"),
        2,
        900,
      );
      try {
        if (body.action === "code") {
          const ticket = await requestCode(body.email, body.locale);
          jar.set(challenge, ticket, {
            httpOnly: true,
            sameSite: "strict",
            secure,
            path: "/api/reader",
            maxAge: 600,
          });
        } else await issueLogin(body.email, body.locale);
      } catch {
        return json({ error: "Email not delivered" }, 503);
      }
    } else if (body.action === "login" || body.action === "verify") {
      const next =
        body.action === "verify"
          ? await verifyCode(jar.get(challenge)?.value || "", body.email, body.code)
          : await redeem(body.token);
      if (s) await revoke(s);
      jar.set(challenge, "", {
        httpOnly: true,
        sameSite: "strict",
        secure,
        path: "/api/reader",
        maxAge: 0,
      });
      jar.set(name, next, {
        httpOnly: true,
        sameSite: "lax",
        secure,
        maxAge: 2592000,
        path: "/",
      });
    } else if (body.action === "logout") {
      await revoke(s);
      jar.set(name, "", { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 0 });
      jar.set(challenge, "", {
        httpOnly: true,
        sameSite: "strict",
        secure,
        path: "/api/reader",
        maxAge: 0,
      });
    } else if (body.action === "unsubscribe") await unsubscribe(body.token);
    else {
      const profile = s && (await reader(s));
      if (!profile) return json({ error: "Sign in" }, 401);
      const db = await database();
      if (body.action === "subscribe")
        await db.query("UPDATE readers SET locale=$1,topic=$2,subscribed=$3 WHERE id=$4", [
          body.locale,
          body.topic,
          body.enabled,
          profile.id,
        ]);
      else if (body.enabled)
        await db.query(
          "INSERT INTO bookmarks(reader_id,slug) SELECT $1,slug FROM content WHERE kind='posts' AND slug=$2 AND published IS NOT NULL AND deleted_at IS NULL ON CONFLICT DO NOTHING",
          [profile.id, body.slug],
        );
      else
        await db.query("DELETE FROM bookmarks WHERE reader_id=$1 AND slug=$2", [profile.id, body.slug]);
    }
    return json({ ok: true });
  } catch (e) {
    return apiError(e);
  }
}
