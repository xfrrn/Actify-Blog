import { requireAdminPage } from "@/lib/admin-page";
import { siteConfig } from "@/lib/site-config";
import { SettingsEditor } from "@/components/admin/settings-editor";
import { database } from "@/lib/cms-db";
export default async function Page() {
  await requireAdminPage();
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
      initial={await siteConfig()}
      posts={choices.filter((c) => c.kind === "posts")}
      projects={choices.filter((c) => c.kind === "projects")}
    />
  );
}
