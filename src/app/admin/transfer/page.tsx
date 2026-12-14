import { requireAdminPage } from "@/lib/admin-page";
import { Transfer } from "@/components/admin/transfer";
export default async function Page() {
  await requireAdminPage();
  return <Transfer />;
}
