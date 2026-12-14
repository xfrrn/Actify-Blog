import { requireAdminPage } from "@/lib/admin-page";
import { siteConfig } from "@/lib/site-config";
import { SettingsEditor } from "@/components/admin/settings-editor";
import { database } from "@/lib/cms-db";
export default async function Page() {
  await requireAdminPage();
  const posts = (
    await (
      await database()
    ).query(
      "SELECT slug, coalesce(published->'zh'->>'title',published->'en'->>'title') as title FROM content WHERE kind='posts' AND published IS NOT NULL AND deleted_at IS NULL ORDER BY updated_at DESC",
    )
  ).rows;
  return <SettingsEditor initial={await siteConfig()} posts={posts} />;
}
