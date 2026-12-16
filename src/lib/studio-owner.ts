import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { PoolClient } from "pg";
import { database, transaction } from "./cms-db.ts";
import { CmsError } from "./cms-store.ts";
import {
  digest,
  checkPassword,
  consumeLimit,
  ownerState,
  validSession,
  issueSession,
} from "./admin-auth.ts";
import { grantAction, issueGrant } from "./mcp-access.ts";
import { deliver, mailSettings } from "./reader-mail.ts";
import { verifyOwnerPassword } from "./owner-password.ts";
import { maskEmail } from "./readers.ts";

const id = z.int().positive().max(2147483647);
const mailbox = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .transform((value) => (/^\d+$/.test(value) ? value + "@qq.com" : value))
  .pipe(z.email("请填写有效邮箱地址。"));
const action = z.discriminatedUnion("purpose", [
  z.strictObject({ purpose: z.literal("login"), email: mailbox }),
  z.strictObject({ purpose: z.literal("bind"), id }),
  grantAction,
]);
export const startSchema = z.strictObject({
  action,
  username: z.string().max(128).optional(),
  password: z.string().max(256).optional(),
});
const code = z.string().regex(/^\d{8}$/, "请填写八位验证码。");
export const finishSchema = z.strictObject({
  action,
  code,
  current: code.optional(),
});
type Owner = Awaited<ReturnType<typeof ownerState>>;
type Action = z.infer<typeof action>;
type Db = PoolClient | Awaited<ReturnType<typeof database>>;
const invalid = () =>
  new CmsError(400, "验证码错误或已失效，请在原浏览器重新验证。");
const denied = () => new CmsError(401, "登录状态已改变，请重新登录。");
const otp = () => randomInt(100000000).toString().padStart(8, "0");

async function recipient(db: Db, a: Action, owner: Owner) {
  if (a.purpose === "login") return a.email;
  if (a.purpose === "agent") {
    if (!owner.email) throw denied();
    return owner.email;
  }
  const {
    rows: [reader],
  } = await db.query<{ email: string }>(
    "SELECT email FROM readers WHERE id=$1 AND NOT registration_pending AND suspended_at IS NULL",
    [a.id],
  );
  if (
    !reader ||
    !z.email().safeParse(reader.email).success ||
    owner.reader_id === a.id
  )
    throw new CmsError(409, "请选择其他已注册且正常使用的邮箱。");
  return reader.email;
}

