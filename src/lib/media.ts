import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { database, dataDirectory, transaction } from "./cms-db.ts";
import { CmsError } from "./cms-store.ts";
import type { Media } from "./cms-types.ts";
import { deleteR2Image, mediaStorage, writeR2Image } from "./r2.ts";

export async function uploadImage(bytes: Buffer, name: string, mime: string) {
  if (!bytes.length || bytes.length > 10 * 1024 * 1024)
    throw new CmsError(400, "图片不能为空，且不能超过 10MB。");
  const storage = mediaStorage();
  const types = {
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
  };
  let output: Buffer, width: number, height: number, format: keyof typeof types;
  try {
    const decoder = sharp(bytes, {
      animated: true,
      limitInputPixels: 25000000,
    });
    const metadata = await decoder.metadata();
    format = metadata.format as keyof typeof types;
    if (
      !(format in types) ||
      types[format] !== mime ||
      (metadata.pages || 1) > 100
    )
      throw new Error("Invalid format");
    width = metadata.width!;
    height = metadata.pageHeight || metadata.height!;
    output = await decoder.toFormat(format).toBuffer();
    if (output.length > 10 * 1024 * 1024) throw new Error("Image too large");
  } catch {
    throw new CmsError(
      400,
      "请选择有效的 JPEG、PNG、WebP 或 GIF 图片（最大 10MB，动画最多 100 帧）。",
    );
  }
  const id = randomUUID();
  const filename = `${id}.${format === "jpeg" ? "jpg" : format}`;
  const db = await database();
  const path =
    storage === "local" ? join(dataDirectory(), "uploads", filename) : "";
  let url = `/media/${filename}`;
  if (storage === "r2")
    url = await writeR2Image(filename, types[format], output);
  else {
    await mkdir(join(dataDirectory(), "uploads"), {
      recursive: true,
      mode: 0o700,
    });
    await writeFile(path, output, { flag: "wx", mode: 0o600 });
  }
  const media: Media = {
    id,
    filename,
    storage,
    name: name.split(/[\\/]/).pop()?.slice(0, 255) || "image",
    mime: types[format],
    size: output.length,
    width,
    height,
    created_at: new Date().toISOString(),
    url,
  };
  try {
    await db.query(
      "INSERT INTO media(id,filename,name,mime,size,width,height,created_at,storage,url) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
      [
        id,
        filename,
        media.name,
        media.mime,
        media.size,
        width,
        height,
        media.created_at,
        storage,
        url,
      ],
    );
  } catch (error) {
    if (storage === "local") await unlink(path);
    // A rare failed DB insert may leave an unreferenced R2 object; never delete a possibly referenced upload.
    throw error;
  }
  return media;
}
// Use the same definition for the library, unused filter and final delete check.
// Match the stored filename so both /media/ links and public R2 URLs are covered.
const usageSql = `
  SELECT count(*)::int AS uses, array_agg(DISTINCT source ORDER BY source) AS sources FROM (
    SELECT CASE WHEN c.deleted_at IS NOT NULL THEN '回收站'
                WHEN c.kind='projects' THEN '作品'
                WHEN strpos(c.published::text,m.filename)>0 THEN '已发布文章'
                ELSE '文章草稿' END AS source
      FROM content c WHERE strpos(c.data::text,m.filename)>0 OR strpos(c.published::text,m.filename)>0
    UNION ALL SELECT '网站设置' FROM site_config WHERE strpos(settings::text,m.filename)>0
    UNION ALL SELECT '版本历史' FROM revisions WHERE strpos(snapshot::text,m.filename)>0
    UNION ALL SELECT '预约发布' FROM schedule WHERE strpos(snapshot::text,m.filename)>0
    UNION ALL SELECT '实验记录' FROM experiments WHERE strpos(details::text,m.filename)>0
  ) refs`;
