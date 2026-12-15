"use client";

import { createContext, useContext, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { languageCookie, messages, type Locale } from "@/lib/i18n";

const LanguageContext = createContext<Locale>("en");
export function LanguageProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return (
    <LanguageContext.Provider value={locale}>
      {children}
    </LanguageContext.Provider>
  );
}
export function useLanguage() {
  const locale = useContext(LanguageContext);
  return { locale, t: messages[locale] };
}
export function LanguageToggle() {
  const { locale } = useLanguage();
  const router = useRouter();
  const [pending, start] = useTransition();
  const next = locale === "en" ? "zh" : "en";
  return (
    <button
      type="button"
      aria-busy={pending}
      disabled={pending}
      lang={next === "zh" ? "zh-CN" : "en"}
      aria-label={next === "zh" ? "切换到中文" : "Switch to English"}
      className="size-9 shrink-0 rounded-full text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
      onClick={() => {
        document.cookie = `${languageCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
        const path = location.pathname.replace(/^\/zh\/blog/, "/blog");
        if (path === "/") {
          // Refresh translated server content without tearing down the lake or its audio.
          start(() => router.refresh());
        } else if (/^\/blog(?:\/|$)/.test(path)) {
          location.assign(
            (next === "zh" ? "/zh" : "") +
              path +
              location.search +
              location.hash,
          );
        } else window.location.reload();
      }}
    >
      {next === "zh" ? "中文" : "EN"}
    </button>
  );
}
