import { requireAdminPage } from "@/lib/admin-page";
import { siteConfig } from "@/lib/site-config";
import { database } from "@/lib/cms-db";
import { CategoryEditor } from "@/components/admin/category-editor";

export default async function Categories() {
  await requireAdminPage();
  const db = await database();
  const [initial, { rows: usage }] = await Promise.all([
    siteConfig(),
    db.query<{ current: string[]; published: string[] }>(`
      SELECT array_remove(ARRAY[data#>>'{zh,category}',data#>>'{en,category}'],NULL) AS current,
             array_remove(ARRAY[published#>>'{zh,category}',published#>>'{en,category}'],NULL) AS published
      FROM content WHERE kind='posts' AND deleted_at IS NULL`),
  ]);
  return <CategoryEditor initial={initial} usage={usage} />;
}