const withUsage = (
  source: "media" | "batch",
) => `SELECT m.*,u.uses,coalesce(u.sources,'{}') AS sources
  FROM ${source} m CROSS JOIN LATERAL (${usageSql}) u`;

export async function getMedia(id: string) {
  const {
    rows: [item],
  } = await (
    await database()
  ).query<Media>(withUsage("media") + " WHERE m.id=$1", [id]);
  if (!item) throw new CmsError(404, "素材不存在。");
  return { ...item, url: item.url || "/media/" + item.filename };
}

export async function deleteMedia(id: string) {
  return transaction(async (db) => {
    // The backup CLI holds the exclusive counterpart through the last file copy.
    const guard = await db.query(
      "SELECT pg_try_advisory_xact_lock_shared(816274, 2) AS available",
    );
    if (!guard.rows[0].available)
      throw new CmsError(409, "正在备份素材，请稍后再试。");
    // Serialize concurrent saves and deletes on this asset only. Re-read usage
    // AFTER acquiring the lock, in a fresh READ COMMITTED statement snapshot.
    const locked = await db.query(
      "SELECT id FROM media WHERE id=$1 FOR UPDATE",
      [id],
    );
    if (!locked.rowCount)
      throw new CmsError(404, "素材不存在或已删除，请刷新列表。");
    const {
      rows: [item],
    } = await db.query<Media>(withUsage("media") + " WHERE m.id=$1", [id]);
    if (item.uses !== 0)
      throw new CmsError(
        409,
        "素材仍被" + item.sources?.join("、") + "引用，请先解除引用。",
      );
    if (
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(?:png|webp|jpg|gif)$/.test(
        item.filename,
      )
    )
      throw new CmsError(409, "素材文件名不符合存储规则，已取消删除。");
    // The object key is derived only from the locked record. A failed storage
    // request leaves the row available for retry, even after a lost response.
    if (item.storage === "r2") {
      await deleteR2Image(item.filename, item.url);
    } else if (
      item.storage === "local" &&
      (!item.url || item.url === "/media/" + item.filename)
    ) {
      try {
        await unlink(join(dataDirectory(), "uploads", item.filename));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT")
          throw new CmsError(500, "本地文件删除失败，已保留素材记录。");
      }
    } else throw new CmsError(409, "素材存储位置不一致，已取消删除。");
    await db.query("DELETE FROM media WHERE id=$1", [id]);
    return { deleted: true };
  });
}
export async function listMedia(page = 1, q = "", unused = false, folder = "") {
  const db = await database();
  // In normal browsing only the visible page needs a reference scan. When
  // filtering unused images, reuse the exact same scan for count and results.
  const candidates = unused ? withUsage("media") : "SELECT m.* FROM media m";
  const pageRows = unused ? "SELECT * FROM batch" : withUsage("batch");
  const {
    rows: [result],
  } = await db.query<{ folders: string[]; items: Media[]; total: number }>(
    `WITH matches AS (
       ${candidates}
       WHERE strpos(lower(m.name||' '||m.alt),lower($1))>0
         AND ($2='' OR (strpos(m.name,'/')>0 AND split_part(m.name,'/',1)=$2))
         ${unused ? "AND u.uses=0" : ""}
     ), batch AS (
       SELECT * FROM matches ORDER BY created_at DESC,id DESC LIMIT 24 OFFSET $3
     )
     SELECT ARRAY(SELECT DISTINCT split_part(name,'/',1) folder FROM media WHERE strpos(name,'/')>1 ORDER BY folder) AS folders,
       (SELECT count(*)::int FROM matches) AS total,
       coalesce(json_agg(item ORDER BY item.created_at DESC,item.id DESC),'[]'::json) AS items
     FROM (${pageRows}) item`,
    [q, folder, (page - 1) * 24],
  );
  return {
    ...result,
    items: result.items.map((row) => ({
      ...row,
      url: row.url || "/media/" + row.filename,
    })),
  };
}
