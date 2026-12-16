import { requireAdminPage } from "@/lib/admin-page";
import { listUsers } from "@/lib/studio-owner";
import { UserDesk } from "@/components/admin/user-desk";
import "./users.css";

export default async function Users() {
  await requireAdminPage();
  return <UserDesk initial={await listUsers()} />;
}
