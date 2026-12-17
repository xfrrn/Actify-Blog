import "@/components/admin/studio.css";
import type { Metadata } from "next";
import { LanguageProvider } from "@/components/layout/language-provider";
import { AdminShell } from "@/components/admin/shell";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata: Metadata = {
  title: { default: "内容管理", template: "%s | Actify Studio" },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <LanguageProvider locale="zh">
      <div lang="zh-CN">
        {/* Resolve Studio's separate clock mode before its client shell hydrates. */}
        <script dangerouslySetInnerHTML={{ __html: `
          try {
            const saved = localStorage.getItem("actify-studio-theme");
            const hour = new Date().getHours();
            document.documentElement.dataset.studioStart =
              saved === "0" || (saved === "2" && (hour < 7 || hour >= 18)) ? "dark" : "light";
          } catch {}
        ` }} />
        <AdminShell>{children}</AdminShell>
      </div>
    </LanguageProvider>
  );
}
