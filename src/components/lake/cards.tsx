/* eslint-disable @next/next/no-img-element */
import { PublicationTime } from "@/components/blog/publication-time";
import Link from "next/link";
import { Pixel } from "./frame";
import { formatDate } from "@/lib/utils";
import type { Locale } from "@/lib/i18n";
import type { Post } from "@/lib/posts";
import { type ResolvedUpdate } from "@/lib/now-links";
import { ArrowRight, ArrowUpRight, MessageCircle } from "lucide-react";

export type Story = Pick<
  Post,
  | "language"
  | "slug"
  | "cover"
  | "coverAlt"
  | "category"
  | "date"
  | "publishedAt"
  | "title"
  | "description"
  | "tags"
  | "wordCount"
  | "hideFromBlog"
>;
export function Stories({
  posts,
  locale,
  notes,
}: {
  posts: Omit<Story, "wordCount">[];
  locale: Locale;
  notes?: boolean;
}) {
  return posts.map((post, i) => {
    // A note's generated excerpt often begins with the entire first paragraph.
    const excerpt = notes && post.description.startsWith(post.title + " ")
      ? post.description.slice(post.title.length).trimStart()
      : post.description;
    const card = (
      <Link
        key={post.slug}
        prefetch={false}
        className="story"
        href={(post.language === "zh" ? "/zh" : "") + "/blog/" + post.slug}
      >
        {post.cover ? (
          <img src={post.cover} loading="lazy" decoding="async" alt={post.coverAlt || post.title} />
        ) : (
          <Pixel kind={[0, 1, 2, 7][i % 4]} />
        )}
        <div lang={post.language}>
          <div className="byline flex-wrap">
            {post.category && <b>{post.category}</b>}
            <PublicationTime at={post.publishedAt} date={post.date} locale={locale} />
          </div>
          {notes && excerpt !== post.title && excerpt.startsWith(post.title) ? (
            <h3 className="line-clamp-3">{excerpt}</h3>
          ) : (
            <>
              <h3>{post.title}</h3>
              {excerpt && excerpt !== post.title && <p className="line-clamp-2">{excerpt}</p>}
            </>
          )}
        </div>
      </Link>
    );
    if (!notes) return card;
    return (
      <div key={post.slug} className="note-entry">
        {card}
        <Link
          className="note-talk"
          prefetch={false}
          href={(post.language === "zh" ? "/zh" : "") + "/blog/" + post.slug + "#comments"}
          aria-label={(locale === "zh" ? "评论 · " : "Discuss · ") + post.title}
        >
          <MessageCircle size={14} />
          {locale === "zh" ? "评论" : "Discuss"}
        </Link>
      </div>
    );
  });
}
export function Now({
  items,
  locale,
  updatedAt,
}: {
  items: ResolvedUpdate[];
  locale: Locale;
  updatedAt: string;
}) {
  return items.map((item, i) => {
    const date = item.date || updatedAt;
    const content = (
      <>
        {item.cover ? (
          <img src={item.cover} alt="" loading="lazy" decoding="async" />
        ) : (
          <Pixel kind={[1, 6, 0][i % 3]} />
        )}
        <div>
          <div className="byline flex-wrap">
            <b>{item.label}</b>
            <time dateTime={date}>{formatDate(date, locale)}</time>
            {item.href &&
              (item.href.startsWith("https://") || item.newTab ? (
                <ArrowUpRight className="update-arrow" aria-hidden />
              ) : (
                <ArrowRight className="update-arrow" aria-hidden />
              ))}
          </div>
          <h3>{item.title}</h3>
          <p>{item.description}</p>
        </div>
      </>
    );
    const id = "update-" + i;
    return item.href ? (
      <Link
        key={id}
        id={id}
        className="story"
        href={item.href}
        target={item.newTab ? "_blank" : undefined}
        rel={item.newTab ? "noopener noreferrer" : undefined}
      >
        {content}
        {item.newTab && (
          <span className="sr-only">
            {locale === "zh" ? "在新标签页打开" : "Opens in a new tab"}
          </span>
        )}
      </Link>
    ) : (
      <div key={id} id={id} className="story">
        {content}
      </div>
    );
  });
}
