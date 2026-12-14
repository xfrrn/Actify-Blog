/* eslint-disable @next/next/no-img-element */
import { MarkdownBody } from "@/components/blog/markdown-body";
import { getPosts } from "@/lib/posts";
import { Stories } from "@/components/lake/stories";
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
  const { locale } = await getLanguage();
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
          ...(p.demo && p.status !== "Archived"
            ? [{ type: t.demo, href: p.demo, icon: "↗" }]
            : []),
          ...(p.github ? [{ type: "GitHub", href: p.github, icon: "↗" }] : []),
        ]}
      />
      {p.status === "Archived" && <p>{p.archivedReason}</p>}
      <div className="grid sm:grid-cols-2 gap-3 my-6">
        {p.gallery?.filter(Boolean).map((url, i) => (
          <img
            key={i}
            src={url}
            alt={p.name + " " + (i + 1)}
            loading="lazy"
            className="rounded-xl"
          />
        ))}
      </div>
      {p.log && (
        <article className="prose dark:prose-invert">
          <MarkdownBody content={p.log} />
        </article>
      )}
      <Stories
        posts={(await getPosts(locale)).filter((a) => a.project === p.slug)}
        locale={locale}
      />
    </main>
  );
}
