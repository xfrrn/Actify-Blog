import { requireAdminPage } from "@/lib/admin-page";
import { ContentList } from "@/components/admin/content-list";
import { libraryPage } from "@/lib/admin-library";

export default async function PostsPage() {
  await requireAdminPage();
  return (
    <ContentList
      kind="posts"
      initial={await libraryPage(
        "posts",
        new URLSearchParams({ type: "article" }),
      )}
    />
  );
}
