import { siteConfig } from "@/lib/site-config";
import { requireAdminPage } from "@/lib/admin-page";
import { getContent, CmsError } from "@/lib/cms-store";
import { PostEditor } from "@/components/admin/post-editor";
import { notFound } from "next/navigation";
export async function EditEntry({
  id,
  note = false,
}: {
  id: string;
  note?: boolean;
}) {
  await requireAdminPage();
  let initial;
  try {
    initial = await getContent("posts", id);
  } catch (error) {
    if (error instanceof CmsError && error.status === 404) notFound();
    throw error;
  }
  return (
    <PostEditor
      categories={(await siteConfig()).settings.categories}
      key={id}
      initial={initial}
      preferNote={note}
    />
  );
}
