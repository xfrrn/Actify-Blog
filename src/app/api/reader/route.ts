import { z } from "zod";
import { cookies } from "next/headers";
import {
  mailEnabled,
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
async function session() {
  return (await cookies()).get(name)?.value || "";
}
const token = z.string().regex(/^[a-f0-9]{64}$/);
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("request"),
    locale: localeSchema,
    email: z.email().max(254).toLowerCase(),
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
  return json({ enabled: mailEnabled(), profile: s ? await reader(s) : null });
}
export async function POST(req: Request) {
  try {
    const body = schema.parse(await readJson(req, 4096)),
      s = await session();
    await consumeLimit("reader:" + clientIp(req), 100, 60);
    if (body.action === "request") {
      if (!mailEnabled()) return json({ error: "Email disabled" }, 503);
      await consumeLimit("reader:ip:" + clientIp(req), 6, 900);
      await consumeLimit(
        "reader:email:" + createHash("sha256").update(body.email).digest("hex"),
        2,
        900,
      );
      try {
        await issueLogin(body.email, body.locale);
      } catch {
        return json({ error: "Email not delivered" }, 503);
      }
    } else if (body.action === "login") {
      (await cookies()).set(name, await redeem(body.token), {
        httpOnly: true,
        sameSite: "lax",
        secure: true,
        maxAge: 2592000,
        path: "/",
      });
    } else if (body.action === "logout") {
      await revoke(s);
      (await cookies()).delete(name);
    } else if (body.action === "unsubscribe") await unsubscribe(body.token);
    else {
      const profile = s && (await reader(s));
      if (!profile) return json({ error: "Sign in" }, 401);
      const db = await database();
      if (body.action === "subscribe")
        await db.query(
          "UPDATE readers SET locale=$1,topic=$2,subscribed=$3 WHERE id=$4",
          [body.locale, body.topic, body.enabled, profile.id],
        );
      else if (body.enabled)
        await db.query(
          "INSERT INTO bookmarks(reader_id,slug) SELECT $1,slug FROM content WHERE kind='posts' AND slug=$2 AND published IS NOT NULL AND deleted_at IS NULL ON CONFLICT DO NOTHING",
          [profile.id, body.slug],
        );
      else
        await db.query("DELETE FROM bookmarks WHERE reader_id=$1 AND slug=$2", [
          profile.id,
          body.slug,
        ]);
    }
    return json({ ok: true });
  } catch (e) {
    return apiError(e);
  }
}
