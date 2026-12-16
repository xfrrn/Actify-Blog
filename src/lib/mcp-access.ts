import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PoolClient } from "pg";
import { database, transaction } from "./cms-db.ts";
import { CmsError } from "./cms-store.ts";
import {
  digest,
  issueSession,
  ownerState,
  validSession,
} from "./admin-auth.ts";
import { mailSettings } from "./reader-mail.ts";

const scope = z.enum(["read", "drafts", "manage"]);
type Scope = z.infer<typeof scope>;
export const grantAction = z.strictObject({
  purpose: z.literal("agent"),
  label: z
    .string()
    .trim()
    .min(1)
    .max(48)
    .regex(/^[^\p{Cc}\p{Cf}]+$/u),
  scope,
  minutes: z.literal([15, 60, 1440, 10080, 129600]),
});
export const connectionInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("list") }),
  z.strictObject({ action: z.literal("revoke"), id: z.uuid() }),
  z.strictObject({ action: z.literal("disconnect") }),
]);

// Caller holds the singleton owner row lock and has verified a proof covering all options.
export async function issueGrant(
  db: PoolClient,
  generation: number,
  input: z.infer<typeof grantAction>,
) {
  if (!generation) throw new CmsError(409, "请先绑定管理员。");
  const {
    rows: [row],
  } = await db.query(
    "SELECT count(*)::int AS n FROM sessions WHERE grant_id IS NOT NULL AND expires>$1",
    [Date.now()],
  );
  if (row.n >= 12)
    throw new CmsError(409, "最多同时授权 12 个连接，请先撤销不用的连接。");
  const grant = await issueSession(
    db,
    "agent:" + generation,
    input.minutes * 60,
  );
  const id = randomUUID();
  await db.query(
    "UPDATE sessions SET grant_id=$2, grant_label=$3, grant_scope=$4, issued_ms=$5 WHERE hash=$1",
    [digest(grant), id, input.label, input.scope, Date.now()],
  );
  return { grant, id };
}

type Connection = {
  id: string;
  label: string;
  scope: Scope;
  created: number;
  expires: number;
  last: number | null;
};
export async function connectionList() {
  const db = await database();
  const now = Date.now();
  const [mail, records] = await Promise.all([
    mailSettings(),
    db.query<Connection>(
      `SELECT grant_id id,grant_label label,grant_scope scope,issued_ms::float8 created,
      expires::float8 expires,last_used_ms::float8 last FROM sessions s JOIN studio_owner o ON s.credential='agent:'||o.generation
      WHERE grant_id IS NOT NULL AND expires>$1 ORDER BY issued_ms DESC`,
      [now],
    ),
  ]);
  return {
    bound: mail.ownerBound,
    mail: mail.enabled,
    items: records.rows,
    now,
  };
}
export type Connections = Awaited<ReturnType<typeof connectionList>>;

export async function connections(
  input: z.infer<typeof connectionInput>,
  session: string,
) {
  if (input.action === "list") return connectionList();
  await transaction(async (db) => {
    await ownerState(db, true);
    if (!(await validSession(session, db)))
      throw new CmsError(401, "请重新登录。");
    if (input.action === "disconnect") {
      await db.query("DELETE FROM sessions WHERE credential LIKE 'agent:%'");
      await db.query(
        "DELETE FROM reader_challenges WHERE purpose='studio:agent'",
      );
    } else {
      await db.query(
        "DELETE FROM sessions WHERE grant_id=$1 AND credential LIKE 'agent:%'",
        [input.id],
      );
    }
  });
  return connectionList();
}

export async function authenticateAgent(header: string) {
  const token = /^Bearer ([a-f0-9]{64})$/.exec(header)?.[1];
  const invalid = () => new CmsError(401, "MCP 授权无效、已过期或已撤销。");
  if (!token) throw invalid();
  const db = await database();
  const now = Date.now();
  const {
    rows: [row],
  } = await db.query<{
    id: string;
    access: Scope;
    expires: string;
    used: string | null;
  }>(
    `SELECT grant_id id,grant_scope access,expires,last_used_ms used FROM sessions s JOIN studio_owner o
    ON s.credential='agent:'||o.generation WHERE o.generation>0 AND s.hash=$1 AND s.expires>$2 AND grant_id IS NOT NULL`,
    [digest(token), now],
  );
  if (!row || !scope.safeParse(row.access).success) throw invalid();
  // One activity write per minute at most, without extending the lifetime.
  if (Number(row.used) < now - 60000)
    await db.query(
      "UPDATE sessions SET last_used_ms=$1 WHERE grant_id=$2 AND (last_used_ms IS NULL OR last_used_ms<$3)",
      [now, row.id, now - 60000],
    );
  return { mode: row.access, expires: Number(row.expires) };
}

export function checkAgentRoute(
  mode: Scope,
  method: string,
  section: string,
  id?: string,
) {
  const get = method === "GET",
    post = method === "POST",
    patch = method === "PATCH";
  const manage = mode === "manage",
    draft = mode !== "read";
  if (section === "session" && !id && get) return;
  if (section === "history" && id && get) return;
  if (section === "settings" && !id && (get || (manage && patch))) return;
  if (section === "import" && !id && post && draft) return;
  if (
    section === "media" &&
    (get || (draft && post && !id) || (manage && method === "DELETE" && id))
  )
    return;
  if (
    (section === "posts" || section === "projects") &&
    (get || (draft && ((patch && id) || (post && !id))))
  )
    return;
  if (
    section === "lake" &&
    id === "bottle-rules" &&
    (get || post || (manage && patch))
  )
    return;
  if (section === "lake" && id === "bottles" && (get || (manage && post)))
    return;
  throw new CmsError(403, "该 MCP 连接没有此权限。");
}
