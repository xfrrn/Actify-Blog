import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjects } from "@/lib/projects";
import { getLanguage } from "@/lib/server-language";
import { ProjectCard } from "@/components/projects/project-card";
import { cache } from "react";
type Props = { params: Promise<{ slug: string }> };
const load = cache(async (slug: string) => {
  const { locale, t, data } = await getLanguage();
  const project = (await getProjects(locale)).find((p) => p.slug === slug);
  if (!project) notFound();
  return { t, project, data };
});
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const { project, data } = await load(slug);
  const url = data.url + "/projects/" + slug;
  return {
    title: project.name,
    description: project.description.slice(0, 180),
    alternates: { canonical: url },
    twitter: {
      card: "summary_large_image",
      title: project.name,
      description: project.description.slice(0, 180),
      images: [project.image || "/opengraph-image"],
    },
    openGraph: {
      url,
      title: project.name,
      description: project.description.slice(0, 180),
      images: [project.image || "/opengraph-image"],
    },
  };
}
export default async function Page({ params }: Props) {
  const { project: p, t } = await load((await params).slug);
  return (
    <main>
      <Link href="/projects" className="lake-more">
        ← {t.allProjects}
      </Link>
      <h1 className="mt-6 mb-5 text-4xl font-bold wrap-anywhere">{p.name}</h1>
      <ProjectCard
        title={p.name}
        hideHeading
        slug={p.slug}
        status={p.status}
        description={p.description}
        dates={p.dates}
        tags={p.technologies}
        image={p.image}
        video={p.video}
        links={[
          ...(p.demo ? [{ type: t.demo, href: p.demo, icon: "↗" }] : []),
          ...(p.github ? [{ type: "GitHub", href: p.github, icon: "↗" }] : []),
        ]}
      />
    </main>
  );
}
