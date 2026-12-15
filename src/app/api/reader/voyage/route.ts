import { cookies } from "next/headers";
import { z } from "zod";
import { reader } from "@/lib/readers";
import { apiError, json, readJson } from "@/lib/admin-http";
import { consumeLimit } from "@/lib/admin-auth";
import { database } from "@/lib/cms-db";
import { decode, encode, fileLimit } from "@/lib/world/open/save";
async function session() {
  const token = (await cookies()).get("actify-reader")?.value;
  return token ? await reader(token) : null;
}
export async function GET() {
  try {
    const user = await session();
    if (!user) return json({ error: "Sign in first" }, 401);
    const db = await database();
    const { rows } = await db.query(
      "SELECT revision,profile,updated_at FROM reader_saves WHERE reader_id=$1",
      [user.id],
    );
    return json(rows[0] || { revision: 0, profile: null });
  } catch (error) {
    return apiError(error);
  }
}
export async function POST(req: Request) {
  try {
    const user = await session();
    if (!user) return json({ error: "Sign in first" }, 401);
    const { revision, profile } = z
      .strictObject({ revision: z.int().min(0).max(2147483646), profile: z.unknown() })
      .parse(await readJson(req, fileLimit + 64));
    await consumeLimit("lake:" + user.id, 30, 60);
    let raw;
    try {
      raw = encode(decode(profile));
    } catch {
      return json({ error: "Invalid voyage" }, 400);
    }
    const db = await database();
    const { rows } =
      revision === 0
        ? await db.query(
            "INSERT INTO reader_saves(reader_id,profile) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING revision,updated_at",
            [user.id, raw],
          )
        : await db.query(
            "UPDATE reader_saves SET profile=$2, revision=revision+1,updated_at=now() WHERE reader_id=$1 AND revision=$3 RETURNING revision,updated_at",
            [user.id, raw, revision],
          );
    return rows.length ? json(rows[0]) : json({ error: "Reload the cloud copy before saving" }, 409);
  } catch (error) {
    return apiError(error);
  }
}
