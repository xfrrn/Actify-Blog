import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { categoryPath, categoryOf } from "@/lib/categories";
import { Pixel } from "@/components/lake/frame";
import type { Metadata } from "next";
import Link from "next/link";
import { getPosts } from "@/lib/posts";
import {
  filterArchivePosts,
  getArchiveCategories,
  groupArchivePosts,
} from "@/lib/blog-archive";
import { ArchiveTimeline } from "@/components/blog/archive-timeline";
import { PostList } from "@/components/blog/post-list";
import { getLanguage } from "@/lib/server-language";
import { CategoryFilter } from "@/components/blog/category-filter";

export type BlogSearchParams = Promise<{
  category?: string | string[];
  tag?: string | string[];
}>;
const first = (value: string | string[] | undefined) =>
  ((Array.isArray(value) ? value[0] : value) ?? "").trim();

const loadArchive = cache(async (slug: string) => {
  const { data: DATA, t, locale, settings } = await getLanguage();
  const catalog = settings.categories.filter((c) => c.visible);
  const active = catalog.find((c) => c.slug === slug);
  if (slug && !active) {
    if (slug === "seo") redirect(categoryPath("", locale));
    notFound();
  }
  const posts = (await getPosts(locale)).filter((p) => !p.hideFromBlog);
  const title = active ? active[locale] : t.blog;
  const description =
    (locale === "zh" ? active?.description : active?.descriptionEn) ||
    DATA.blog.description;
  return { DATA, t, locale, catalog, active, posts, title, description };
});
type Props = { slug?: string; searchParams: BlogSearchParams };
export async function archiveMetadata({
  slug = "",
  searchParams,
}: Props): Promise<Metadata> {
  const { DATA, t, locale, posts, title, description } =
    await loadArchive(slug);
  const params = await searchParams;
  const canonical = categoryPath(slug, locale);
  const heading = slug ? title + " · " + t.blog : title;
  return {
    title: heading,
    description,
    alternates: {
      canonical,
      languages: { en: categoryPath(slug), "zh-CN": categoryPath(slug, "zh") },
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
    ...((slug && !posts.some((p) => p.categorySlug === slug)) ||
    first(params.category) ||
    first(params.tag)
      ? { robots: { index: false, follow: true } }
      : {}),
  };
}

export async function Archive({ slug = "", searchParams }: Props) {
  const { t, locale, catalog, active, posts, title, description } =
    await loadArchive(slug);
  const params = await searchParams;
  const query = first(params.category);
  const selected = active || categoryOf(query, catalog);
  const category = selected?.[locale] || query;
  const tag = first(params.tag);
  const filtered = filterArchivePosts(posts, category).filter(
    (p) => !tag || p.tags.includes(tag),
  );
  // ponytail: render the whole archive; split by year if its size slows the initial load.
  const groups = groupArchivePosts(filtered, locale);
  const categories = getArchiveCategories(posts);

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
          <p className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
        <Pixel kind={7} />
      </header>

      <CategoryFilter
        catalog={catalog}
        locale={locale}
        categories={categories}
        selected={category}
        total={posts.length}
        tag={tag}
      />
      {posts.length === 0 && !category && !tag ? (
        <div className="border-t pt-6">
          <p className="mb-2 text-muted-foreground">{t.noPosts}</p>
          <Link className="underline underline-offset-4" href="/notes">
            {t.now} →
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-6 flex items-center justify-between gap-3 text-sm text-muted-foreground">
            <p role="status" hidden={!posts.length && !category}>
              {filtered.length}{" "}
              {locale === "en" && filtered.length === 1 ? "post" : t.posts}
              {category && ` · ${category}`}
              {tag && <span className="wrap-anywhere"> · #{tag}</span>}
            </p>
            {(category || tag) && (
              <Link
                href={locale === "zh" ? "/zh/blog" : "/blog"}
                className="shrink-0 underline underline-offset-4 hover:text-foreground"
              >
                {t.clear}
              </Link>
            )}
          </div>

          <ArchiveTimeline
            key={category}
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
                    <PostList
                      locale={locale}
                      posts={group.posts}
                      numbered={false}
                    />
                  </section>
                ))}
              </div>
            ) : (
              <div className="border-l py-8 pl-5 sm:pl-6">
                <h2 className="mb-2 text-base font-medium">
                  {tag
                    ? locale === "zh"
                      ? "没有匹配的文章"
                      : "No matching posts"
                    : category
                      ? t.emptyCategory
                      : t.firstPost}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {category || tag ? t.clearHint : t.emptyHint}
                </p>
              </div>
            )}
          </ArchiveTimeline>
        </>
      )}
    </main>
  );
}
