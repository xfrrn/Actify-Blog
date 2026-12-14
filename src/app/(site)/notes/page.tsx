import { Collection } from "@/components/lake/stories";
import { getLanguage } from "@/lib/server-language";
export async function generateMetadata() {
  const { locale, data } = await getLanguage();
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
    alternates: { canonical: "/notes" },
    openGraph: {
      title,
      images: ["/opengraph-image"],
      url: data.url + "/notes",
      description: data.blog.description,
    },
  };
}
export default function Page() {
  return <Collection notes={true} />;
}
