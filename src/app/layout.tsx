import { ThemeProvider } from "@/components/layout/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getLanguage } from "@/lib/server-language";
import { LanguageProvider } from "@/components/layout/language-provider";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";
import { GeistSans as geist } from "geist/font/sans";
import localFont from "next/font/local";
import "./globals.css";
import "@/components/layout/motion.css";
// Keep the existing Geist face, but fetch the monospace file only on pages
// that actually use it. The lake navigation uses system fonts.
const geistMono = localFont({
  src: "../../node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  preload: false,
  adjustFontFallback: false,
  fallback: [
    "ui-monospace",
    "SFMono-Regular",
    "Roboto Mono",
    "Menlo",
    "Monaco",
    "Liberation Mono",
    "DejaVu Sans Mono",
    "Courier New",
    "monospace",
  ],
});
export async function generateMetadata(): Promise<Metadata> {
  const { data: DATA, locale } = await getLanguage();
  return {
    metadataBase: new URL(DATA.url),
    verification: { google: process.env.GOOGLE_SITE_VERIFICATION || undefined },
    title: {
      default: DATA.name,
      template: `%s | ${DATA.name}`,
    },
    description: DATA.description,
    authors: [{ name: DATA.name, url: DATA.url }],
    alternates: { types: { "application/rss+xml": `${DATA.url}/rss.xml` } },
    openGraph: {
      title: `${DATA.name}`,
      description: DATA.description,
      url: DATA.url,
      siteName: `${DATA.name}`,
      locale: locale === "zh" ? "zh_CN" : "en_US",
      type: "website",
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    twitter: {
      title: `${DATA.name}`,
      description: DATA.description,
      card: "summary_large_image",
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { locale, t } = await getLanguage();
  return (
    <html lang={locale === "zh" ? "zh-CN" : "en"} suppressHydrationWarning>
      <body
        className={cn(
          "min-h-screen bg-background font-sans antialiased relative",
          geist.variable,
          geistMono.variable,
        )}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:p-3"
        >
          {t.skip}
        </a>
        <LanguageProvider locale={locale}>
          {/* Migrate the original scene preference before next-themes paints the page. */}
          <script dangerouslySetInnerHTML={{ __html: `
            try {
              if (!localStorage.getItem("actify:appearance")) {
                const old = JSON.parse(localStorage.getItem("actify:lake:v1") || "{}");
                if (typeof old?.light === "boolean")
                  localStorage.setItem("actify:appearance", old.light ? "light" : "dark");
              }
            } catch {}
          ` }} />
          <ThemeProvider
            attribute="data-lake-theme"
            storageKey="actify:appearance"
            defaultTheme="light"
            enableColorScheme={false}
          >
            <TooltipProvider delayDuration={0}>{children}</TooltipProvider>
          </ThemeProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
