import { siteConfig } from "@/lib/site-config";
import { DATA as base } from "@/data/site";
import { getPostCards } from "@/lib/posts";

export const dynamic = "force-dynamic";

function escapeXml(value: string) {
  return value.replace(
    /[<>&"']/g,
    (character) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[character]!,
  );
}

export async function GET(request: Request) {
  const lang = new URL(request.url).searchParams.get("lang");
  const locale = lang === "zh" ? "zh" : "en",
    strict = lang === "en" || lang === "zh";
  const { settings } = await siteConfig(),
    DATA = {
      url: base.url,
      name: settings.name,
      blog: { description: settings[locale].blog },
    };
  const items = (await getPostCards(locale))
    .filter((p) => !p.hideFromFeed && (!strict || p.language === locale))
    .map((post) => {
      const url = escapeXml(
        `${DATA.url}${post.language === "zh" ? "/zh" : ""}/blog/${post.slug}`,
      );
      return `<item>
      <title>${escapeXml(post.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <description>${escapeXml(post.description)}</description>
      <pubDate>${new Date(post.publishedAt || post.date).toUTCString()}</pubDate>
      ${[post.parentCategory, post.category, ...post.tags].filter(Boolean).map((tag) => `<category>${escapeXml(tag)}</category>`).join("")}
    </item>`;
    })
    .join("");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
      <title>${escapeXml(DATA.name)} — Blog</title>
      <link>${escapeXml(DATA.url)}/blog</link>
      <description>${escapeXml(DATA.blog.description)}</description>
      <atom:link href="${escapeXml(DATA.url)}/rss.xml${strict ? "?lang=" + locale : ""}" rel="self" type="application/rss+xml" />
      ${items}
    </channel></rss>`,
    {
      headers: {
        "Content-Type": "application/rss+xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
}
