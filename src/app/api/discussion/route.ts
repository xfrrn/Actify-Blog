import { z } from "zod";
import { discussion, replies, respond } from "@/lib/discussion";
import { consumeLimit, clientIp } from "@/lib/admin-auth";
import { localeSchema, slugSchema } from "@/lib/cms-types";
import { readJson, json, apiError } from "@/lib/admin-http";
const key = z.int().positive().max(2147483647);
const target = z.object({
  kind: z.enum(["posts", "projects"]).default("posts"),
  slug: slugSchema,
  locale: localeSchema,
});
const schema = target.extend({
  action: z.enum(["comment", "report", "read", "helpful", "project"]),
  parent: key.optional(),
  website: z.literal(""),
  author: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .refine((text) => !text.includes("\0"))
    .optional(),
  body: z
    .string()
    .trim()
    .min(1)
    .max(1500)
    .refine((text) => !text.includes("\0"))
    .optional(),
});
export async function GET(req: Request) {
  try {
    const params = Object.fromEntries(new URL(req.url).searchParams);
    const t = target.parse(params);
    const cursor = z.coerce.number().pipe(key);
    if (params.parent !== undefined)
      return json(await replies(t, cursor.parse(params.parent), cursor.parse(params.after)));
    return json(await discussion(t, cursor.parse(params.before)));
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(req: Request) {
  try {
    const input = schema.parse(await readJson(req, 10000));
    const { action } = input;
    await consumeLimit(
      "discussion:" + action + ":" + clientIp(req),
      action === "comment" || action === "report" ? 5 : 80,
      60,
    );
    await respond(input);
    return json({ ok: true });
  } catch (e) {
    return apiError(e);
  }
}
