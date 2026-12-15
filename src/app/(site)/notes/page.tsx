import { Collection } from "@/components/lake/stories";
import { getLanguage } from "@/lib/server-language";
import { archiveQuery, type ArchiveParams } from "@/lib/blog-archive";
type Props = { searchParams: Promise<ArchiveParams> };
export async function generateMetadata({ searchParams }: Props) {
  const { locale, data } = await getLanguage();
  const { page } = archiveQuery(await searchParams);
  const canonical = page > 1 ? "/notes?page=" + page : "/notes";
  const title = locale === "zh" ? "短记" : "Notes";
  return {
    title,
    description: data.blog.description,
    twitter: {
      card: "summary_large_image",
      title,
      description: data.blog.description,
      images: ["/opengraph-image"],
    },
    alternates: { canonical },
    openGraph: {
      title,
      images: ["/opengraph-image"],
      url: data.url + canonical,
      description: data.blog.description,
    },
  };
}
export default async function Page({ searchParams }: Props) {
  return <Collection page={archiveQuery(await searchParams).page} />;
}
