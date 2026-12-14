import type { HomeLanguage } from "@/lib/home-language";
import { HomeRail } from "./home-rail";
import { resolveUpdates } from "@/lib/now-links";
import type { getProjects } from "@/lib/projects";
import type { getPublishedFeedback } from "@/lib/feedback";
import { LakeHero } from "@/components/lake/frame";
import { Now, Stories, type Story } from "@/components/lake/cards";
import { ProjectGrid } from "@/components/projects/project-grid";
import FeedbackSection from "./feedback-section";
import Link from "next/link";
import Markdown from "react-markdown";
import { ArrowRight } from "lucide-react";
export type HomeContent = {
  articles: Story[];
  projects: Awaited<ReturnType<typeof getProjects>>;
  feedback: Awaited<ReturnType<typeof getPublishedFeedback>>;
  today: number;
};
export function HomeView({
  language,
  content,
  children,
}: {
  language: HomeLanguage;
  content: HomeContent;
  children?: React.ReactNode;
}) {
  const { data: DATA, locale, settings, hidden, copy } = language;
  const { articles, projects, feedback, today } = content;
  const cn = locale === "zh";
  const rank = (slug: string) =>
    settings.pinned.indexOf(slug) < 0 ? 4 : settings.pinned.indexOf(slug);
  const recent = articles.filter((p) => !p.hideFromBlog);
  const posts = [...recent].sort((a, b) => rank(a.slug) - rank(b.slug));
  const updates = resolveUpdates(
    DATA.now.items,
    locale,
    recent,
    projects,
    settings.categories,
  );
  const nowVisible = !hidden.includes("now") && updates.length > 0;
  const hasPosts = !hidden.includes("writing") && posts.length > 0;
  const order =
    nowVisible && !hasPosts && !hidden.includes("autoNow")
      ? ["now" as const, ...settings.order.filter((k) => k !== "now")]
      : settings.order;
  const home = settings.home;

  return (
    <main className="min-h-dvh">
      {hidden.includes("hero") ? (
        <h1 className="sr-only">{copy.heroTitle}</h1>
      ) : (
        <LakeHero
          copy={copy}
          hidden={hidden}
          visual={{
            heroImage: home.heroImage,
            tone: home.tone,
            spots: home.spots,
          }}
          name={copy.heroTitle}
          tagline={settings[locale].tagline}
        />
      )}
      <div className="wrap journal">
        <div className="journal-feed">
          {order.map((key, i) => {
            if (hidden.includes(key) || key === "contact") return null;
            const content = {
              writing: hasPosts && (
                <section id="writing">
                  <div className="lake-title">
                    <h2>{copy.writing}</h2>
                    <Link
                      className="lake-more"
                      href={cn ? "/zh/blog" : "/blog"}
                    >
                      {copy.allPosts}
                      <ArrowRight className="ico" />
                    </Link>
                  </div>
                  <Stories
                    posts={posts.slice(0, home.postLimit)}
                    locale={locale}
                  />
                </section>
              ),
              projects: projects.some((p) => p.featured) && (
                <ProjectGrid
                  language={language}
                  projects={projects.filter((p) => p.featured)}
                />
              ),
              now: nowVisible && (
                <section id="now">
                  <div className="lake-title">
                    <h2>{copy.now}</h2>
                    {!hasPosts && (
                      <Link
                        className="lake-more"
                        href={cn ? "/zh/blog" : "/blog"}
                      >
                        {copy.allPosts}
                        <ArrowRight className="ico" />
                      </Link>
                    )}
                  </div>
                  <Now
                    items={updates}
                    locale={locale}
                    updatedAt={settings.updatedAt}
                  />
                </section>
              ),
              about: (
                <section id="about">
                  <div className="lake-title">
                    <h2>{copy.about}</h2>
                  </div>
                  <div className="prose mt-5 max-w-none text-muted-foreground">
                    <Markdown>{DATA.summary}</Markdown>
                  </div>
                </section>
              ),
              feedback: (
                <FeedbackSection
                  language={language}
                  feedback={hidden.includes("publicLetters") ? [] : feedback}
                />
              ),
            }[key];
            return content ? (
              <div
                key={key}
                className="home-module"
                style={{ order: (i + 1) * 10 }}
              >
                {content}
              </div>
            ) : null;
          })}

          {children}
        </div>
        <HomeRail
          language={language}
          today={today}
          contactOrder={(order.indexOf("contact") + 1) * 10}
          extrasOrder={order.indexOf("feedback") * 10 + 5}
          items={updates}
          posts={recent}
          projectCount={projects.length}
        />
      </div>
      {!hidden.includes("shore") && (
        <div
          className="shoreline"
          aria-hidden="true"
          style={
            home.shoreImage
              ? {
                  backgroundImage:
                    "url(" + JSON.stringify(home.shoreImage) + ")",
                }
              : undefined
          }
        >
          {!hidden.includes("fireflies") && (
            <>
              <i />
              <i />
              <i />
              <i />
              <i />
            </>
          )}
        </div>
      )}
    </main>
  );
}
