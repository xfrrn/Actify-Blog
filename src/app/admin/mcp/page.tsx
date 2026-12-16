import { requireAdminPage } from "@/lib/admin-page";
import { connectionList } from "@/lib/mcp-access";
import { McpDesk } from "@/components/admin/mcp-desk";
import "./mcp.css";

export default async function McpPage() {
  await requireAdminPage();
  return <McpDesk initial={await connectionList()} />;
}
