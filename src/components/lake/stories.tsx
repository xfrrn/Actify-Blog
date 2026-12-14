import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Pixel } from "./frame";
import { getLanguage } from "@/lib/server-language";
import { getPosts } from "@/lib/posts";
import { resolveUpdates } from "@/lib/now-links";
import { getProjects } from "@/lib/projects";
import { Now, Stories } from "./cards";
export { Stories };
export async function Collection() {
  const { locale, t, data, settings } = await getLanguage(),
    cn = locale === "zh";
  const matches = /^(短记|随笔|notes?|moments)$/i;
  const articles = await getPosts(locale);
  const posts = articles.filter(
    (p) =>
      p.note || [p.category, ...p.tags].some((k) => matches.test(k.trim())),
  );
  return (
    <main>
      <header className="lake-banner mb-8">
        <div>
          <small className="text-[var(--peach)]">
            ✦　
            {cn ? "旅行日记" : "Field notes"}
          </small>
          <h1 className="text-4xl font-bold py-3">{cn ? "短记" : "Notes"}</h1>
          <p className="text-muted-foreground">
            {cn
              ? "生活片段、学习笔记和开发近况。"
              : "Small observations from life and work."}
          </p>
        </div>
        <Pixel kind={2} />
      </header>
      {posts.length ? (
        <Stories posts={posts} locale={locale} />
      ) : (
        <Now
          locale={locale}
          updatedAt={data.now.updatedAt}
          items={resolveUpdates(
            data.now.items,
            locale,
            articles,
            await getProjects(locale),
            settings.categories,
          )}
        />
      )}
      <Link className="lake-more my-8" href={cn ? "/zh/blog" : "/blog"}>
        {t.allPosts}
        <ArrowRight className="ico" />
      </Link>
    </main>
  );
}
