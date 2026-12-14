import { requireAdminPage } from "@/lib/admin-page";
import { siteConfig } from "@/lib/site-config";
import { allContent } from "@/lib/cms-store";
import { CategoryEditor } from "@/components/admin/category-editor";

export default async function Categories() {
  await requireAdminPage();
  const [initial, entries] = await Promise.all([
    siteConfig(),
    allContent("posts"),
  ]);
  const usage = entries
    .filter((p) => !p.deletedAt)
    .map((p) => ({
      current: Object.values(p.data).map((t) => t.category),
      published: Object.values(p.published ?? {}).map((t) => t.category),
    }));
  return <CategoryEditor initial={initial} usage={usage} />;
}
