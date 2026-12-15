import { requireAdminPage } from "@/lib/admin-page";
import { desk } from "@/lib/lake-ai/service";
import { LakeDesk } from "@/components/admin/lake-desk";
import "./lake-desk.css";

export default async function LakePage() {
  await requireAdminPage();
  return <LakeDesk initial={await desk()} />;
}
