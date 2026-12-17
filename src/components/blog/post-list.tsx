import Link from "next/link";
import { PostArrow } from "./archive-timeline";
import { Badge } from "@/components/ui/badge";
import { PublicationTime } from "./publication-time";
import type { Post } from "@/lib/posts";

import { messages, type Locale } from "@/lib/i18n";

// The original blog row, shared by the archive and Latest Writing.
export function PostList({
  posts,
  startIndex = 0,
  numbered = true,
  locale = "en",
}: {
  locale?: Locale;
  posts: Post[];
  startIndex?: number;
  numbered?: boolean;
}) {
  const t = messages[locale];
  return (
    <div className="flex flex-col gap-6">
      {posts.map((post, index) => (
        <Link
          key={post.slug}
          prefetch={false}
          href={(post.language === "zh" ? "/zh" : "") + "/blog/" + post.slug}
          className="group flex items-start gap-x-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {numbered && (
            <span className="mt-[5px] text-[length:var(--type-meta)] tabular-nums font-medium">
              {String(startIndex + index + 1).padStart(2, "0")}.
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h3 className="text-[length:var(--type-card)] font-[550] leading-snug wrap-anywhere">
              {post.title}
              <PostArrow />
            </h3>
            {post.description !== post.title && <p className="text-[length:var(--type-summary)] leading-[1.8] text-muted-foreground wrap-anywhere">
              {post.description}
            </p>}
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[length:var(--type-meta)] text-muted-foreground">
              {post.language !== locale && (
                <span>
                  {post.language === "zh" ? t.originalZh : t.originalEn}
                </span>
              )}
              <PublicationTime at={post.publishedAt} date={post.date} locale={locale} />
              <span>
                {post.readingMinutes} {t.minRead}
              </span>
              {post.category && <span>{post.category}</span>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {post.tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="text-[13px]">
                  {tag}
                </Badge>
              ))}
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
