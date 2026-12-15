import { isNote } from "@/lib/notes";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Pixel } from "./frame";
import { getLanguage } from "@/lib/server-language";
import { getPostCards } from "@/lib/posts";
import { notFound } from "next/navigation";
import { archiveSlice } from "@/lib/blog-archive";
import { ArchivePager } from "@/components/blog/archive-tools";
import { resolveUpdates } from "@/lib/now-links";
import { getProjects } from "@/lib/projects";
import { Now, Stories } from "./cards";
export { Stories };
export async function Collection({ page }: { page: number }) {
  const { locale, t, data, settings } = await getLanguage(),
    cn = locale === "zh";
  const articles = await getPostCards(locale);
  const { visible: posts, pages } = archiveSlice(articles.filter(isNote), page);
  if (page > pages) notFound();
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
            {cn ? "生活片段、学习笔记和开发近况。" : "Small observations from life and work."}
          </p>
        </div>
        <Pixel kind={2} />
      </header>
      {posts.length ? (
        <Stories posts={posts} locale={locale} notes />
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
      <ArchivePager locale={locale} path="/notes" page={page} pages={pages} />
      <Link className="lake-more my-8" href={cn ? "/zh/blog" : "/blog"}>
        {t.allPosts}
        <ArrowRight className="ico" />
      </Link>
    </main>
  );
}
