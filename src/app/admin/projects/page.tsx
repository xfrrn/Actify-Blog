import { requireAdminPage } from "@/lib/admin-page";
import { ContentList } from "@/components/admin/content-list";
import { libraryPage } from "@/lib/admin-library";

export default async function ProjectsPage() {
  await requireAdminPage();
  return <ContentList kind="projects" initial={await libraryPage("projects")} />;
}
