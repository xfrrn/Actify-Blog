import { ProjectReading } from "@/components/blog/reading";
import { discussion } from "@/lib/discussion";
import { getPostCards } from "@/lib/posts";
import { Stories } from "@/components/lake/stories";
import { notFound } from "next/navigation";
import { getProjects } from "@/lib/projects";
import { getLanguage } from "@/lib/server-language";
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
  const { project, t } = await load((await params).slug);
  const [page, posts] = await Promise.all([
    discussion({ kind: "projects", slug: project.slug, locale }),
    getPostCards(locale),
  ]);
  const related = posts.filter((a) => a.project === project.slug);
  return (
    <main>
      <ProjectReading item={project} slug={project.slug} locale={locale} page={page}>
        {!!related.length && (
          <section className="read-more">
            <h2>{t.writing}</h2>
            <Stories posts={related} locale={locale} />
          </section>
        )}
      </ProjectReading>
    </main>
  );
}
