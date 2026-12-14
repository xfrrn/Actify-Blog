/* eslint-disable @next/next/no-img-element */
import BlurFade from "@/components/magicui/blur-fade";

import { getLanguage } from "@/lib/server-language";
import Link from "next/link";
import Markdown from "react-markdown";
import { HomeRail } from "@/components/home/home-rail";
import { getProjects } from "@/lib/projects";
import "./home.css";
import FeedbackSection from "@/components/home/feedback-section";
import HackathonsSection from "@/components/home/hackathons-section";
import ProjectsSection from "@/components/projects/projects-section";
import WorkSection from "@/components/home/work-section";
import { ArrowUpRight } from "lucide-react";

import type { Metadata } from "next";
import { getPosts } from "@/lib/posts";

import { LakeHero } from "@/components/lake/frame";
import { Now, Stories } from "@/components/lake/stories";
import { ArrowRight } from "lucide-react";
export async function generateMetadata(): Promise<Metadata> {
  const { data: DATA } = await getLanguage();
  return {
    title: { absolute: `${DATA.name} — ${DATA.roles.join(" / ")}` },
    alternates: {
      canonical: "/",
      types: { "application/rss+xml": `${DATA.url}/rss.xml` },
    },
  };
}

const BLUR_FADE_DELAY = 0.04;

export default async function Page() {
  const { data: DATA, t, locale, settings } = await getLanguage();
  const cn = locale === "zh";
  const rank = (slug: string) =>
    settings.pinned.indexOf(slug) < 0 ? 4 : settings.pinned.indexOf(slug);
  const [articles, projects] = await Promise.all([
    getPosts(locale),
    getProjects(locale),
  ]);
  const recent = articles.filter((p) => !p.hideFromBlog);
  const posts = [...recent].sort((a, b) => rank(a.slug) - rank(b.slug));
  const nowVisible = settings.showNow && DATA.now.items.length > 0;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${DATA.url}/#website`,
        url: `${DATA.url}/`,
        name: DATA.name,
        description: DATA.description,
        author: { "@id": `${DATA.url}/#person` },
      },
      {
        "@type": "Person",
        "@id": `${DATA.url}/#person`,
        url: `${DATA.url}/`,
        name: DATA.name,
        sameAs: [
          DATA.contact.social.GitHub.url,
          DATA.contact.social.X.url,
        ].filter(Boolean),
      },
    ],
  };
  return (
    <main className="min-h-dvh">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <LakeHero name={DATA.name} tagline={settings[locale].tagline} />
      <div className="wrap journal">
        <div className="journal-feed">
          {(posts.length > 0 || nowVisible) && (
            <div id={posts.length ? "writing" : "now"}>
              <div className="lake-title">
                <h2>
                  {posts.length
                    ? cn
                      ? "湖畔来信"
                      : "Letters from the lake"
                    : t.now}
                </h2>
                <Link className="lake-more" href={cn ? "/zh/blog" : "/blog"}>
                  {t.allPosts}
                  <ArrowRight className="ico" />
                </Link>
              </div>
              {posts.length ? (
                <Stories posts={posts.slice(0, 3)} locale={locale} />
              ) : (
                <Now />
              )}
            </div>
          )}

          {settings.order.map(
            (key, i) =>
              key !== "contact" && (
                <div className="home-module" key={key} style={{ order: i + 1 }}>
                  {key === "projects" && settings.showProjects && (
                    <ProjectsSection
                      items={projects.filter((p) => p.featured)}
                    />
                  )}
                  {key === "now" && nowVisible && posts.length > 0 && (
                    <section id="now">
                      <div className="lake-title">
                        <h2>{t.now}</h2>
                      </div>
                      <Now />
                    </section>
                  )}
                  {key === "about" && (
                    <section id="about">
                      <div className="lake-title">
                        <h2>{t.about}</h2>
                      </div>
                      <div className="prose mt-5 max-w-none text-muted-foreground">
                        <Markdown>{DATA.summary}</Markdown>
                      </div>
                    </section>
                  )}
                </div>
              ),
          )}
          {DATA.work.length > 0 && (
            <section id="work">
              <div className="flex min-h-0 flex-col gap-y-6">
                <BlurFade delay={BLUR_FADE_DELAY * 5}>
                  <h2 className="text-xl font-bold">{t.experience}</h2>
                </BlurFade>
                <BlurFade delay={BLUR_FADE_DELAY * 6}>
                  <WorkSection />
                </BlurFade>
              </div>
            </section>
          )}
          {DATA.education.length > 0 && (
            <section id="education">
              <div className="flex min-h-0 flex-col gap-y-6">
                <BlurFade delay={BLUR_FADE_DELAY * 7}>
                  <h2 className="text-xl font-bold">{t.education}</h2>
                </BlurFade>
                <div className="flex flex-col gap-8">
                  {DATA.education.map((education, index) => (
                    <BlurFade
                      key={education.school}
                      delay={BLUR_FADE_DELAY * 8 + index * 0.05}
                    >
                      <Link
                        href={education.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-x-3 justify-between group"
                      >
                        <div className="flex items-center gap-x-3 flex-1 min-w-0">
                          {education.logoUrl ? (
                            <img
                              src={education.logoUrl}
                              alt={education.school}
                              className="size-8 md:size-10 p-1 border rounded-full shadow ring-2 ring-border overflow-hidden object-contain flex-none"
                            />
                          ) : (
                            <div className="size-8 md:size-10 p-1 border rounded-full shadow ring-2 ring-border bg-muted flex-none" />
                          )}
                          <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                            <div className="font-semibold leading-none flex items-center gap-2">
                              {education.school}
                              <ArrowUpRight
                                className="h-3.5 w-3.5 text-muted-foreground opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200"
                                aria-hidden
                              />
                            </div>
                            <div className="font-sans text-sm text-muted-foreground">
                              {education.degree}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground text-right flex-none">
                          <span>
                            {education.start} - {education.end}
                          </span>
                        </div>
                      </Link>
                    </BlurFade>
                  ))}
                </div>
              </div>
            </section>
          )}
          {DATA.hackathons.length > 0 && (
            <div className="extras">
              <BlurFade delay={BLUR_FADE_DELAY * 13}>
                <HackathonsSection />
              </BlurFade>
            </div>
          )}

          <FeedbackSection />
        </div>
        <HomeRail posts={recent} projectCount={projects.length} />
      </div>
      <div className="shoreline" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
    </main>
  );
}
