import type { SiteSettings } from "./site-config";
import { homeText, type HomeKey } from "./home-options";
import { messages, type Locale } from "./i18n";
import { getSiteData } from "@/data/site";
export function hiddenSections(s: SiteSettings) {
  const hidden = new Set<HomeKey>(s.home.hidden);
  if (!s.showProjects) hidden.add("projects");
  if (!s.showContact) hidden.add("contact");
  if (!s.showNow) hidden.add("now");
  return [...hidden];
}

export function homeLanguage(locale: Locale, settings: SiteSettings) {
  const profile = settings[locale],
    base = getSiteData(locale);
  const social = base.contact.social;
  return {
    locale,
    t: messages[locale],
    copy: homeText(locale, settings.name, settings.home[locale]),
    hidden: hiddenSections(settings),
    settings,
    data: {
      ...base,
      name: settings.name,
      description: profile.description,
      summary: profile.summary,
      blog: { description: profile.blog },
      now: { items: profile.now, updatedAt: settings.updatedAt },
      contact: {
        ...base.contact,
        email: settings.email,
        description: profile.contact,
        social: {
          GitHub: {
            ...social.GitHub,
            url: settings.github,
            name: settings.github.split("/").filter(Boolean).at(-1) || "GitHub",
          },
          X: {
            ...social.X,
            url: settings.x,
            name: "@" + (settings.x.split("/").filter(Boolean).at(-1) || "X"),
          },
          Email: {
            ...social.Email,
            url: settings.email ? "mailto:" + settings.email : "",
            name: settings.email,
          },
        },
      },
    },
  };
}
export type HomeLanguage = ReturnType<typeof homeLanguage>;
