import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Pixel } from "./frame";
import { getLanguage } from "@/lib/server-language";
import { getPosts } from "@/lib/posts";
import { resolveUpdates } from "@/lib/now-links";
import { getProjects } from "@/lib/projects";
import { Now, Stories } from "./cards";
export { Stories };
export async function Collection({ notes }: { notes: boolean }) {
  const { locale, t, data } = await getLanguage(),
    cn = locale === "zh";
  const matches = notes
    ? /^(短记|随笔|notes?|moments)$/i
    : /^(seo|seo 实验|出海 seo|seo lab)$/i;
  const articles = await getPosts(locale);
  const posts = articles.filter(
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
        <Now
          locale={locale}
          updatedAt={data.now.updatedAt}
          items={resolveUpdates(
            data.now.items,
            locale,
            articles,
            await getProjects(locale),
          )}
        />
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
