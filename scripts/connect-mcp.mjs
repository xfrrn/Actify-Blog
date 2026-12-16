// Local stdio only. Keys are passed by the client, never as command-line arguments.
import { startAdminBridge } from "./admin-mcp.mjs";

const [id, mode] = process.argv.slice(2);
if (!/^[0-9a-f]{32}$/.test(id) || !["read", "drafts", "manage"].includes(mode))
  throw Error("请从工作室的 MCP 连接面板复制启动配置。");
const variable = "ACTIFY_MCP_" + id.toUpperCase();
const password = process.env[variable];
if (!/^[0-9a-f]{64}$/.test(password ?? ""))
  throw Error("请在本机安全配置环境变量 " + variable);
delete process.env[variable];
await startAdminBridge({
  origin: "https://actify.cc",
  mode,
  credentials: () => ({ username: "actify-agent", password }),
});
