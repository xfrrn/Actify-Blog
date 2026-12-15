import { NextResponse, type NextRequest } from "next/server";
import { languageCookie } from "./lib/i18n";
import { database } from "./lib/cms-db";
export async function proxy(req: NextRequest) {
  const url = req.nextUrl.clone();
  const zh = url.pathname.startsWith("/zh/");
  if (zh) url.pathname = url.pathname.slice(3);
  if (url.pathname === "/lab") {
    url.pathname = (zh ? "/zh" : "") + "/blog/category/seo";
    return NextResponse.redirect(
      new URL(url.pathname + url.search, process.env.SITE_ORIGIN || url.origin),
      301,
    );
  }
  const old = /^\/blog\/([a-z0-9-]+)$/.exec(url.pathname)?.[1];
  if (old) {
    const db = await database();
    const mapping: string =
      (
        await db.query(
          "SELECT settings->>'redirects' urls FROM site_config WHERE id=1",
        )
      ).rows[0]?.urls || "";
    const target = mapping
      .split("\n")
      .map((l) => l.split("=>").map((k) => k.trim()))
      .find(([key]) => key === old)?.[1];
    if (target && /^[a-z0-9-]+$/.test(target)) {
      const post = (
        await db.query(
          "SELECT published ? 'zh' zh,published ? 'en' en FROM content WHERE kind='posts' AND slug=$1 AND published IS NOT NULL AND deleted_at IS NULL AND NOT EXISTS(SELECT 1 FROM content WHERE kind='posts' AND slug=$2)",
          [target, old],
        )
      ).rows[0];
      if (post) {
        url.pathname =
          (post.zh && (zh || !post.en) ? "/zh" : "") + "/blog/" + target;
        return NextResponse.redirect(url, 301);
      }
    }
  }
  if (!zh) return NextResponse.next();

  req.cookies.set(languageCookie, "zh");
  const headers = new Headers(req.headers);
  headers.set("x-actify-language", "zh");
  return NextResponse.rewrite(url, { request: { headers } });
}
export const config = {
  matcher: ["/lab", "/zh/lab", "/zh/blog/:path*", "/blog/:slug", "/zh/world", "/zh/reader"],
};
