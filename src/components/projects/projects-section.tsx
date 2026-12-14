import { Pixel } from "@/components/lake/frame";
import BlurFade from "@/components/magicui/blur-fade";
import { ProjectCard } from "@/components/projects/project-card";
import { getLanguage } from "@/lib/server-language";
import { getProjects } from "@/lib/projects";
import { Icons } from "@/components/icons/social";
import Link from "next/link";

const BLUR_FADE_DELAY = 0.04;

export default async function ProjectsSection({
  featuredOnly = true,
}: {
  featuredOnly?: boolean;
}) {
  const { locale, t } = await getLanguage();
  const projects = await getProjects(locale, featuredOnly);
  if (featuredOnly && projects.length === 0) return null;
  const Heading = featuredOnly ? "h2" : "h1";
  return (
    <section id="projects">
      <div className="flex min-h-0 flex-col gap-y-8">
        <header className="lake-banner">
          <div>
            <small className="text-[var(--peach)]">
              ✦　{featuredOnly ? t.featured : t.allProjects}
            </small>
            <Heading className="text-3xl font-bold tracking-tighter sm:text-4xl my-3">
              {featuredOnly ? t.tools : t.projects}
            </Heading>
            <p className="text-muted-foreground">{t.projectsDescription}</p>
          </div>
          <Pixel kind={1} />
        </header>
        <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 max-w-[800px] mx-auto auto-rows-fr">
          {projects.map((project, id) => (
            <BlurFade
              key={project.slug}
              delay={BLUR_FADE_DELAY * 12 + id * 0.05}
              className="h-full"
            >
              <ProjectCard
                href={`/projects/${project.slug}`}
                slug={project.slug}
                title={project.name}
                headingLevel={featuredOnly ? "h3" : "h2"}
                status={project.status}
                description={project.description}
                dates={project.dates}
                tags={project.technologies}
                image={project.image}
                video={project.video}
                links={[
                  ...(project.github
                    ? [
                        {
                          type: "GitHub",
                          href: project.github,
                          icon: <Icons.github className="size-3" />,
                        },
                      ]
                    : []),
                  ...(project.demo && project.status !== "Archived"
                    ? [
                        {
                          type: t.demo,
                          href: project.demo,
                          icon: <Icons.globe className="size-3" />,
                        },
                      ]
                    : []),
                ]}
              />
            </BlurFade>
          ))}
        </div>
        {projects.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {t.noProjects}{" "}
            <Link href="/notes" className="underline underline-offset-4">
              {t.now} →
            </Link>
          </p>
        )}
        {featuredOnly && (
          <Link
            href="/projects"
            className="self-center text-sm text-muted-foreground hover:text-foreground underline underline-offset-4"
          >
            {t.viewProjects}
          </Link>
        )}
      </div>
    </section>
  );
}
