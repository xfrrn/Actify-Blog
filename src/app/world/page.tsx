import type { Metadata } from "next";
import { getLanguage } from "@/lib/server-language";
import { database } from "@/lib/cms-db";
import { publishedLake } from "@/lib/world/published";
import { LakeReader } from "./reader";
import { FreeWorld } from "./free";
import "../../../world-lab/player.css";
import "./world.css";
import "./free.css";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getLanguage();
  return {
    title: locale === "zh" ? "星落湖 · 摆渡人的旅程" : "Starfall Lake · The ferryman",
    robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
    alternates: { canonical: "/world" },
  };
}

export default async function WorldPage({
  searchParams,
}: {
  searchParams: Promise<{ storybook?: string }>;
}) {
  const classic = (await searchParams).storybook === "1";
  const { locale, settings } = await getLanguage();
  const english = locale === "en";
  const entries = await publishedLake(await database(), english);
  return (
    <main id="main-content" className="lake-game" lang={english ? "en" : "zh-CN"}>
      <h1 className="sr-only">{english ? "Starfall Lake" : "星落湖"}</h1>
      {classic ? (
        <LakeReader entries={entries} english={english} name={settings.name} />
      ) : (
        <FreeWorld entries={entries} english={english} />
      )}
      <noscript>
        {english
          ? "Enable JavaScript to play, or browse the blog."
          : "启用 JavaScript 后可以出航，也可以直接浏览文章。"}{" "}
        <a href={english ? "/blog" : "/zh/blog"}>{english ? "Blog" : "全部文章"}</a>
      </noscript>
    </main>
  );
}
