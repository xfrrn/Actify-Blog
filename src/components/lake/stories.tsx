/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Pixel } from "./frame";
import { formatDate } from "@/lib/utils";
import type { Locale } from "@/lib/i18n";
import type { Post } from "@/lib/posts";
import { getLanguage } from "@/lib/server-language";
import { getPosts } from "@/lib/posts";
import { ArrowRight } from "lucide-react";

export function Stories({ posts, locale }: { posts: Post[]; locale: Locale }) {
  return posts.map((post, i) => (
    <Link
      className="story"
      key={post.slug}
      href={(post.language === "zh" ? "/zh" : "") + "/blog/" + post.slug}
    >
      {post.cover ? (
        <img
          src={post.cover}
          loading="lazy"
          alt={post.coverAlt || post.title}
        />
      ) : (
        <Pixel kind={[0, 1, 2, 7][i % 4]} />
      )}
      <div lang={post.language}>
        <div className="byline flex-wrap">
          {post.category && <b>{post.category}</b>}
          <time dateTime={post.date}>{formatDate(post.date, locale)}</time>
        </div>
        <h3>{post.title}</h3>
        <p className="line-clamp-2">{post.description}</p>
      </div>
    </Link>
  ));
}
export async function Now() {
  const { locale, data } = await getLanguage();
  return data.now.items.map((item, i) => (
    <div className="story" id={"update-" + i} key={i}>
      <Pixel kind={[1, 6, 0][i % 3]} />
      <div>
        <div className="byline">
          <b>{item.label}</b>
          <time dateTime={data.now.updatedAt}>
            {formatDate(data.now.updatedAt, locale)}
          </time>
        </div>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
      </div>
    </div>
  ));
}
export async function Collection({ notes }: { notes: boolean }) {
  const { locale, t } = await getLanguage(),
    cn = locale === "zh";
  const matches = notes
    ? /^(短记|随笔|notes?|moments)$/i
    : /^(seo|seo 实验|出海 seo|seo lab)$/i;
  const posts = (await getPosts(locale)).filter(
    (p) =>
      (notes && p.note) ||
      [p.category, ...p.tags].some((k) => matches.test(k.trim())),
  );
  return (
    <main>
      <header className="lake-banner mb-8">
        <div>
          <small className="text-[var(--peach)]">
            ✦　
            {notes
              ? cn
                ? "旅行日记"
                : "Field notes"
              : cn
                ? "湖畔实验室"
                : "Lakeside lab"}
          </small>
          <h1 className="text-4xl font-bold py-3">
            {notes
              ? cn
                ? "短记"
                : "Notes"
              : cn
                ? "SEO 实验"
                : "SEO experiments"}
          </h1>
          <p className="text-muted-foreground">
            {notes
              ? cn
                ? "生活片段、学习笔记和开发近况。"
                : "Small observations from life and work."
              : cn
                ? "记录海外用户如何通过搜索发现我的工具。"
                : "Exploring how people discover my tools through search."}
          </p>
        </div>
        <Pixel kind={notes ? 2 : 6} />
      </header>
      {posts.length ? (
        <Stories posts={posts} locale={locale} />
      ) : notes ? (
        <Now />
      ) : (
        <p className="py-6 text-muted-foreground">
          {cn
            ? "实验记录整理好后会在这里发布。"
            : "Experiment notes will appear here once published."}
        </p>
      )}
      <Link className="lake-more my-8" href="/blog">
        {t.allPosts}
        <ArrowRight className="ico" />
      </Link>
    </main>
  );
}
