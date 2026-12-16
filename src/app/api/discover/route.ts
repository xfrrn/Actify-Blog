import { getLanguage } from "@/lib/server-language";
import { getPostCards, getPostIndex } from "@/lib/posts";
import { getProjects } from "@/lib/projects";
import { database } from "@/lib/cms-db";
export const dynamic = "force-dynamic";
// Project only fields that are already visible on public pages. Never send CMS records.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") || "").trim().slice(0, 100).toLowerCase();
  const { locale } = await getLanguage();
  // The browser matches its own reading history locally. Only send public titles.
  if (params.get("shelf") === "1") {
    const db = await database();
    const { rows } = await db.query<{ slug: string; zh: string | null; en: string | null }>(
      `
      SELECT slug,published->'zh'->>'title' AS zh,published->'en'->>'title' AS en
      FROM content WHERE kind='posts' AND published IS NOT NULL AND deleted_at IS NULL
      ORDER BY coalesce(published->$1::text->>'date',published->'zh'->>'date',published->'en'->>'date') DESC,slug
    `,
      [locale],
    );
    return Response.json(
      rows.map(({ slug, zh, en }) => {
        const language = (locale === "zh" && zh) || !en ? "zh" : "en";
        return {
          type: "blog",
          slug,
          language,
          title: language === "zh" ? zh : en,
          titles: { zh, en },
        };
      }),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const [posts, projects] = await Promise.all([
    q ? getPostIndex(locale) : getPostCards(locale),
    getProjects(locale),
  ]);
  return Response.json(
    [
      ...posts.map((p) => {
        const body = q && "content" in p ? p.content : "";
        const start = q ? body.toLowerCase().indexOf(q) : -1;
        return {
          type: "blog",
          language: p.language,
          date: p.date,
          category: p.category,
          snippet: start < 0 ? "" : body.slice(Math.max(0, start - 35), start + 90),
          slug: p.slug,
          title: p.title,
          keywords: [p.description, p.parentCategory, p.category, ...p.tags].join(" "),
        };
      }),
      ...projects.map((p) => ({
        type: "projects",
        slug: p.slug,
        title: p.name,
        keywords: [p.description, ...p.technologies].join(" "),
      })),
    ].filter(
      (i) =>
        !q ||
        ("snippet" in i && !!i.snippet) ||
        (i.title + " " + i.keywords).toLowerCase().includes(q),
    ),
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
