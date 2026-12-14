import { cache } from "react";
import { defaultCategories, postCategory } from "./categories.ts";
import { database } from "./cms-db.ts";
import { publishedContent } from "./cms-store.ts";
import { selectPostTranslations } from "./blog-language.ts";
import { markdownMetadata } from "./markdown.ts";
import type { Locale } from "./i18n";

// React cache is request-scoped. Never retain publication state across requests.
export const postSource = cache(async () => {
  const db = await database();
  const [config, entries] = await Promise.all([
    db.query(
      "SELECT settings->>'tagAliases' AS aliases,settings->'categories' AS categories FROM site_config WHERE id=1",
    ),
    publishedContent("posts"),
  ]);
  const settings = config.rows[0];
  const raw: string = settings?.aliases || "";
  const categories = settings?.categories ?? defaultCategories;
  const aliases = new Map(
    raw
      .split("\n")
      .filter((s) => s.includes("=>"))
      .map((l) => {
        const [a, b] = l.split("=>");
        return [a.trim(), b.trim()];
      }),
  );
  return { entries, aliases, categories };
});

export function selectPosts(
  { entries, aliases, categories }: Awaited<ReturnType<typeof postSource>>,
  locale: Locale,
) {
  const translations = entries.flatMap((entry) =>
    Object.entries(entry.published!).map(([language, post]) => ({
      ...post,
      ...postCategory(post.category, categories, locale),
      tags: [...new Set(post.tags.map((k) => aliases.get(k) || k))],
      languages: Object.keys(entry.published!),
      slug: entry.slug,
      language: language as Locale,
      draft: false,
    })),
  );
  return selectPostTranslations(translations, locale);
}
export const getPostIndex = cache(async (locale: Locale = "en") =>
  selectPosts(await postSource(), locale),
);

// Only pure metadata for published text. Key by exact content so edits take effect
// immediately. Bound both the number of entries and their total input length.
const metadata = new Map<string, ReturnType<typeof markdownMetadata>>();
let units = 0;
export function publishedMetadata(content: string) {
  const hit = metadata.get(content);
  if (hit) {
    metadata.delete(content);
    metadata.set(content, hit);
    return hit;
  }
  const parsed = markdownMetadata(content);
  if (content.length > 100_000 || parsed.toc.length > 256) return parsed;
  while (metadata.size >= 256 || units + content.length > 1_000_000) {
    const oldest = metadata.keys().next().value;
    if (oldest === undefined) break;
    metadata.delete(oldest);
    units -= oldest.length;
  }
  metadata.set(content, parsed);
  units += content.length;
  return parsed;
}

export const getPosts = cache(async (locale: Locale = "en") =>
  (await getPostIndex(locale)).map((post) => ({
    ...post,
    ...publishedMetadata(post.content),
  })),
);
export type Post = Awaited<ReturnType<typeof getPosts>>[number];
export async function getPost(slug: string, locale: Locale = "en") {
  return (await getPostIndex(locale)).find((post) => post.slug === slug);
}
