import { database } from "./cms-db.ts";
import { publishedContent } from "./cms-store.ts";
import { selectPostTranslations } from "./blog-language.ts";
import { markdownMetadata } from "./markdown.ts";
import type { Locale } from "./i18n";

export async function getPosts(locale: Locale = "en") {
  const raw: string =
    (
      await (
        await database()
      ).query(
        "SELECT settings->>'tagAliases' AS aliases FROM site_config WHERE id=1",
      )
    ).rows[0]?.aliases || "";
  const aliases = new Map(
    raw
      .split("\n")
      .filter((s) => s.includes("=>"))
      .map((l) => {
        const [a, b] = l.split("=>");
        return [a.trim(), b.trim()];
      }),
  );
  const translations = (await publishedContent("posts")).flatMap((entry) =>
    Object.entries(entry.published!).map(([language, post]) => ({
      ...post,
      tags: [...new Set(post.tags.map((k) => aliases.get(k) || k))],
      languages: Object.keys(entry.published!),
      slug: entry.slug,
      language: language as Locale,
      draft: false,
      ...markdownMetadata(post.content),
    })),
  );
  return selectPostTranslations(translations, locale);
}
export type Post = Awaited<ReturnType<typeof getPosts>>[number];
export async function getPost(slug: string, locale: Locale = "en") {
  return (await getPosts(locale)).find((post) => post.slug === slug);
}
