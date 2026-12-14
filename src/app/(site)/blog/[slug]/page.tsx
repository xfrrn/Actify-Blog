import { articleImages } from "@/lib/article-images";
import { categoryPath } from "@/lib/categories";
import { Discussion } from "@/components/blog/discussion";
import { database } from "@/lib/cms-db";
import { ReaderActions } from "@/components/lake/discover";
/* eslint-disable @next/next/no-img-element */
import { getLanguage } from "@/lib/server-language";
import { getPostIndex, getPost, publishedMetadata } from "@/lib/posts";
import { formatDate } from "@/lib/utils";
import { getProjects } from "@/lib/projects";
import { ReaderTools } from "@/components/blog/reader-tools";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MarkdownBody } from "@/components/blog/markdown-body";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export async function generateMetadata({
  params,
}: {
  params: Promise<{
    slug: string;
  }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { locale, data: DATA } = await getLanguage();
  const post = await getPost(slug, locale);

  if (!post) {
    notFound();
  }

  const { description } = post,
    title = post.seoTitle || post.title;
  const canonical = (post.language === "zh" ? "/zh" : "") + "/blog/" + slug;
  const languages = Object.fromEntries(
    post.languages.map((l) => [
      l === "zh" ? "zh-CN" : "en",
      (l === "zh" ? "/zh" : "") + "/blog/" + slug,
    ]),
  );
  const image = new URL(
    post.shareImage ||
      post.cover ||
      `${post.language === "zh" ? "/zh" : ""}/blog/${slug}/opengraph-image`,
    DATA.url,
  ).href;

  return {
    title,
    description,
    authors: [{ name: post.author || DATA.name, url: DATA.url }],
    alternates: {
      canonical,
      languages,
      types: { "application/rss+xml": `${DATA.url}/rss.xml` },
    },
    openGraph: {
      title,
      description,
      type: "article",
      locale: post.language === "zh" ? "zh_CN" : "en_US",
      publishedTime: new Date(post.date).toISOString(),
      modifiedTime: new Date(post.updatedAt || post.date).toISOString(),
      authors: [post.author || DATA.name],
      tags: post.tags,
      section: post.category,
      url: `${DATA.url}${post.language === "zh" ? "/zh" : ""}/blog/${slug}`,
      images: [{ url: image, alt: post.coverAlt || title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function Blog({
  params,
}: {
  params: Promise<{
    slug: string;
  }>;
}) {
  const { t, locale, data: DATA } = await getLanguage();
  const { slug } = await params;
  const sortedPosts = await getPostIndex(locale);
  const currentIndex = sortedPosts.findIndex((p) => p.slug === slug);
  const post = sortedPosts[currentIndex];

  if (!post) {
    notFound();
  }

  const { readingMinutes, toc } = publishedMetadata(post.content);
  const [commentsResult, images, projects] = await Promise.all([
    (await database()).query(
      `SELECT c.id,c.body,c.author,c.parent FROM comments c JOIN content a ON a.id=c.content_id LEFT JOIN comments p ON p.id=c.parent WHERE a.slug=$1 AND a.kind='posts' AND c.locale=$2 AND c.status='published' AND (c.parent IS NULL OR p.status='published') ORDER BY coalesce(c.parent,c.id),c.id LIMIT 200`,
      [slug, post.language],
    ),
    articleImages(post.cover, post.content),
    post.project ? getProjects(locale) : [],
  ]);
  const comments = commentsResult.rows;
  const cn = post.language === "zh";
  const series = post.series
    ? sortedPosts
        .filter((p) => p.series === post.series)
        .sort((a, b) => (a.chapter || 0) - (b.chapter || 0))
    : [];
  const project = post.project
    ? projects.find((p) => p.slug === post.project)
    : null;
  const related = sortedPosts
    .filter(
      (p) =>
        p.slug !== post.slug &&
        ((post.project && p.project === post.project) ||
          p.tags.some((k) => post.tags.includes(k))),
    )
    .slice(0, 3);
  const previousPost = currentIndex > 0 ? sortedPosts[currentIndex - 1] : null;
  const nextPost =
    currentIndex < sortedPosts.length - 1
      ? sortedPosts[currentIndex + 1]
      : null;

  const getSlug = (post: (typeof sortedPosts)[0]) => post.slug;

  const jsonLdContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    inLanguage: post.language === "zh" ? "zh-CN" : "en",
    datePublished: post.date,
    dateModified: post.updatedAt || post.date,
    description: post.description,
    image: new URL(
      post.shareImage ||
        post.cover ||
        `${post.language === "zh" ? "/zh" : ""}/blog/${slug}/opengraph-image`,
      DATA.url,
    ).href,
    url: `${DATA.url}${post.language === "zh" ? "/zh" : ""}/blog/${slug}`,
    author: {
      "@type": "Person",
      name: post.author || DATA.name,
      url: DATA.url,
    },
    mainEntityOfPage: `${DATA.url}${post.language === "zh" ? "/zh" : ""}/blog/${slug}`,
    articleSection: post.category,
    keywords: post.tags.join(", "),
    timeRequired: `PT${readingMinutes}M`,
  }).replace(/</g, "\\u003c");

  return (
    <main id="blog" className="min-w-0">
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{
          __html: jsonLdContent,
        }}
      />
      <div className="flex justify-start gap-4 items-center">
        <Link
          href={cn ? "/zh/blog" : "/blog"}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors border border-border rounded-lg px-2 py-1 inline-flex items-center gap-1 mb-6 group"
          aria-label={t.backBlog}
        >
          <ChevronLeft className="size-3 group-hover:-translate-x-px transition-transform" />
          {t.backBlog}
        </Link>
        <ReaderActions slug={slug} />
      </div>
      <div className="flex flex-col gap-4">
        {post.language !== locale && (
          <p className="text-sm text-muted-foreground">
            {post.language === "zh" ? t.originalZh : t.originalEn}
          </p>
        )}
        <h1
          lang={post.language}
          className="title font-semibold text-3xl md:text-4xl tracking-tighter leading-tight wrap-anywhere"
        >
          {post.title}
        </h1>
        <p
          lang={post.language}
          className="text-muted-foreground leading-relaxed wrap-anywhere"
        >
          {post.description}
        </p>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>{post.author || DATA.name}</span>
          <time dateTime={post.date}>{formatDate(post.date, locale)}</time>
          <span>
            {readingMinutes} {t.minRead}
          </span>
          {post.categorySlug ? (
            <Link
              className="hover:underline"
              href={categoryPath(post.categorySlug, locale)}
            >
              {post.category}
            </Link>
          ) : (
            post.category && <span>{post.category}</span>
          )}
          {post.updatedAt && post.updatedAt !== post.date && (
            <span>
              {t.updated}{" "}
              <time dateTime={post.updatedAt}>
                {formatDate(post.updatedAt, locale)}
              </time>
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {post.tags.map((tag) => (
            <Badge key={tag} variant="secondary">
              {tag}
            </Badge>
          ))}
        </div>
      </div>
      {post.cover && (
        <img
          src={post.cover}
          {...images.get(post.cover)}
          decoding="async"
          alt={post.coverAlt || post.title}
          className="mt-6 w-full h-auto rounded-xl border"
        />
      )}
      {toc.length > 0 && (
        <details
          open
          className="article-toc mt-8 border border-border rounded-xl p-4 text-sm"
        >
          <summary className="cursor-pointer font-medium">{t.toc}</summary>
          <nav aria-label={t.toc} className="mt-3">
            <ul className="space-y-2">
              {toc.map((heading) => (
                <li
                  key={heading.id}
                  className={heading.depth === 3 ? "pl-4" : ""}
                >
                  <a
                    href={`#${heading.id}`}
                    className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline wrap-anywhere"
                  >
                    {heading.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </details>
      )}
      <div className="my-6 flex w-full items-center">
        <div
          className="flex-1 h-px bg-border"
          style={{
            maskImage:
              "linear-gradient(90deg, transparent, black 8%, black 92%, transparent)",
            WebkitMaskImage:
              "linear-gradient(90deg, transparent, black 8%, black 92%, transparent)",
          }}
        />
      </div>
      <ReaderTools slug={slug} cn={cn} />
      <article
        lang={post.language}
        className="prose min-w-0 max-w-full text-pretty font-sans leading-relaxed text-foreground/90 dark:prose-invert wrap-anywhere"
      >
        <MarkdownBody content={post.content} images={images} />
      </article>
      {project && (
        <Link
          id="article-project"
          className="lake-more"
          href={"/projects/" + project.slug}
        >
          {cn ? "关联作品" : "Project"} · {project.name} ↗
        </Link>
      )}
      {[series, related].map((list, i) =>
        list.length ? (
          <section className="my-8 border rounded-2xl p-5" key={i}>
            <h2 className="text-lg font-bold">
              {i ? (cn ? "延伸阅读" : "Read next") : post.series}
            </h2>
            {!i && <p>{post.seriesIntro}</p>}
            {list.map((p) => (
              <Link
                key={p.slug}
                className="block py-2"
                href={(p.language === "zh" ? "/zh" : "") + "/blog/" + p.slug}
              >
                {p.slug === post.slug ? "● " : "↗ "}
                {!i && p.chapter ? p.chapter + ". " : ""}
                {p.title}
              </Link>
            ))}
          </section>
        ) : null,
      )}

      <nav aria-label={t.adjacent} className="mt-12 pt-8 max-w-2xl">
        <div className="flex flex-col sm:flex-row justify-between gap-4">
          {previousPost ? (
            <Link
              href={`/blog/${getSlug(previousPost)}`}
              className="group flex-1 flex flex-col gap-1 p-4 rounded-lg border border-border hover:bg-accent/50 transition-colors"
            >
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <ChevronLeft className="size-3" />
                {t.previous}
              </span>
              <span className="text-sm font-medium group-hover:text-foreground transition-colors whitespace-normal wrap-break-word">
                {previousPost.title}
              </span>
            </Link>
          ) : (
            <div className="hidden sm:block flex-1" />
          )}

          {nextPost ? (
            <Link
              href={`/blog/${getSlug(nextPost)}`}
              className="group flex-1 flex flex-col gap-1 p-4 rounded-lg border border-border hover:bg-accent/50 transition-colors text-right"
            >
              <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                {t.next}
                <ChevronRight className="size-3" />
              </span>
              <span className="text-sm font-medium group-hover:text-foreground transition-colors whitespace-normal wrap-break-word">
                {nextPost.title}
              </span>
            </Link>
          ) : (
            <div className="hidden sm:block flex-1" />
          )}
        </div>
      </nav>
      <Discussion slug={slug} locale={post.language} items={comments} />
    </main>
  );
}
