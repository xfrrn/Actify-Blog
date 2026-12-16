import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { z } from "zod";
import { database, transaction } from "./cms-db.ts";
import { CmsError } from "./cms-store.ts";

type RecordRow = { sender: string; secret: string; enabled: boolean; version: number };
const blank: RecordRow = { sender: "", secret: "", version: 0, enabled: false };
function mailKey() {
  const value = Buffer.from(
    process.env.READER_MAIL_MASTER_KEY || process.env.LAKE_AI_MASTER_KEY || "",
    "base64",
  );
  if (value.length === 32)
    return Buffer.from(hkdfSync("sha256", value, "actify", "reader/qq-smtp/v1", 32));
}
function protect(sender: string, secret: string) {
  const key = mailKey();
  if (!key) throw new CmsError(503, "请先配置服务端邮件加密密钥。");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from("smtp.qq.com/" + sender));
  return Buffer.concat([iv, c.update(secret, "utf8"), c.final(), c.getAuthTag()]).toString(
    "base64",
  );
}
function open(row: RecordRow) {
  const key = mailKey();
  if (!key || !row.secret) return "";
  try {
    const encoded = Buffer.from(row.secret, "base64");
    const c = createDecipheriv("aes-256-gcm", key, encoded.subarray(0, 12));
    c.setAAD(Buffer.from("smtp.qq.com/" + row.sender));
    c.setAuthTag(encoded.subarray(-16));
    return Buffer.concat([c.update(encoded.subarray(12, -16)), c.final()]).toString("utf8");
  } catch {
    return "";
  }
}
function transportMode() {
  const {
    ACTIFY_MAIL_ENABLED: flag,
    SITE_ORIGIN: site,
    SMTP_URL: url,
    MAIL_FROM: from,
  } = process.env;
  if (flag === "0") return "disabled";
  if (flag === "1" && url?.startsWith("smtps://") && from) {
    if (site?.startsWith("https://")) return "environment";
    try {
      if (
        new URL(site!).hostname === "127.0.0.1" &&
        new URL(process.env.DATABASE_URL!).hostname === "127.0.0.1" &&
        new URL(url).hostname === "127.0.0.1" &&
        from.endsWith("@example.test")
      )
        return "local";
    } catch {
      /* Incomplete local configuration stays disabled. */
    }
  }
  return site?.startsWith("https://") ? "qq" : "offline";
}
async function row(): Promise<RecordRow> {
  return (
    (await (await database()).query<RecordRow>("SELECT * FROM reader_mail WHERE id=1")).rows[0] ??
    blank
  );
}
export async function mailSettings() {
  const r = await row();
  const mode = transportMode();
  return {
    mode,
    ownerBound: !!(await (await database()).query("SELECT reader_id FROM studio_owner WHERE id=1"))
      .rows[0]?.reader_id,
    version: r.version,
    sender: r.sender,
    stored: !!r.secret,
    usable: !!open(r),
    vault: !!mailKey(),
    enabled:
      mode === "environment" || mode === "local" || (mode === "qq" && r.enabled && !!open(r)),
  };
}
export type MailSettings = Awaited<ReturnType<typeof mailSettings>>;
export async function mailEnabled() {
  const mode = transportMode();
  if (mode !== "qq") return mode === "environment" || mode === "local";
  const r = await row();
  return r.enabled && !!open(r);
}
const config = z.strictObject({
  action: z.literal("save"),
  version: z.int().nonnegative(),
  sender: z
    .email()
    .max(254)
    .toLowerCase()
    .refine((v) => /@(qq|foxmail)\.com$/.test(v), "请使用个人 QQ 邮箱地址。"),
  secret: z
    .string()
    .trim()
    .max(128)
    .refine((s) => !s || /^[a-zA-Z0-9]{8,128}$/.test(s), "请填写邮箱生成的 SMTP 授权码。"),
  enabled: z.boolean(),
});
const change = z.discriminatedUnion("action", [
  config,
  z.strictObject({ action: z.literal("verify"), version: z.int().positive() }),
  z.strictObject({ action: z.literal("clear"), version: z.int().positive() }),
]);
const limits = {
  connectionTimeout: 9000,
  socketTimeout: 14000,
  greetingTimeout: 8000,
  disableFileAccess: true,
  disableUrlAccess: true,
};
function qqTransport(r: RecordRow) {
  const pass = open(r);
  if (!pass) throw new CmsError(503, "请重新保存 QQ 邮箱授权码。");
  return nodemailer.createTransport({
    ...limits,
    host: "smtp.qq.com",
    port: 465,
    secure: true,
    auth: { user: r.sender, pass },
  });
}
const conflict = () => new CmsError(409, "配置已变更，请刷新后重试。");
export async function editMail(data: unknown) {
  const d = change.parse(data);
  if (transportMode() !== "qq") throw new CmsError(403, "当前模式不能修改 QQ 邮箱。");
  if (d.action === "verify") {
    const r = await row();
    if (d.version !== r.version) throw conflict();
    try {
      await qqTransport(r).verify();
    } catch {
      throw new CmsError(502, "连接未通过。请检查 SMTP 服务、账号和授权码。");
    }
    return { verified: true };
  }
  await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(816276, 2)");
    const saved =
      (await db.query<RecordRow>("SELECT * FROM reader_mail WHERE id=1 FOR UPDATE")).rows[0] ??
      blank;
    if (saved.version !== d.version) throw conflict();
    const sender = d.action === "clear" ? "" : d.sender;
    const secret = d.action === "clear" ? "" : d.secret ? protect(sender, d.secret) : saved.secret;
    const enabled = d.action === "save" && d.enabled;
    if (d.action === "save" && !d.secret && sender !== saved.sender)
      throw new CmsError(400, "首次配置或更换邮箱时请同时输入授权码。");
    if (enabled && !open({ ...saved, secret, sender }))
      throw new CmsError(400, "启用前请保存有效授权码。");
    if ((await db.query("SELECT reader_id FROM studio_owner WHERE id=1")).rows[0]?.reader_id) {
      if (!enabled) throw new CmsError(409, "管理员依赖邮箱登录，不能停用或清除发信配置。");
      if (secret !== saved.secret || sender !== saved.sender) {
        try {
          await qqTransport({ ...saved, secret, sender }).verify();
        } catch {
          throw new CmsError(502, "新发件账号验证失败，保留原配置。");
        }
      }
    }
    await db.query(
      `INSERT INTO reader_mail(id,version,sender,secret,enabled) VALUES (1,$1,$2,$3,$4)
  ON CONFLICT(id) DO UPDATE SET version=excluded.version,sender=excluded.sender,secret=excluded.secret,enabled=excluded.enabled`,
      [saved.version + 1, sender, secret, enabled],
    );
  });
  return mailSettings();
}
export async function deliver(to: string, subject: string, text: string) {
  const mode = transportMode();
  const r = mode === "qq" ? await row() : null;
  if (mode === "local" && !to.endsWith("@example.test"))
    throw new CmsError(400, "Local test recipient required");
  if (mode !== "environment" && mode !== "local" && !r?.enabled)
    throw new CmsError(503, "Email is disabled");
  try {
    const transport = r
      ? qqTransport(r)
      : nodemailer.createTransport(process.env.SMTP_URL!, limits);
    await transport.sendMail({
      from: r ? { name: "Actify", address: r.sender } : process.env.MAIL_FROM,
      to,
      subject,
      text,
      disableUrlAccess: true,
      disableFileAccess: true,
    });
  } catch {
    throw new CmsError(503, "邮件未送达，请稍后再试。");
  }
}
