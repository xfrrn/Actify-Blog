import { getLanguage } from "@/lib/server-language";
import Link from "next/link";
import SiteLayout from "./(site)/layout";
import { Pixel } from "@/components/lake/frame";
export default async function NotFound() {
  const { t, locale } = await getLanguage();
  return (
    <SiteLayout>
      <main className="lake-banner pt-16">
        <div>
          <span className="text-[var(--peach)]">
            404　/　{locale === "zh" ? "迷失森林" : "Lost in the woods"}
          </span>
          <h1 className="text-4xl font-semibold my-4">{t.notFound}</h1>
          <p className="text-muted-foreground mb-6">{t.notFoundHint}</p>
          <Link href="/">← {t.backHome}</Link>
        </div>
        <Pixel kind={2} />
      </main>
    </SiteLayout>
  );
}
