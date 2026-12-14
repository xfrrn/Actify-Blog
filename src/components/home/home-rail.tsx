/* eslint-disable @next/next/no-img-element */
import { cache } from "react";
import Link from "next/link";
import { Pixel } from "@/components/lake/frame";
import { getLanguage } from "@/lib/server-language";
import type { Post } from "@/lib/posts";
import ContactSection from "./contact-section";

// All server components within the request see the same day, even across midnight.
const requestTime = cache(() => Date.now());

export async function HomeRail({
  posts,
  projectCount,
}: {
  posts: Post[];
  projectCount: number;
}) {
  const { data, settings, locale, t } = await getLanguage();
  const cn = locale === "zh";
  const archive = cn ? "/zh/blog" : "/blog";
  const tags = new Map<string, number>();
  for (const post of posts)
    for (const tag of post.tags) tags.set(tag, (tags.get(tag) ?? 0) + 1);
  const top = [...tags].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const updates = posts.length
    ? posts.slice(0, 3).map((p) => ({
        label: p.date.slice(5, 10),
        title: p.title,
        href: (p.language === "zh" ? "/zh" : "") + "/blog/" + p.slug,
      }))
    : settings.showNow
      ? data.now.items.slice(0, 3).map((p, i) => ({
          label: p.label,
          title: p.title,
          href: "#update-" + i,
        }))
      : [];
  // Count calendar days since the new lake went live, including launch day in Shanghai.
  const days = Math.max(
    1,
    1 +
      Math.floor(
        (requestTime() - Date.parse("2026-12-14T00:00:00+08:00")) / 86400000,
      ),
  );
  const words = posts.reduce((n, p) => n + p.wordCount, 0);
  const metrics = [
    { label: cn ? "文章" : "Posts", value: posts.length, href: archive },
    { label: cn ? "作品" : "Projects", value: projectCount, href: "/projects" },
    !posts.length && settings.showNow && data.now.items.length
      ? {
          label: cn ? "近况" : "Updates",
          value: data.now.items.length,
          href: "#now",
        }
      : { label: cn ? "累计字数" : "Words", value: words },
    { label: cn ? "重启天数" : "Days back", value: days },
  ];
  return (
    <aside className="home-rail" aria-label={cn ? "湖畔小屋" : "Lake cabin"}>
      <div className="rail-bio">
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
              <small>{cn ? "湖畔开发者" : "Lakeside developer"}</small>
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
          <div className="lake-more">
            <Link href="/notes">{cn ? "随手短记" : "Notes"} ↗</Link>
            <a href="#about">{t.about} ↗</a>
          </div>
        </section>
        <section className="rail-panel cabin-stats">
          <h2>{cn ? "小屋统计" : "Cabin stats"}</h2>
          <dl>
            {metrics.map((m) => (
              <div key={m.label}>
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
      </div>
      <div className="rail-dock">
        {updates.length > 0 && (
          <section className="rail-panel cabin-news">
            <h2>{cn ? "最近动态" : "Recent updates"}</h2>
            {updates.map((u) => (
              <Link key={u.href} href={u.href}>
                <small>{u.label}</small>
                <span>{u.title}</span>
              </Link>
            ))}
          </section>
        )}
        {top.length > 0 && (
          <section className="rail-panel cabin-tags">
            <h2>{cn ? "热门标签" : "Popular tags"}</h2>
            <div>
              {top.map(([tag, n]) => (
                <Link
                  key={tag}
                  href={archive + "?tag=" + encodeURIComponent(tag)}
                >
                  #{tag} <span>{n}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
        {settings.showContact && (
          <ContactSection order={settings.order.indexOf("contact") + 1} />
        )}
      </div>
    </aside>
  );
}
