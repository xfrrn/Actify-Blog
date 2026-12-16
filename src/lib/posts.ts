import { cache } from "react";
import { defaultCategories, postCategory } from "./categories.ts";
import { database } from "./cms-db.ts";
import { publishedContent } from "./cms-store.ts";
import { selectPostTranslations } from "./blog-language.ts";
import { markdownMetadata } from "./markdown.ts";
import type { Locale } from "./i18n";
import type { Translation } from "./cms-types";

// React cache is request-scoped. Never retain publication state across requests.
const postSettings = cache(async () => {
  const db = await database();
  const config = await db.query(
    "SELECT settings->>'tagAliases' AS aliases,settings->'categories' AS categories FROM site_config WHERE id=1",
  );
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
  return { aliases, categories };
});

const fullTextSource = cache(async () => {
  const [settings, entries] = await Promise.all([
    postSettings(),
    publishedContent("posts"),
  ]);
  return { ...settings, entries };
});

type Card = Omit<Translation, "content">;
type Entry<T> = {
  slug: string;
  first_published?: Partial<Record<Locale, string>>;
  published: Partial<Record<Locale, T>>;
};
export function selectPosts<T extends Card>(
  {
    entries,
    aliases,
    categories,
  }: Awaited<ReturnType<typeof postSettings>> & { entries: Entry<T>[] },
  locale: Locale,
) {
  const translations = entries.flatMap((entry) =>
    (Object.entries(entry.published) as [Locale, T][]).map(
      ([language, post]) => ({
        ...post,
        publishedAt: entry.first_published?.[language],
        ...postCategory(post.category, categories, locale),
        tags: [...new Set(post.tags.map((k) => aliases.get(k) || k))],
        languages: Object.keys(entry.published!),
        slug: entry.slug,
        language: language as Locale,
        draft: false,
      }),
    ),
  );
  return selectPostTranslations(translations, locale);
}
export const getPostIndex = cache(async (locale: Locale = "en") =>
  selectPosts(await fullTextSource(), locale),
);

type Size = { wordCount: number; readingMinutes: number };
type Listing = Card & ({ size: Size } | { content: string });

// Skip Markdown transfer on list pages. Old records still work without rewriting
// existing content. A normal publication fills the per-language counts.
export const postSource = cache(async (bodySlug = "") => {
  const db = await database();
  const [settings, { rows }] = await Promise.all([
    postSettings(),
    db.query<Entry<Listing>>(
      `
      SELECT slug, first_published, CASE WHEN slug=$1 OR reading_stats IS NULL OR NOT
        (reading_stats ?& ARRAY(SELECT jsonb_object_keys(published)))
        THEN published ELSE
        (SELECT jsonb_object_agg(lang,(post - 'content') || jsonb_build_object('size', reading_stats -> lang))
         FROM jsonb_each(published) AS items(lang,post)) END AS published
      FROM content WHERE kind='posts' AND deleted_at IS NULL AND published IS NOT NULL
    `,
      [bodySlug],
    ),
  ]);
  return { ...settings, entries: rows };
});
export const getPostCards = cache(
  async (locale: Locale = "en", bodySlug = "") =>
    selectPosts(await postSource(bodySlug), locale),
);
export function withSize<T extends Listing>(post: T) {
  const { wordCount, readingMinutes } =
    "size" in post ? post.size : publishedMetadata(post.content);
  return { ...post, wordCount, readingMinutes };
}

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
  (await getPostCards(locale)).map(withSize),
);
export type Post = Awaited<ReturnType<typeof getPosts>>[number];
export async function getPost(slug: string, locale: Locale = "en") {
  const post = (await getPostCards(locale, slug)).find(
    (post) => post.slug === slug,
  );
  return post && "content" in post ? post : undefined;
}
