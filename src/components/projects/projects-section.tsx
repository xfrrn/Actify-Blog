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
  items,
}: {
  featuredOnly?: boolean;
  items?: Awaited<ReturnType<typeof getProjects>>;
}) {
  const { locale, t, copy } = await getLanguage();
  const projects = items ?? (await getProjects(locale, featuredOnly));
  if (featuredOnly && projects.length === 0) return null;
  return (
    <section id="projects">
      <div className="flex min-h-0 flex-col gap-y-8">
        {featuredOnly ? (
          <div className="lake-title">
            <h2>{copy.featured}</h2>
            <Link className="lake-more" href="/projects">
              {copy.viewProjects} →
            </Link>
          </div>
        ) : (
          <header className="lake-banner">
            <div>
              <small className="text-[var(--peach)]">✦　{t.allProjects}</small>
              <h1 className="text-3xl font-bold tracking-tighter sm:text-4xl my-3">
                {t.projects}
              </h1>
              <p className="text-muted-foreground">{t.projectsDescription}</p>
            </div>
            <Pixel kind={1} />
          </header>
        )}
        <div
          className={
            "grid w-full grid-cols-1 gap-3 sm:grid-cols-2 mx-auto auto-rows-fr" +
            (featuredOnly ? "" : " max-w-[800px]")
          }
        >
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
      </div>
    </section>
  );
}
