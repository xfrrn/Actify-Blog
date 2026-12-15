import { requireAdminPage } from "@/lib/admin-page";
import { reviewQueue } from "@/lib/drift/store";
import { bottleDesk } from "@/lib/drift/rules";
import { BottleReview } from "@/components/admin/bottle-review";

export default async function BottlePage() {
  await requireAdminPage();
  const [initial, desk] = await Promise.all([reviewQueue(), bottleDesk()]);
  return <BottleReview initial={initial} desk={desk} />;
}
