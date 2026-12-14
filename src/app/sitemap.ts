import { getProjects } from "@/lib/projects";
import type { MetadataRoute } from "next";
import { DATA } from "@/data/site";
import { getPosts } from "@/lib/posts";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return [
    ...["", "/projects", "/blog", "/notes", "/lab"].map((path) => ({ url: `${DATA.url}${path}` })),
    ...(await getProjects("en")).map((project) => ({ url: `${DATA.url}/projects/${project.slug}` })),
    ...(await getPosts()).map((post) => ({
      url: `${DATA.url}/blog/${post.slug}`,
      lastModified: post.updatedAt || post.date,
    })),
  ];
}
