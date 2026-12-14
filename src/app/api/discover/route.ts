import { getLanguage } from "@/lib/server-language";
import { getPosts } from "@/lib/posts";
import { getProjects } from "@/lib/projects";
export const dynamic = "force-dynamic";
// Project only fields that are already visible on public pages. Never send CMS records.
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") || "")
    .trim()
    .slice(0, 100)
    .toLowerCase();
  const { locale } = await getLanguage();
  const [posts, projects] = await Promise.all([
    getPosts(locale),
    getProjects(locale),
  ]);
  return Response.json(
    [
      ...posts.map((p) => ({
        type: "blog",
        language: p.language,
        date: p.date,
        category: p.category,
        snippet:
          q && p.content.toLowerCase().includes(q)
            ? p.content.slice(
                Math.max(0, p.content.toLowerCase().indexOf(q) - 35),
                p.content.toLowerCase().indexOf(q) + 90,
              )
            : "",
        slug: p.slug,
        title: p.title,
        keywords: [p.description, p.category, ...p.tags].join(" "),
      })),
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