// The random ticket stays in an HttpOnly cookie. Codes cannot be used across
// browsers, purposes, generations, recipients or initiating admin sessions.
function proof(
  ticket: string,
  a: Action,
  owner: Owner,
  email: string,
  session: string,
  version: number,
  value: string,
  current?: string,
) {
  return digest(
    JSON.stringify([
      ticket,
      a,
      owner.generation,
      owner.email,
      email,
      session,
      version,
      value,
      current,
    ]),
  );
}
export async function begin(
  input: z.infer<typeof startSchema>,
  session: string,
  ip: string,
) {
  const a = input.action,
    db = await database();
  const owner = await ownerState(db);
  if (a.purpose !== "login" && !(await validSession(session))) throw denied();
  if (a.purpose === "bind" && !owner.reader_id)
    await checkPassword(input.username || "", input.password || "");
  if (a.purpose === "login" && owner.password_hash) {
    // Derive even on an unknown mailbox. Never put the password in a challenge.
    const ok = await verifyOwnerPassword(
      owner.password_hash,
      input.password ?? "",
    );
    if (!ok || a.email !== owner.email)
      throw new CmsError(401, "邮箱或管理密码不正确。");
  }
  const email = await recipient(db, a, owner);
  const settings = await mailSettings();
  if (!settings.enabled)
    throw new CmsError(503, "邮件服务不可用，请检查发信配置。");
  const bucket = a.purpose === "login" ? "signin" : "change";
  await consumeLimit("studio:mail:" + bucket + ":" + digest(email), 3, 900);
  await consumeLimit("studio:send:" + ip + ":" + bucket, 6, 900);
  const ticket = randomBytes(32).toString("hex");
  const value = otp(),
    current = a.purpose === "bind" && owner.email ? otp() : undefined;
  const target = a.purpose === "login" ? "" : session;
  await db.query("DELETE FROM reader_challenges WHERE expires<=now()");
  await db.query(
    `INSERT INTO reader_challenges(ticket,proof,expires,locale,purpose)
    VALUES($1,$2,now()+interval '5 minutes','zh',$3)`,
    [
      digest(ticket),
      proof(ticket, a, owner, email, target, settings.version, value, current),
      "studio:" + a.purpose,
    ],
  );
  const send = async () => {
    if (a.purpose === "login" && owner.email !== email) return;
    const notify = (to: string, label: string, digits: string) =>
      deliver(
        settings.mode === "local" ? to.replace(/@[^@]+$/, "@example.test") : to,
        "Actify 工作室 · " + label,
        "你正在进行" +
          label +
          "。验证码为 " +
          digits +
          "，5 分钟内在原浏览器输入。请勿转发。如非本人操作，请忽略此邮件并检查邮箱安全。",
      );
    try {
      if (current && owner.email)
        await notify(
          owner.email,
          "将唯一管理员转交给 " + maskEmail(email),
          current,
        );
      await notify(
        email,
        a.purpose === "login"
          ? "管理员登录"
          : a.purpose === "bind"
            ? "绑定唯一管理员"
            : "创建 MCP 连接（" + a.scope + "，" + a.minutes + " 分钟）",
        value,
      );
    } catch {
      await db.query("DELETE FROM reader_challenges WHERE ticket=$1", [
        digest(ticket),
      ]);
      throw new CmsError(503, "验证码未送达。请检查邮箱或稍后再试。");
    }
  };
  return { ticket, send };
}

export async function finish(
  input: z.infer<typeof finishSchema>,
  ticket: string,
  session: string,
) {
  if (!/^[a-f0-9]{64}$/.test(ticket)) throw invalid();
  const a = input.action;
  const result = await transaction(async (db) => {
    const owner = await ownerState(db, true);
    if (a.purpose !== "login" && !(await validSession(session, db)))
      throw denied();
    const key = digest(ticket);
    const {
      rows: [challenge],
    } = await db.query<{ proof: string }>(
      `SELECT proof FROM reader_challenges
      WHERE ticket=$1 AND purpose=$2 AND tries<5 AND expires>now() FOR UPDATE`,
      [key, "studio:" + a.purpose],
    );
    if (!challenge) return null;
    const email = await recipient(db, a, owner);
    if (a.purpose === "bind")
      await db.query("SELECT pg_advisory_xact_lock(816276, 2)");
    const version =
      (await db.query("SELECT version FROM reader_mail WHERE id=1")).rows[0]
        ?.version || 0;
    const expected = proof(
      ticket,
      a,
      owner,
      email,
      a.purpose === "login" ? "" : session,
      version,
      input.code,
      input.current,
    );
    if (
      !timingSafeEqual(Buffer.from(challenge.proof), Buffer.from(expected)) ||
      (a.purpose === "login" && email !== owner.email)
    ) {
      // A failed attempt must commit even though the HTTP response is an error.
      await db.query(
        "UPDATE reader_challenges SET tries=tries+1 WHERE ticket=$1",
        [key],
      );
      return null;
    }
    await db.query("DELETE FROM reader_challenges WHERE ticket=$1", [key]);
    if (a.purpose === "agent") {
      return issueGrant(db, owner.generation, a);
    }
    if (a.purpose === "bind") {
      await db.query(
        "UPDATE studio_owner SET reader_id=$1,generation=generation+1,changed_at=now(),password_hash=NULL WHERE id=1",
        [a.id],
      );
      await db.query("DELETE FROM sessions");
      await db.query(
        "DELETE FROM reader_challenges WHERE purpose LIKE 'studio:%'",
      );
      return { bound: true };
    }
    await db.query(
      "UPDATE readers SET registration_pending=false,registered_at=now() WHERE id=$1 AND registration_pending",
      [owner.reader_id],
    );
    return { token: await issueSession(db, "owner:" + owner.generation) };
  });
  if (!result) throw invalid();
  return result;
}

