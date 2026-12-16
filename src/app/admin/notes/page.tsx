import { requireAdminPage } from "@/lib/admin-page";
import { ContentList } from "@/components/admin/content-list";
import { libraryPage } from "@/lib/admin-library";

export default async function NotesPage() {
  await requireAdminPage();
  const initial = await libraryPage(
    "posts",
    new URLSearchParams({ type: "note" }),
  );
  return <ContentList kind="posts" notes initial={initial} />;
}
