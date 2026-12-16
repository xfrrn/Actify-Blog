import { isPublicCategory, categoryOf, defaultCategories } from "./categories.ts";
import { randomBytes, createHash, randomInt, timingSafeEqual } from "node:crypto";
import { deliver } from "./reader-mail.ts";
export { deliver, mailEnabled } from "./reader-mail.ts";
import { database, transaction } from "./cms-db.ts";
import { CmsError } from "./cms-store.ts";
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const key = () => randomBytes(32).toString("hex");
export function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  return local.slice(0, Math.min(2, Math.max(1, local.length - 1))) + "***@" + domain;
}
export async function readerIdentity(session: string) {
  if (!/^[a-f0-9]{64}$/.test(session)) return null;
  const user = (
    await (
      await database()
    ).query<{ id: number; email: string }>(
      "SELECT r.id,r.email FROM readers r JOIN reader_keys k ON k.reader_id=r.id WHERE r.suspended_at IS NULL AND k.hash=$1 AND k.purpose='session' AND expires>now()",
      [hash(session)],
    )
  ).rows[0];
  return user ? { id: user.id, email: maskEmail(user.email) } : null;
}
export async function requestCode(email: string, locale: string, send = deliver) {
  const db = await database();
  const ticket = key();
  const code = randomInt(1000000).toString().padStart(6, "0");
  // Only a digest reaches the database. The random ticket remains in the requesting browser.
  await db.query("DELETE FROM reader_challenges WHERE expires<=now()");
  await db.query(
    "INSERT INTO reader_challenges(ticket,proof,expires,locale) VALUES($1,$2,now()+interval '10 minutes',$3)",
    [hash(ticket), hash(ticket + "/" + email + "/" + code), locale],
  );
  try {
    const zh = locale === "zh";
    await send(
      email,
      zh ? "Actify 邮箱验证码" : "Your Actify sign-in code",
      zh
        ? "你正在登录或注册 Actify，验证码为 " +
            code +
            "。\n\n请在 10 分钟内回到申请验证码的浏览器完成验证。请勿转发。如非本人操作，请忽略此邮件。"
        : "Your Actify code is " +
            code +
            ".\n\nEnter it in the browser where you requested it within 10 minutes. Do not share this code. Ignore this email if you did not request it.",
    );
    return ticket;
  } catch {
    await db.query("DELETE FROM reader_challenges WHERE ticket=$1", [hash(ticket)]);
    throw new CmsError(503, "邮件未送达，请稍后再试。");
  }
}
export async function verifyCode(ticket: string, email: string, code: string) {
  const session = await transaction(async (db) => {
    const token = hash(ticket);
    const r = (
      await db.query(
        "SELECT proof,locale FROM reader_challenges WHERE ticket=$1 AND purpose='reader' AND expires>now() AND tries<5 FOR UPDATE",
        [token],
      )
    ).rows[0];
    if (!r) return null;
    if (
      !timingSafeEqual(Buffer.from(r.proof), Buffer.from(hash(ticket + "/" + email + "/" + code)))
    ) {
      // Commit failed attempts before returning an error to the caller.
      await db.query("UPDATE reader_challenges SET tries=tries+1 WHERE ticket=$1", [token]);
      return null;
    }
    await db.query("DELETE FROM reader_challenges WHERE ticket=$1", [token]);
    const user = (
      await db.query(
        `INSERT INTO readers(email,locale,registered_at) VALUES($1,$2,now())
         ON CONFLICT(email) DO UPDATE SET registration_pending=false,
           registered_at=CASE WHEN readers.registration_pending THEN now() ELSE readers.registered_at END
         WHERE readers.suspended_at IS NULL RETURNING id`,
        [email, r.locale],
      )
    ).rows[0];
    if (!user) return null;
    const value = key();
    await db.query(
      "INSERT INTO reader_keys(hash,reader_id,purpose,expires) VALUES($1,$2,'session',now()+interval '30 days')",
      [hash(value), user.id],
    );
    await db.query("DELETE FROM reader_keys WHERE expires<=now()");
    return value;
  });
  if (!session) throw new CmsError(400, "验证码错误或已失效，请重新确认。");
  return session;
}
export async function issueLogin(email: string, locale: string, send = deliver) {
  const db = await database(),
    token = key();
  const id = (
    await db.query(
      "INSERT INTO readers(email,locale,registration_pending) VALUES($1,$2,true) ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id",
      [email, locale],
    )
  ).rows[0].id;
  await db.query("DELETE FROM reader_keys WHERE expires<=now()");
  await db.query("INSERT INTO reader_keys VALUES($1,$2,'login',now()+interval '15 min')", [
    hash(token),
    id,
  ]);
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
    if (
      !row ||
      !(
        await db.query("SELECT id FROM readers WHERE id=$1 AND suspended_at IS NULL FOR UPDATE", [
          row.reader_id,
        ])
      ).rowCount
    )
      throw new CmsError(400, "Invalid or expired link");
    await db.query(
      "UPDATE readers SET registered_at=now(),registration_pending=false WHERE id=$1 AND registration_pending",
      [row.reader_id],
    );
    const session = key();
    await db.query("INSERT INTO reader_keys VALUES($1,$2,'session',now()+interval '30 days')", [
      hash(session),
      row.reader_id,
    ]);
    return session;
  });
}
export async function reader(session: string) {
  const db = await database();
  const row = (
    await db.query(
      "SELECT r.id,r.locale,r.topic,r.subscribed,r.email,EXISTS (SELECT 1 FROM studio_owner o WHERE o.reader_id=r.id) AS studio FROM readers r JOIN reader_keys k ON k.reader_id=r.id WHERE r.suspended_at IS NULL AND k.hash=$1 AND k.purpose='session' AND expires>now()",
      [hash(session)],
    )
  ).rows[0];
  if (!row) return null;
  return {
    ...row,
    email: maskEmail(row.email),
    saved: (await db.query("SELECT slug FROM bookmarks WHERE reader_id=$1", [row.id])).rows.map(
      (v) => v.slug,
    ),
  };
}
export async function revoke(session: string) {
  await (await database()).query("DELETE FROM reader_keys WHERE hash=$1", [hash(session)]);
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
    await db.query("UPDATE readers SET subscribed=false WHERE id=$1", [row.reader_id]);
    await db.query("DELETE FROM reader_keys WHERE reader_id=$1 AND purpose='unsubscribe'", [
      row.reader_id,
    ]);
  });
}
export async function digestPreview(locale: string, topic: string) {
  const db = await database();
  const catalog = topic
    ? ((await db.query("SELECT settings->'categories' categories FROM site_config WHERE id=1"))
        .rows[0]?.categories ?? defaultCategories)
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
        ? isPublicCategory(category, catalog) && !!selected && (category === selected || category.parent === selected.slug)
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
    "SELECT id,email,locale,topic FROM readers WHERE subscribed AND suspended_at IS NULL ORDER BY id",
  );
  let count = 0;
  for (const r of rows) {
    const body = await digestPreview(r.locale, r.topic);
    if (!body) continue;
    const token = key();
    const week = await transaction(async (client) => {
      const result = await client.query(
        `INSERT INTO digests SELECT id,date_trunc('week',now() AT TIME ZONE 'Asia/Shanghai')::date,'sending' FROM readers WHERE id=$1 AND suspended_at IS NULL AND subscribed AND locale=$2 AND topic=$3 ON CONFLICT DO NOTHING RETURNING week::text`,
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
      await db.query("UPDATE digests SET state='check_delivery' WHERE reader_id=$1 AND week=$2", [
        r.id,
        week,
      ]);
      continue;
    }
    await db.query("UPDATE digests SET state='sent' WHERE reader_id=$1 AND week=$2", [r.id, week]);
    count++;
  }
  return count;
}
