import { getLanguage } from "@/lib/server-language";
import { LakeFrame } from "@/components/lake/frame";
import Script from "next/script";
import { cookies } from "next/headers";
import "@/components/lake/lake.css";

export const dynamic = "force-dynamic";
export default async function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { settings, copy, hidden } = await getLanguage();
  const domain = process.env.PLAUSIBLE_DOMAIN;
  const origin = process.env.PLAUSIBLE_ORIGIN;
  const production = process.env.NODE_ENV === "production";
  if (production && Boolean(domain) !== Boolean(origin)) {
    throw new Error(
      "PLAUSIBLE_DOMAIN and PLAUSIBLE_ORIGIN must be configured together.",
    );
  }

  return (
    <>
      {production && domain && origin && (
        <Script
          id="plausible-analytics"
          src={`${origin.replace(/\/$/, "")}/js/script.exclusions.js`}
          data-domain={domain}
          data-exclude="/admin,/admin/**,/reader,/zh/reader"
          strategy="afterInteractive"
          defer
        />
      )}
      <LakeFrame
        name={settings.name}
        hasReader={(await cookies()).has("actify-reader")}
        navigation={{
          menu: settings.home.menu,
          footer: settings.home.footer,
          logo: settings.home.logo,
          hidden,
          copy,
          custom: !!settings.home.heroImage,
        }}
        scene={settings.scene}
        resources={settings.resources}
      >
        {children}
      </LakeFrame>
    </>
  );
}
