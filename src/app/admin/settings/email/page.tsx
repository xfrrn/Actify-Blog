import { requireAdminPage } from "@/lib/admin-page";
import { mailSettings } from "@/lib/reader-mail";
import { ReaderMailSettings } from "@/components/admin/reader-mail-settings";

export default async function MailPage() {
  await requireAdminPage();
  return <ReaderMailSettings initial={await mailSettings()} />;
}
