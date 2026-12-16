import { requestTime } from "@/lib/server-language";
import { requireAdminPage } from "@/lib/admin-page";
import { siteConfig } from "@/lib/site-config";
import { SettingsEditor } from "@/components/admin/settings-editor";
import { database } from "@/lib/cms-db";
import { getPublishedFeedback } from "@/lib/feedback";
import { getPosts } from "@/lib/posts";
import { getProjects } from "@/lib/projects";
async function published(locale: "zh" | "en") {
  const [posts, projects] = await Promise.all([
    getPosts(locale),
    getProjects(locale),
  ]);
  const articles = posts
    .filter((p) => !p.hideFromBlog)
    .map(
      ({
        language,
        slug,
        cover,
        coverAlt,
        category,
        date,
        publishedAt,
        title,
        description,
        tags,
        wordCount,
        hideFromBlog,
      }) => ({
        language,
        slug,
        cover,
        coverAlt,
        category,
        date,
        publishedAt,
        title,
        description,
        tags,
        wordCount,
        hideFromBlog,
      }),
    );
  return { articles, projects };
}
export async function SettingsPage({ visual = false }: { visual?: boolean }) {
  await requireAdminPage();
  const [zh, en, feedback] = await Promise.all([
    published("zh"),
    published("en"),
    getPublishedFeedback(),
  ]);
  const choices = (
    await (
      await database()
    ).query(
      `SELECT kind,slug,coalesce(published->'zh'->>'title',published->'en'->>'title',published->>'name') as title,
       coalesce(published->'zh',published->'en')->>'hideFromBlog' = 'true' AS "hiddenZh",
       coalesce(published->'en',published->'zh')->>'hideFromBlog' = 'true' AS "hiddenEn"
       FROM content WHERE published IS NOT NULL AND deleted_at IS NULL
       ORDER BY updated_at DESC`,
    )
  ).rows;
  return (
    <SettingsEditor
      key={String(visual)}
      visual={visual}
      content={{ zh, en, feedback, today: requestTime() }}
      initial={await siteConfig()}
      posts={choices.filter((c) => c.kind === "posts")}
      projects={choices.filter((c) => c.kind === "projects")}
    />
  );
}
