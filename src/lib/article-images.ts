import { database } from "./cms-db.ts";

type Dimensions = { width: number; height: number };

// Media URLs contain a generated file name. Resolve all matching originals
// together and never contact remote URLs found in Markdown.
export async function articleImages(cover: string, content: string) {
  const sizes = new Map<string, Dimensions>();
  const pattern =
    /\/media\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(?:jpg|png|webp|gif))/g;
  const files = new Set<string>();
  for (const match of (cover + "\n" + content).matchAll(pattern))
    files.add(match[1]);
  if (!files.size) return sizes;
  const { rows } = await (
    await database()
  ).query<Dimensions & { url: string; filename: string }>(
    "SELECT filename,url,width,height FROM media WHERE filename=ANY($1::text[])",
    [[...files]],
  );
  for (const { filename, url, width, height } of rows) {
    if (width <= 0 || height <= 0) continue;
    const path = "/media/" + filename;
    sizes.set(path, { width, height });
    if (url) sizes.set(url, { width, height });
  }
  return sizes;
}
