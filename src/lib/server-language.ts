import { homeText } from "./home-options";
import { siteConfig, hiddenSections } from "./site-config";
import { cache } from "react";
import { cookies } from "next/headers";
import { languageCookie, messages, normalizeLocale } from "@/lib/i18n";
import { getSiteData } from "@/data/site";

export const getLanguage = cache(async () => {
  const locale = normalizeLocale((await cookies()).get(languageCookie)?.value);
  const { settings } = await siteConfig();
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
});
