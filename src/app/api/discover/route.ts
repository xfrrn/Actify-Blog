import { getLanguage } from "@/lib/server-language";
import { getPosts } from "@/lib/posts";
import { getProjects } from "@/lib/projects";
export const dynamic = "force-dynamic";
// Project only fields that are already visible on public pages. Never send CMS records.
export async function GET() {
  const { locale } = await getLanguage();
  const [posts, projects] = await Promise.all([
    getPosts(locale),
    getProjects(locale),
  ]);
  return Response.json(
    [
      ...posts.map((p) => ({
        type: "blog",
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
    ],
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