export const usersInput = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("list"),
    q: z.string().trim().max(254),
    page: id.max(100000),
    filter: z.enum(["all", "active", "suspended", "owner"]),
  }),
  z.strictObject({ action: z.enum(["suspend", "resume", "revoke"]), id }),
]);
export async function users(
  input: z.infer<typeof usersInput>,
  session: string,
) {
  if (input.action === "list")
    return listUsers(input.q, input.page, input.filter);
  return transaction(async (db) => {
    const owner = await ownerState(db, true);
    if (!(await validSession(session, db))) throw denied();
    if (input.id === owner.reader_id)
      throw new CmsError(409, "不能对当前管理员执行此操作。");
    const row = await db.query(
      "SELECT id FROM readers WHERE id=$1 AND NOT registration_pending FOR UPDATE",
      [input.id],
    );
    if (!row.rowCount) throw new CmsError(404, "找不到已注册用户。");
    if (input.action !== "revoke")
      await db.query(
        "UPDATE readers SET suspended_at=CASE WHEN $2 THEN now() ELSE NULL END WHERE id=$1",
        [input.id, input.action === "suspend"],
      );
    await db.query(
      "DELETE FROM reader_keys WHERE reader_id=$1 AND purpose IN ('session','login')",
      [input.id],
    );
    return { ok: true };
  });
}
type UserRow = {
  id: number;
  email: string;
  locale: string;
  registered_at: string | null;
  suspended_at: string | null;
  subscribed: boolean;
  owner: boolean;
};
export async function listUsers(q = "", page = 1, filter = "all") {
  const db = await database();
  const [
    owner,
    mail,
    {
      rows: [data],
    },
  ] = await Promise.all([
    ownerState(db),
    mailSettings(),
    db.query<{
      registered: number;
      suspended: number;
      total: number;
      items: UserRow[] | null;
    }>(
      `WITH members AS (
      SELECT r.id,email,locale,registered_at,subscribed,suspended_at,coalesce(r.id=o.reader_id,false) AS owner
      FROM readers r CROSS JOIN studio_owner o WHERE NOT registration_pending
    ), matches AS (
      SELECT * FROM members WHERE (strpos(lower(email),lower($1))>0 OR id::text=$1)
        AND CASE $2 WHEN 'owner' THEN owner WHEN 'active' THEN suspended_at IS NULL
          WHEN 'suspended' THEN suspended_at IS NOT NULL ELSE true END
    )
    SELECT (SELECT count(*)::int FROM members) AS registered,
      (SELECT count(*)::int FROM members WHERE suspended_at IS NOT NULL) AS suspended,
      (SELECT count(*)::int FROM matches) AS total,
      (SELECT json_agg(t) FROM (SELECT * FROM matches ORDER BY owner DESC,id DESC LIMIT 20 OFFSET $3) t) AS items`,
      [q, filter, (page - 1) * 20],
    ),
  ]);
  const items = (data.items || []).map((r) => ({
    ...r,
    email: maskEmail(r.email),
  }));
  return {
    items,
    total: Number(data.total),
    registered: Number(data.registered),
    suspended: Number(data.suspended),
    owner: owner.email ? maskEmail(owner.email) : null,
    ownerId: owner.reader_id,
    mail: mail.enabled,
  };
}
export type UsersPage = Awaited<ReturnType<typeof listUsers>>;
