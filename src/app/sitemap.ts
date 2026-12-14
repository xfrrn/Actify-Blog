import { getProjects } from "@/lib/projects";
import type { MetadataRoute } from "next";
import { DATA } from "@/data/site";
import { publishedContent } from "@/lib/cms-store";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return [
    ...["", "/projects", "/blog", "/zh/blog", "/notes", "/lab"].map((path) => ({
      url: `${DATA.url}${path}`,
    })),
    ...(await getProjects("en")).map((project) => ({
      url: `${DATA.url}/projects/${project.slug}`,
    })),
    ...(await publishedContent("posts")).flatMap((entry) =>
      Object.entries(entry.published!).map(([locale, post]) => ({
        url: DATA.url + (locale === "zh" ? "/zh" : "") + "/blog/" + entry.slug,
        lastModified: post.updatedAt || post.date,
      })),
    ),
  ];
}
