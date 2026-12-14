import { LakeFrame } from "@/components/lake/frame";
import Script from "next/script";
import "@/components/lake/lake.css";

export const dynamic = "force-dynamic";
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const domain = process.env.PLAUSIBLE_DOMAIN;
  const origin = process.env.PLAUSIBLE_ORIGIN;
  const production = process.env.NODE_ENV === "production";
  if (production && Boolean(domain) !== Boolean(origin)) {
    throw new Error("PLAUSIBLE_DOMAIN and PLAUSIBLE_ORIGIN must be configured together.");
  }

  return <>
    {production && domain && origin && <Script
      id="plausible-analytics"
      src={`${origin.replace(/\/$/, "")}/js/script.exclusions.js`}
      data-domain={domain}
      data-exclude="/admin,/admin/**"
      strategy="afterInteractive"
      defer
    />}
    <LakeFrame>{children}</LakeFrame>
  </>;
}
