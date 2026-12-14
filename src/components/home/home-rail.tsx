/* eslint-disable @next/next/no-img-element */
import { cache } from "react";
import Link from "next/link";
import { Pixel } from "@/components/lake/frame";
import { getLanguage } from "@/lib/server-language";
import type { ResolvedUpdate } from "@/lib/now-links";
import type { Post } from "@/lib/posts";
import ContactSection from "./contact-section";

// All server components within the request see the same day, even across midnight.
const requestTime = cache(() => Date.now());

export async function HomeRail({
  items,
  contactOrder,
  extrasOrder,
  posts,
  projectCount,
}: {
  items: ResolvedUpdate[];
  contactOrder: number;
  extrasOrder: number;
  posts: Post[];
  projectCount: number;
}) {
  const { data, settings, locale, copy, hidden } = await getLanguage();
  const home = settings.home;
  const cn = locale === "zh";
  const archive = cn ? "/zh/blog" : "/blog";
  const tags = new Map<string, number>();
  for (const post of posts)
    for (const tag of post.tags) tags.set(tag, (tags.get(tag) ?? 0) + 1);
  const top = [...tags].sort((a, b) => b[1] - a[1]).slice(0, home.tagLimit);
  const updates = posts.length
    ? posts.slice(0, home.newsLimit).map((p) => ({
        newTab: false,
        label: p.date.slice(5, 10),
        title: p.title,
        href: (p.language === "zh" ? "/zh" : "") + "/blog/" + p.slug,
      }))
    : !hidden.includes("now")
      ? items.slice(0, home.newsLimit).map((p) => ({
          label: p.label,
          title: p.title,
          href: p.href,
          newTab: p.newTab,
        }))
      : [];
  // Include the starting day in Shanghai.
  const days = Math.max(
    0,
    1 +
      Math.floor(
        (requestTime() - Date.parse(home.startDate + "T00:00:00+08:00")) /
          86400000,
      ),
  );
  const words = posts.reduce((n, p) => n + p.wordCount, 0);
  const metrics = [
    { label: copy.postCount, value: posts.length, href: archive },
    { label: copy.projectCount, value: projectCount, href: "/projects" },
    !posts.length && !hidden.includes("now") && data.now.items.length
      ? {
          label: copy.updates,
          value: data.now.items.length,
          href: "#now",
        }
      : { label: copy.words, value: words },
    { label: copy.days, value: days },
  ];
  const cards = {
    profile: (
      <section className="profile">
        <div className="cardhead">
          {settings.avatar ? (
            <img
              src={settings.avatar}
              className="size-14 object-cover rounded-full"
              alt={data.name}
            />
          ) : (
            <Pixel kind={4} />
          )}
          <div>
            <h3>{data.name}</h3>
            <small>{copy.role}</small>
          </div>
        </div>
        {data.description && <p>{data.description}</p>}
        {settings.showContact && (
          <div className="home-social">
            {Object.entries(data.contact.social)
              .filter(([, s]) => s.url)
              .map(([key, s]) => (
                <a
                  key={key}
                  href={s.url}
                  target={s.url.startsWith("https:") ? "_blank" : undefined}
                  rel="noopener noreferrer"
                  aria-label={key + " · " + s.name}
                  title={s.name}
                >
                  <s.icon className="size-4" />
                  {key}
                </a>
              ))}
          </div>
        )}
        {!hidden.includes("profileLinks") && (
          <div className="lake-more">
            <Link href="/notes">{copy.notes} ↗</Link>
            {!hidden.includes("about") && <a href="#about">{copy.about} ↗</a>}
          </div>
        )}
      </section>
    ),
    stats: (
      <section className="rail-panel cabin-stats">
        <h2>{copy.stats}</h2>
        <dl>
          {metrics.map((m, i) => (
            <div key={i}>
              <dt>{m.label}</dt>
              <dd title={m.value.toLocaleString(locale)}>
                {m.href ? (
                  <Link href={m.href}>{m.value.toLocaleString(locale)}</Link>
                ) : (
                  m.value.toLocaleString(locale)
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    ),
    news: updates.length > 0 && (
      <section className="rail-panel cabin-news">
        <h2>{copy.news}</h2>
        {updates.map((u, i) => {
          const content = (
            <>
              <small>{u.label}</small>
              <span>{u.title}</span>
            </>
          );
          return u.href ? (
            <Link
              key={i}
              className="news-item"
              href={u.href}
              target={u.newTab ? "_blank" : undefined}
              rel={u.newTab ? "noopener noreferrer" : undefined}
            >
              {content}
            </Link>
          ) : (
            <div key={i} className="news-item">
              {content}
            </div>
          );
        })}
      </section>
    ),
    tags: top.length > 0 && (
      <section className="rail-panel cabin-tags">
        <h2>{copy.tags}</h2>
        <div>
          {top.map(([tag, n]) => (
            <Link key={tag} href={archive + "?tag=" + encodeURIComponent(tag)}>
              #{tag} <span>{n}</span>
            </Link>
          ))}
        </div>
      </section>
    ),
    contact: <ContactSection order={contactOrder} />,
  };
  const active = home.rail.filter((k) => !hidden.includes(k) && cards[k]);
  if (!active.length) return null;
  return (
    <aside className="home-rail" aria-label={cn ? "湖畔小屋" : "Lake cabin"}>
      {active.map((k, i) => (
        <div
          className={"rail-slot rail-" + k}
          key={k}
          style={{ order: k === "contact" ? contactOrder : extrasOrder + i }}
        >
          {cards[k]}
        </div>
      ))}
    </aside>
  );
}
