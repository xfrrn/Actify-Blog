import { requireAdminPage } from "@/lib/admin-page";
import { insights, periodFor, periods } from "@/lib/insights";
import { Dashboard } from "./dashboard";
import "./insights.css";

export const metadata = { title: "数据分析" };

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string | string[] }>;
}) {
  await requireAdminPage();
  const span = periodFor((await searchParams).days);
  const data = await insights(span);
  return <Dashboard data={data} periods={periods} />;
}
