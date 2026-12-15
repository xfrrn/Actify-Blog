import { json, apiError } from "@/lib/admin-http";
import { publishedLake } from "@/lib/world/published";
import { database } from "@/lib/cms-db";
export async function GET(req: Request) {
  try {
    return json(await publishedLake(await database(), new URL(req.url).searchParams.get("lang") === "en"));
  } catch (error) {
    return apiError(error);
  }
}
