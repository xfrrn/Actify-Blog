import { categoryOf, defaultCategories } from "./categories.ts";
import { randomBytes, createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { database, transaction } from "./cms-db.ts";
import { CmsError } from "./cms-store.ts";
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const key = () => randomBytes(32).toString("hex");
export function mailEnabled() {
  return Boolean(
    process.env.ACTIFY_MAIL_ENABLED === "1" &&
    process.env.SMTP_URL?.startsWith("smtps://") &&
    process.env.MAIL_FROM &&
    process.env.SITE_ORIGIN?.startsWith("https://"),
  );
}
export async function deliver(to: string, subject: string, text: string) {
  if (!mailEnabled()) throw new CmsError(503, "Email is disabled");
  await nodemailer.createTransport(process.env.SMTP_URL!).sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject,
    text,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}
export async function issueLogin(
  email: string,
  locale: string,
  send = deliver,
) {
  const db = await database(),
    token = key();
  const id = (
    await db.query(
      "INSERT INTO readers(email,locale) VALUES($1,$2) ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id",
      [email, locale],
    )
  ).rows[0].id;
  await db.query("DELETE FROM reader_keys WHERE expires<=now()");
  await db.query(
    "INSERT INTO reader_keys VALUES($1,$2,'login',now()+interval '15 min')",
    [hash(token), id],
  );
  const zh = locale === "zh";
  await send(
    email,
    zh ? "登录 Actify 书架" : "Sign in to Actify",
    (zh
      ? "15 分钟内打开链接并确认登录。如果不是你请求的，请忽略。"
      : "Confirm within 15 minutes. Ignore if you did not request this.") +
      "\n" +
      process.env.SITE_ORIGIN +
      "/reader#login=" +
      token,
  );
}
export async function redeem(token: string) {
  return transaction(async (db) => {
    const row = (
      await db.query(
        "DELETE FROM reader_keys WHERE hash=$1 AND purpose='login' AND expires>now() RETURNING reader_id",
        [hash(token)],
      )
    ).rows[0];
    if (!row) throw new CmsError(400, "Invalid or expired link");
    const session = key();
    await db.query(
      "INSERT INTO reader_keys VALUES($1,$2,'session',now()+interval '30 days')",
      [hash(session), row.reader_id],
    );
    return session;
  });
}
export async function reader(session: string) {
  const db = await database();
  const row = (
    await db.query(
      "SELECT r.id,r.locale,r.topic,r.subscribed FROM readers r JOIN reader_keys k ON k.reader_id=r.id WHERE k.hash=$1 AND k.purpose='session' AND expires>now()",
      [hash(session)],
    )
  ).rows[0];
  if (!row) return null;
  return {
    ...row,
    saved: (
      await db.query("SELECT slug FROM bookmarks WHERE reader_id=$1", [row.id])
    ).rows.map((v) => v.slug),
  };
}
export async function revoke(session: string) {
  await (
    await database()
  ).query("DELETE FROM reader_keys WHERE hash=$1", [hash(session)]);
}
export async function unsubscribe(token: string) {
  await transaction(async (db) => {
    const row = (
      await db.query(
        "DELETE FROM reader_keys WHERE hash=$1 AND purpose='unsubscribe' AND expires>now() RETURNING reader_id",
        [hash(token)],
      )
    ).rows[0];
    if (!row) throw new CmsError(400, "Expired link");
    await db.query("UPDATE readers SET subscribed=false WHERE id=$1", [
      row.reader_id,
    ]);
    await db.query(
      "DELETE FROM reader_keys WHERE reader_id=$1 AND purpose='unsubscribe'",
      [row.reader_id],
    );
  });
}
export async function digestPreview(locale: string, topic: string) {
  const db = await database();
  const catalog = topic
    ? ((
        await db.query(
          "SELECT settings->'categories' categories FROM site_config WHERE id=1",
        )
      ).rows[0]?.categories ?? defaultCategories)
    : [];
  const rows = await db.query(
    `SELECT slug,published->$1 AS post FROM content WHERE kind='posts' AND deleted_at IS NULL AND published ? $1 AND EXISTS(SELECT 1 FROM revisions WHERE content_id=content.id AND reason='publish' AND locale=$1 AND created_at>=now()-interval '7 days') ORDER BY updated_at DESC`,
    [locale],
  );
  const selected = categoryOf(topic, catalog);
  return rows.rows
    .filter(({ post: p }) => {
      if (p.hideFromFeed) return false;
      if (!topic || p.tags.includes(topic)) return true;
      const category = categoryOf(p.category, catalog);
      return category
        ? category.visible && category === selected
        : p.category === topic && !topic.startsWith("@");
    })
    .map(
      ({ post: p, slug }) =>
        p.title +
        "\n" +
        p.description +
        "\n" +
        process.env.SITE_ORIGIN +
        (locale === "zh" ? "/zh" : "") +
        "/blog/" +
        slug,
    )
    .join("\n\n");
}
export async function deliverDigests(send = deliver) {
  const db = await database();
  const { rows } = await db.query(
    "SELECT id,email,locale,topic FROM readers WHERE subscribed ORDER BY id",
  );
  let count = 0;
  for (const r of rows) {
    const body = await digestPreview(r.locale, r.topic);
    if (!body) continue;
    const token = key();
    const week = await transaction(async (client) => {
      const result = await client.query(
        `INSERT INTO digests SELECT id,date_trunc('week',now() AT TIME ZONE 'Asia/Shanghai')::date,'sending' FROM readers WHERE id=$1 AND subscribed AND locale=$2 AND topic=$3 ON CONFLICT DO NOTHING RETURNING week::text`,
        [r.id, r.locale, r.topic],
      );
      if (!result.rowCount) return null;
      await client.query(
        "INSERT INTO reader_keys VALUES($1,$2,'unsubscribe',now()+interval '2 years')",
        [hash(token), r.id],
      );
      return result.rows[0].week;
    });
    if (!week) continue;
    const zh = r.locale === "zh";
    try {
      await send(
        r.email,
        zh ? "Actify 湖畔周报" : "Actify Weekly",
        body +
          "\n\n" +
          (zh ? "退订" : "Unsubscribe") +
          " · " +
          process.env.SITE_ORIGIN +
          "/reader#unsubscribe=" +
          token,
      );
    } catch {
      await db.query(
        "UPDATE digests SET state='check_delivery' WHERE reader_id=$1 AND week=$2",
        [r.id, week],
      );
      continue;
    }
    await db.query(
      "UPDATE digests SET state='sent' WHERE reader_id=$1 AND week=$2",
      [r.id, week],
    );
    count++;
  }
  return count;
}
