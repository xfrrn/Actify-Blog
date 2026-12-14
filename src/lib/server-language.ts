import { cache } from "react";
import { cookies } from "next/headers";
import { languageCookie, normalizeLocale } from "./i18n";
import { homeLanguage } from "./home-language";
import { siteConfig } from "./site-config";
export const getLanguage = cache(async () =>
  homeLanguage(
    normalizeLocale((await cookies()).get(languageCookie)?.value),
    (await siteConfig()).settings,
  ),
);
export const requestTime = cache(() => Date.now());
