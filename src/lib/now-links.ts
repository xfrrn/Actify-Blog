import { isPublicCategory, categoryPath, type Category } from "./categories";
import type { Locale } from "./i18n";
import type { SiteSettings } from "./site-config";
import type { Post } from "./posts";

export const nowPages = {
  "/blog": "博客列表",
  "/projects": "作品列表",
  "/notes": "短记",
  "/reader": "读者中心",
} as const;

export type UpdateItem = SiteSettings["zh"]["now"][number];

export function resolveUpdates(
  items: UpdateItem[],
  locale: Locale,
  posts: Pick<Post, "slug" | "language" | "hideFromBlog">[],
  projects: { slug: string }[],
  categories: Category[],
) {
  return items.map((item) => {
    let href = item.destination || "";
    if (href.startsWith("/blog/category/") || href === "/lab") {
      const slug =
        href === "/lab" ? "seo" : href.slice("/blog/category/".length);
      href = categoryPath(
        categories.some((c) => c.slug === slug && isPublicCategory(c, categories)) ? slug : "",
        locale,
      );
    } else if (href.startsWith("/blog/")) {
      const post = posts.find(
        (p) => !p.hideFromBlog && "/blog/" + p.slug === href,
      );
      href = post ? (post.language === "zh" ? "/zh" : "") + href : "";
    } else if (href.startsWith("/projects/")) {
      if (!projects.some((p) => "/projects/" + p.slug === href)) href = "";
    } else if (href === "/blog" && locale === "zh") {
      href = "/zh/blog";
    } else if (!Object.hasOwn(nowPages, href) && !href.startsWith("https://")) {
      href = "";
    }
    return { ...item, href };
  });
}
export type ResolvedUpdate = ReturnType<typeof resolveUpdates>[number];
