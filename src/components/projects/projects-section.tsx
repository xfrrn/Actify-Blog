import { ProjectGrid } from "./project-grid";
import { getLanguage } from "@/lib/server-language";
import { getProjects } from "@/lib/projects";
export default async function ProjectsSection({
  featuredOnly = true,
}: {
  featuredOnly?: boolean;
}) {
  const language = await getLanguage();
  return (
    <ProjectGrid
      language={language}
      featuredOnly={featuredOnly}
      projects={await getProjects(language.locale, featuredOnly)}
    />
  );
}
