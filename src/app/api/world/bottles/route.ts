import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { apiError, json, readJson } from "@/lib/admin-http";
import { clientIp, consumeLimit } from "@/lib/admin-auth";
import { readerIdentity, mailEnabled } from "@/lib/readers";
import { bottleAction, BottleRejected } from "@/lib/drift/store";

export const runtime = "nodejs";
const name = "actify-drift";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");

export async function POST(req: Request) {
  try {
    const data = await readJson(req, 4096);
    const jar = await cookies();
    const token = jar.get(name)?.value;
    const known = token && /^[a-f0-9]{64}$/.test(token);
    const session = jar.get("actify-reader")?.value || "";
    const user = await readerIdentity(session);
    const value = known ? token : randomBytes(32).toString("hex");
    const guest = "guest:" + hash(value);
    const actor = user ? "reader:" + user.id : guest;
    // The marker only detects a change of session in another browser tab.
    const marker = hash("drift-context/" + (user ? session : value)).slice(0, 24);
    const expected = req.headers.get("x-bottle-context");
    if (expected && expected !== marker) return json({ error: "Account changed" }, 401);
    if (!user) {
      const publicAction =
        data?.action === "pick" || data?.action === "report" || data?.action === "box";
      if (!publicAction || data?.view === "sent" || (!known && data?.action !== "box"))
        return json({ error: "Sign in first" }, 401);
    }
    const ip = clientIp(req);
    await consumeLimit("drift:read:" + hash(ip), ip === "direct" ? 900 : 150, 60);
    if (data?.action !== "box") {
      await consumeLimit("drift:player:" + actor, 24, 60);
      await consumeLimit("drift:write:" + hash(ip), ip === "direct" ? 240 : 60, 60);
    }
    const result = await bottleAction(actor, data, known ? guest : undefined);
    const res = json({
      ...result,
      account: user?.email ?? null,
      marker,
      canSignIn: !user && (await mailEnabled()),
    });
    if (!known && !user) {
      const secure =
        process.env.SITE_ORIGIN?.startsWith("https://") || new URL(req.url).protocol === "https:";
      res.headers.set(
        "Set-Cookie",
        `${name}=${value}; Path=/api/world/bottles; Max-Age=15552000; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`,
      );
    }
    return res;
  } catch (e) {
    if (e instanceof BottleRejected) return json({ error: e.message, reason: e.reason }, 422);
    return apiError(e);
  }
}
