import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/admin-page";
import { getContent, CmsError } from "@/lib/cms-store";
import { LanguageProvider } from "@/components/layout/language-provider";
import { ProjectReading } from "@/components/blog/reading";

export default async function Preview({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ locale?: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;
  const locale = (await searchParams).locale === "en" ? "en" : "zh";
  const entry = await getContent("projects", id).catch((error) => {
    if (error instanceof CmsError && error.status === 404) notFound();
    throw error;
  });
  return (
    <LanguageProvider locale={locale}>
      <div className="draft-reading">
        <ProjectReading
          item={{ ...entry.data, publishedAt: entry.firstPublished?.project, description: entry.data.description[locale] }}
          locale={locale}
          slug={entry.slug}
          edit={"/admin/projects/" + id}
        />
      </div>
    </LanguageProvider>
  );
}
