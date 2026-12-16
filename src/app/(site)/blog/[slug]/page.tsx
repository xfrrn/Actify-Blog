import { PostReading } from "@/components/blog/reading";
import { discussion } from "@/lib/discussion";
import { getLanguage } from "@/lib/server-language";
import { getPostCards, getPost, publishedMetadata } from "@/lib/posts";
import { getProjects } from "@/lib/projects";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";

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
      publishedTime: new Date(post.publishedAt || post.date).toISOString(),
      modifiedTime: new Date(post.updatedAt || post.publishedAt || post.date).toISOString(),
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
  const { t, locale, data: DATA, settings } = await getLanguage();
  const { slug } = await params;
  const sortedPosts = await getPostCards(locale, slug);
  const currentIndex = sortedPosts.findIndex((p) => p.slug === slug);
  const post = sortedPosts[currentIndex];

  if (!post || !("content" in post)) {
    notFound();
  }

  const { readingMinutes } = publishedMetadata(post.content);
  const [page, projects] = await Promise.all([
    discussion({ kind: "posts", slug, locale: post.language }),
    post.project ? getProjects(locale) : [],
  ]);
  const cn = post.language === "zh";
  const series = post.series
    ? sortedPosts
        .filter((p) => p.series === post.series)
        .sort((a, b) => (a.chapter || 0) - (b.chapter || 0))
    : [];
  const project = post.project ? projects.find((p) => p.slug === post.project) : null;
  const related = sortedPosts
    .filter(
      (p) =>
        p.slug !== post.slug &&
        ((post.project && p.project === post.project) || p.tags.some((k) => post.tags.includes(k))),
    )
    .slice(0, 3);
  const previousPost = currentIndex > 0 ? sortedPosts[currentIndex - 1] : null;
  const nextPost = currentIndex < sortedPosts.length - 1 ? sortedPosts[currentIndex + 1] : null;

  const href = (p: (typeof sortedPosts)[number]) =>
    (p.language === "zh" ? "/zh" : "") + "/blog/" + p.slug;

  const jsonLdContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    inLanguage: post.language === "zh" ? "zh-CN" : "en",
    datePublished: post.publishedAt || post.date,
    dateModified: post.updatedAt || post.publishedAt || post.date,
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
      <PostReading
        post={post}
        slug={slug}
        locale={post.language}
        page={page}
        name={DATA.name}
        avatar={settings.avatar}
        project={project ?? undefined}
        notice={post.language === locale ? undefined : cn ? t.originalZh : t.originalEn}
      >
        {[series, related].map((list, i) =>
          list.length ? (
            <section className="read-more" key={i}>
              <h2>{i ? (cn ? "延伸阅读" : "Read next") : post.series}</h2>
              {!i && post.seriesIntro && <p>{post.seriesIntro}</p>}
              {list.map((p) => (
                <Link
                  href={href(p)}
                  key={p.slug}
                  aria-current={p.slug === slug ? "page" : undefined}
                >
                  {!i && !!p.chapter && <small>{String(p.chapter).padStart(2, "0")}</small>}
                  {p.title}
                  {p.slug !== slug && <ArrowUpRight size={15} />}
                </Link>
              ))}
            </section>
          ) : null,
        )}
        {(previousPost || nextPost) && (
          <nav aria-label={t.adjacent} className="read-adjacent">
            {previousPost && (
              <Link href={href(previousPost)}>
                <small>
                  <ChevronLeft size={13} />
                  {t.previous}
                </small>
                {previousPost.title}
              </Link>
            )}
            {nextPost && (
              <Link href={href(nextPost)} className="read-next">
                <small>
                  {t.next}
                  <ChevronRight size={13} />
                </small>
                {nextPost.title}
              </Link>
            )}
          </nav>
        )}
      </PostReading>
    </main>
  );
}
