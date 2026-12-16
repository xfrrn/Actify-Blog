import { categoryPath } from "@/lib/categories";
import { postSource, selectPosts } from "@/lib/posts";
import { getProjects } from "@/lib/projects";
import type { MetadataRoute } from "next";
import { DATA } from "@/data/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [source, projects] = await Promise.all([
    postSource(),
    getProjects("en"),
  ]);
  const categories = (["en", "zh"] as const).flatMap((locale) =>
    selectPosts(source, locale)
      .filter((p) => !p.hideFromBlog && p.categorySlug)
      .flatMap((p) => [p.parentSlug, p.categorySlug].filter(Boolean).map((slug) => categoryPath(slug, locale))),
  );
  return [
    ...[
      "",
      "/projects",
      "/blog",
      "/zh/blog",
      "/notes",
      ...new Set(categories),
    ].map((path) => ({
      url: `${DATA.url}${path}`,
    })),
    ...projects.map((project) => ({
      url: `${DATA.url}/projects/${project.slug}`,
    })),
    ...source.entries.flatMap((entry) =>
      Object.entries(entry.published!).map(([locale, post]) => ({
        url: DATA.url + (locale === "zh" ? "/zh" : "") + "/blog/" + entry.slug,
        lastModified: post.updatedAt || post.date,
      })),
    ),
  ];
}
