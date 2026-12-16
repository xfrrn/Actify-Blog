import { siteConfig } from "@/lib/site-config";
import { postCategory } from "@/lib/categories";
import { requireAdminPage } from "@/lib/admin-page";
import { getContent, CmsError } from "@/lib/cms-store";

import { PostReading } from "@/components/blog/reading";
import { LanguageProvider } from "@/components/layout/language-provider";
import { notFound } from "next/navigation";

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
  let entry;
  try {
    entry = await getContent("posts", id);
  } catch (error) {
    if (error instanceof CmsError && error.status === 404) notFound();
    throw error;
  }
  const post = entry.data[locale];
  if (!post) notFound();
  const { settings } = await siteConfig();
  const category = postCategory(post.category, settings.categories, locale, true);
  return (
    <LanguageProvider locale={locale}>
      <div className="draft-reading">
        <PostReading
          slug={entry.slug}
          post={{ ...post, ...category, publishedAt: entry.firstPublished?.[locale] }}
          locale={locale}
          name={settings.name}
          avatar={settings.avatar}
          edit={"/admin/posts/" + id}
        />
      </div>
    </LanguageProvider>
  );
}
