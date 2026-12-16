import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { categoryPath, categoryOf, isPublicCategory } from "@/lib/categories";
import { Pixel } from "@/components/lake/frame";
import type { Metadata } from "next";
import Link from "next/link";
import { getPostCards, withSize } from "@/lib/posts";
import { ArchivePager, ArchiveSearch } from "@/components/blog/archive-tools";
import {
  type ArchiveParams,
  archiveQuery,
  archiveSlice,
  filterArchivePosts,
  getArchiveCategories,
  groupArchivePosts,
} from "@/lib/blog-archive";
import { ArchiveTimeline } from "@/components/blog/archive-timeline";
import { PostList } from "@/components/blog/post-list";
import { getLanguage } from "@/lib/server-language";
import { CategoryFilter } from "@/components/blog/category-filter";

export type BlogSearchParams = Promise<ArchiveParams>;

const loadArchive = cache(async (slug: string) => {
  const { data: DATA, t, locale, settings } = await getLanguage();
  const catalog = settings.categories.filter((c) => isPublicCategory(c, settings.categories));
  const active = catalog.find((c) => c.slug === slug);
  if (slug && !active) {
    if (slug === "seo") redirect(categoryPath("", locale));
    notFound();
  }
  const posts = (await getPostCards(locale)).filter((p) => !p.hideFromBlog);
  const title = active ? active[locale] : t.blog;
  const description =
    (locale === "zh" ? active?.description : active?.descriptionEn) || DATA.blog.description;
  return { DATA, t, locale, catalog, active, posts, title, description };
});
type Props = { slug?: string; searchParams: BlogSearchParams };
export async function archiveMetadata({ slug = "", searchParams }: Props): Promise<Metadata> {
  const { DATA, t, locale, posts, title, description } = await loadArchive(slug);
  const { page, category, tag, q, year } = archiveQuery(await searchParams);
  const filtered = category || tag || q || year;
  const suffix = page > 1 && !filtered ? "?page=" + page : "";
  const canonical = categoryPath(slug, locale) + suffix;
  const heading = slug ? title + " · " + t.blog : title;
  return {
    title: heading,
    description,
    alternates: {
      canonical,
      languages: { en: categoryPath(slug) + suffix, "zh-CN": categoryPath(slug, "zh") + suffix },
      types: { "application/rss+xml": `${DATA.url}/rss.xml` },
    },
    openGraph: {
      title: `${heading} | ${DATA.name}`,
      description,
      url: canonical,
      locale: locale === "zh" ? "zh_CN" : "en_US",
      images: ["/blog/opengraph-image"],
    },
    twitter: {
      card: "summary_large_image",
      title: `${heading} | ${DATA.name}`,
      description,
      images: ["/blog/opengraph-image"],
    },
    ...((slug && !posts.some((p) => p.categorySlug === slug || p.parentSlug === slug)) || filtered
      ? { robots: { index: false, follow: true } }
      : {}),
  };
}

export async function Archive({ slug = "", searchParams }: Props) {
  const { t, locale, catalog, active, posts, title, description } = await loadArchive(slug);
  const { category: query, tag, year, q, page } = archiveQuery(await searchParams);
  const selected = active || categoryOf(query, catalog);
  const category = selected?.[locale] || query;
  const path = categoryPath(slug, locale);
  const filters = { category: slug ? "" : query, tag, q, year };
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const years = [...new Set(posts.map((p) => p.date.slice(0, 4)))];
  if (year && !years.includes(year)) years.push(year);
  const matches = posts.filter((p) => {
    if ((tag && !p.tags.includes(tag)) || (year && !p.date.startsWith(year))) return false;
    if (!terms.length) return true;
    const text = [p.title, p.description, p.category, p.parentCategory, ...p.tags].join(" ").toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  const filtered = filterArchivePosts(matches, category);
  const { visible, pages } = archiveSlice(filtered, page);
  if (page > pages) notFound();
  const groups = groupArchivePosts(visible.map(withSize), locale);
  const categories = getArchiveCategories(matches);

  return (
    <main id="blog">
      <header className="lake-banner mb-8">
        <div>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
            <a
              href={"/rss.xml?lang=" + locale}
              className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              RSS
            </a>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
        <Pixel kind={7} />
      </header>

      <CategoryFilter
        catalog={catalog}
        locale={locale}
        categories={categories}
        selected={category}
        total={matches.length}
        tag={tag}
        year={year}
        q={q}
      />
      {posts.length === 0 && !category && !tag && !q && !year ? (
        <div className="border-t pt-6">
          <p className="mb-2 text-muted-foreground">{t.noPosts}</p>
          <Link className="underline underline-offset-4" href="/notes">
            {t.now} →
          </Link>
        </div>
      ) : (
        <>
          <ArchiveSearch
            path={path}
            locale={locale}
            years={years}
            query={q}
            year={year}
            category={filters.category}
            tag={tag}
          />
          <div className="mb-6 flex items-center justify-between gap-3 text-sm text-muted-foreground">
            <p role="status" hidden={!posts.length && !category}>
              {filtered.length} {locale === "en" && filtered.length === 1 ? "post" : t.posts}
              {category && ` · ${category}`}
              {tag && <span className="wrap-anywhere"> · #{tag}</span>}
            </p>
            {(category || tag || q || year) && (
              <Link
                href={locale === "zh" ? "/zh/blog" : "/blog"}
                className="shrink-0 underline underline-offset-4 hover:text-foreground"
              >
                {t.clear}
              </Link>
            )}
          </div>

          <ArchiveTimeline
            key={JSON.stringify([category, tag, q, year, page])}
            months={groups.map(({ id, label, posts }) => ({
              id,
              label,
              count: posts.length,
            }))}
          >
            {groups.length ? (
              <div className="space-y-12 border-l pl-5 sm:pl-6">
                {groups.map((group) => (
                  <section
                    key={group.id}
                    id={group.id}
                    aria-labelledby={`${group.id}-heading`}
                    className="relative scroll-mt-28 sm:scroll-mt-12"
                  >
                    <span
                      aria-hidden
                      className="absolute -left-[1.5625rem] top-2 size-2 rounded-full bg-foreground sm:-left-[1.8125rem]"
                    />
                    <h2
                      id={`${group.id}-heading`}
                      className="mb-6 text-lg font-semibold tabular-nums"
                    >
                      {group.label}
                    </h2>
                    <PostList locale={locale} posts={group.posts} numbered={false} />
                  </section>
                ))}
              </div>
            ) : (
              <div className="border-l py-8 pl-5 sm:pl-6">
                <h2 className="mb-2 text-base font-medium">
                  {tag || q || year
                    ? locale === "zh"
                      ? "没有匹配的文章"
                      : "No matching posts"
                    : category
                      ? t.emptyCategory
                      : t.firstPost}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {category || tag || q || year ? t.clearHint : t.emptyHint}
                </p>
              </div>
            )}
          </ArchiveTimeline>
          <ArchivePager locale={locale} path={path} page={page} pages={pages} filters={filters} />
        </>
      )}
    </main>
  );
}
