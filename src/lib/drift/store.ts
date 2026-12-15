import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { transaction, database } from "../cms-db.ts";
import { noteSchema as body } from "./keywords.ts";
import { screen } from "./rules.ts";
import { CmsError } from "../cms-store.ts";
import {
  maxCatches,
  maxHops,
  maxLetters,
  type Seal,
  shores,
  type Box,
  type Letter,
  type Page,
  type Queue,
  type Review,
  type Shore,
} from "./contract.ts";

const code = z.uuid();
export class BottleRejected extends CmsError {
  readonly reason: "keyword" | "contact";
  constructor(reason: "keyword" | "contact") {
    super(
      422,
      reason === "contact" ? "请移除联系方式或网址。" : "内容未通过关键词检查，请修改后再试。",
    );
    this.reason = reason;
  }
}
const shore = z.enum(Object.keys(shores) as [Shore, ...Shore[]]);
const locale = z.enum(["zh", "en"]);
const page = z.int().min(1).max(10000);
const cursor = { view: z.enum(["sent", "caught"]), page };
const address = { locale, nonce: code };
const input = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("adopt"), id: code }),
  z.strictObject({ action: z.literal("box"), ...cursor }),
  z.strictObject({
    action: z.literal("cast"),
    ...address,
    body,
    shore,
    seal: z.enum(["moon", "sun", "sprout"]),
  }),
  z.strictObject({ action: z.literal("pick"), ...address, shore }),
  z.strictObject({ action: z.literal("reply"), ...address, id: code, body, ...cursor }),
  z.strictObject({ action: z.literal("withdraw"), id: code, ...cursor }),
  z.strictObject({ action: z.literal("report"), id: code, ...cursor }),
]);

async function allowance(db: PoolClient, actor: string) {
  const {
    rows: [row],
  } = await db.query<{ casts: number; picks: number }>(
    `SELECT
 $2::int-(SELECT count(*)::int FROM lake_letters WHERE owner=$1 AND parent IS NULL AND created>now()-interval '24 hours') casts,
 $3::int-(SELECT count(*)::int FROM lake_catches WHERE catcher=$1 AND created>now()-interval '24 hours') picks`,
    [actor, maxLetters, maxCatches],
  );
  return row;
}
const size = 6;
const visibleCatch =
  "c.catcher=$1 AND (a.status='live' OR EXISTS (SELECT FROM lake_letters x WHERE x.parent=a.id AND x.owner=$1 AND x.status<>'withdrawn'))";
// Keep the real catch time and the order of stops on the bottle's journey.
async function catchPage(db: PoolClient, actor: string, id: string) {
  const {
    rows: [row],
  } = await db.query(
    `SELECT position FROM (
      SELECT a.id,row_number() OVER (ORDER BY c.created DESC,a.id) AS position
      FROM lake_letters a JOIN lake_catches c ON c.letter=a.id
      WHERE a.parent IS NULL AND ${visibleCatch}
    ) AS book WHERE id=$2`,
    [actor, id],
  );
  return Math.ceil(Number(row.position) / size);
}
// Neither participant can request a stranger's mailbox. Catchers can only see
// their own reply, senders can only see replies that passed moderation.
async function mailbox(db: PoolClient, actor: string, pos: Page, landed?: string): Promise<Box> {
  const sent = pos.view === "sent";
  const { rows } = await db.query<Letter>(
    `
 SELECT a.id,a.shore,a.seal,CASE WHEN a.status='live' OR a.owner=$1 THEN a.body ELSE '' END body,a.status,a.created AS at,
    EXISTS(SELECT FROM lake_flags WHERE letter=a.id AND reporter=$1) reported,
    ARRAY(SELECT shore FROM lake_catches WHERE letter=a.id ORDER BY created) journey,
    COALESCE((SELECT json_agg(json_build_object('id',r.id,'body',r.body,'status',r.status,
    'at',r.created,'shore',r.shore,'reported',EXISTS(SELECT FROM lake_flags WHERE letter=r.id AND reporter=$1)) ORDER BY r.created DESC) FROM lake_letters r
    WHERE r.parent=a.id AND ${sent ? "r.status='live' AND a.status='live'" : "r.owner=$1"}),'[]') replies
 FROM lake_letters a ${sent ? "" : "JOIN lake_catches c ON c.letter=a.id"}
 WHERE a.parent IS NULL AND ${sent ? "a.owner=$1" : visibleCatch}
 ORDER BY ${sent ? "a" : "c"}.created DESC,a.id LIMIT $2 OFFSET $3`,
    [actor, size + 1, (pos.page - 1) * size],
  );
  const {
    rows: [counts],
  } = await db.query<{ answers: number }>(
    `SELECT count(*)::int answers FROM lake_letters r
 JOIN lake_letters a ON a.id=r.parent WHERE a.owner=$1 AND r.status='live' AND a.status='live'`,
    [actor],
  );
  return {
    ...pos,
    ...(await allowance(db, actor)),
    answers: counts.answers,
    items: rows.slice(0, size),
    more: rows.length > size,
    landed,
  };
}
function missing(): never {
  throw new CmsError(409, "这封信的状态已变化，请刷新瓶簿。");
}
async function pick(
  db: PoolClient,
  actor: string,
  data: Extract<z.infer<typeof input>, { action: "pick" }>,
) {
  const {
    rows: [old],
  } = await db.query("SELECT letter FROM lake_catches WHERE catcher=$1 AND nonce=$2", [
    actor,
    data.nonce,
  ]);
  if (old) return old.letter as string;
  if ((await allowance(db, actor)).picks <= 0) throw new CmsError(429, "过去 24 小时已经捞满 5 只。");
  // Seek from a random UUID, then wrap once. No full-table ORDER BY random().
  const start = randomUUID();
  for (const lang of [data.locale, data.locale === "zh" ? "en" : "zh"])
    for (const side of [">=", "<"]) {
      const {
        rows: [chosen],
      } = await db.query(
        `SELECT a.id FROM lake_letters a WHERE
    a.parent IS NULL AND a.status='live' AND a.hops<5 AND a.owner<>$1 AND a.locale=$2 AND a.id ${side} $3
    AND NOT EXISTS(SELECT FROM lake_catches c WHERE c.letter=a.id AND c.catcher=$1)
    ORDER BY a.id LIMIT 1 FOR UPDATE OF a SKIP LOCKED`,
        [actor, lang, start],
      );
      if (!chosen) continue;
      await db.query("INSERT INTO lake_catches(letter,catcher,shore,nonce) VALUES($1,$2,$3,$4)", [
        chosen.id,
        actor,
        data.shore,
        data.nonce,
      ]);
      await db.query("UPDATE lake_letters SET hops=hops+1 WHERE id=$1 AND hops<$2", [
        chosen.id,
        maxHops,
      ]);
      return chosen.id as string;
    }
}
// Always lock the root before a reply, including during moderation and recall.
async function lock(db: PoolClient, id: string) {
  const {
    rows: [root],
  } = await db.query(
    `SELECT a.id,a.owner,a.status,a.seal FROM lake_letters a
 WHERE a.id=(SELECT COALESCE(parent,id) FROM lake_letters WHERE id=$1) FOR UPDATE`,
    [id],
  );
  if (!root) missing();
  const {
    rows: [m],
  } = await db.query("SELECT owner,status,version FROM lake_letters WHERE id=$1 FOR UPDATE", [id]);
  return { root, m };
}
async function received(db: PoolClient, id: string, actor: string) {
  const {
    rows: [row],
  } = await db.query<{ shore: Shore }>(
    "SELECT shore FROM lake_catches WHERE letter=$1 AND catcher=$2",
    [id, actor],
  );
  return row?.shore;
}

export async function bottleAction(actor: string, raw: unknown, guest?: string) {
  const d = input.parse(raw);
  if (
    actor.startsWith("guest:") &&
    !(
      d.action === "pick" ||
      (d.action === "box" && d.view === "caught") ||
      (d.action === "report" && d.view === "caught")
    )
  )
    throw new CmsError(401, "请先登录。");
  const result = await transaction(async (db) => {
    if (d.action === "box") {
      await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      return mailbox(db, actor, { view: d.view, page: d.page });
    }
    await db.query("SELECT pg_advisory_xact_lock(816276,hashtext($1))", [actor]);
    if (d.action === "adopt") {
      if (!actor.startsWith("reader:") || !guest?.startsWith("guest:")) missing();
      const { root } = await lock(db, d.id);
      if (root.id !== d.id || root.owner === actor || root.status !== "live") missing();
      if (!(await received(db, d.id, actor))) {
        if ((await allowance(db, actor)).picks <= 0) throw new CmsError(429, "已达到账号打捞上限。");
        const moved = await db.query(
          "UPDATE lake_catches SET catcher=$1 WHERE letter=$2 AND catcher=$3",
          [actor, d.id, guest],
        );
        if (!moved.rowCount) missing();
      }
      return mailbox(db, actor, { view: "caught", page: await catchPage(db, actor, d.id) }, d.id);
    }
    if (d.action === "pick") {
      const landed = await pick(db, actor, d);
      return mailbox(db, actor, { view: "caught", page: 1 }, landed);
    }
    if (d.action === "cast" || d.action === "reply") {
      const {
        rows: [old],
      } = await db.query("SELECT id,body,parent FROM lake_letters WHERE owner=$1 AND nonce=$2", [
        actor,
        d.nonce,
      ]);
      const parent = d.action === "reply" ? d.id : null;
      if (old && (old.body !== d.body || old.parent !== parent)) missing();
      const id = old?.id || randomUUID();
      if (!old) {
        let zone: Shore, seal: Seal;
        if (d.action === "cast") {
          if ((await allowance(db, actor)).casts <= 0)
            throw new CmsError(429, "过去 24 小时已经投满 3 只。");
          zone = d.shore;
          seal = d.seal;
        } else {
          const { root } = await lock(db, d.id);
          const origin = await received(db, d.id, actor);
          if (!origin || root.id !== d.id || root.owner === actor || root.status !== "live") missing();
          if (
            (await db.query("SELECT 1 FROM lake_letters WHERE owner=$1 AND parent=$2", [actor, d.id]))
              .rowCount
          )
            missing();
          zone = origin;
          seal = root.seal;
        }
        const decision = await screen(db, d.action, d.body);
        if (!decision.pass) return decision;
        await db.query(
          `INSERT INTO lake_letters(id,parent,owner,nonce,body,shore,seal,locale,status,rule_version)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,'live',$9)`,
          [id, parent, actor, d.nonce, d.body, zone, seal, d.locale, decision.version],
        );
      }
      return mailbox(
        db,
        actor,
        d.action === "cast" ? { view: "sent", page: 1 } : { view: "caught", page: d.page },
        parent ?? id,
      );
    }
    const { root, m } = await lock(db, d.id);
    if (d.action === "withdraw") {
      if (m.owner !== actor) missing();
      // A recalled bottle also removes all private replies, including any still pending.
      await db.query(
        `UPDATE lake_letters SET body='',status='withdrawn',version=version+1
      WHERE (id=$1 OR parent=$1) AND status<>'withdrawn'`,
        [d.id],
      );
    } else {
      if (m.status !== "live" || root.status !== "live" || m.owner === actor) missing();
      if (root.id === d.id ? !(await received(db, d.id, actor)) : root.owner !== actor) missing();
      if (
        !(
          await db.query(
            "INSERT INTO lake_flags(letter,reporter) VALUES($1,$2) ON CONFLICT DO NOTHING",
            [d.id, actor],
          )
        ).rowCount
      )
        missing();
      await db.query("UPDATE lake_letters SET status='reported',version=version+1 WHERE id=$1", [d.id]);
    }
    return mailbox(db, actor, { view: d.view, page: d.page });
  });
  if ("reason" in result) throw new BottleRejected(result.reason);
  return result;
}
const filter = z.enum(["pending", "reported", "live", "hidden"]);
const reviewSelect = `
 SELECT a.id,a.body,a.status,a.created AS at,a.version,a.rule_version AS "ruleVersion",a.seal,a.shore,a.locale,p.body AS original,
 (SELECT count(*)::int FROM lake_flags WHERE letter=a.id) reports
 FROM lake_letters a LEFT JOIN lake_letters p ON p.id=a.parent`;
export async function reviewItem(id: unknown) {
  const {
    rows: [item],
  } = await (
    await database()
  ).query<Review>(
    `${reviewSelect} WHERE a.id=$1 AND a.status<>'withdrawn' AND (a.parent IS NULL OR p.status='live')`,
    [code.parse(id)],
  );
  if (!item) missing();
  return item;
}
export async function reviewQueue(status: unknown = "live", n = 1): Promise<Queue> {
  const key = filter.parse(status);
  const db = await database();
  const { rows } = await db.query<Review>(
    `${reviewSelect}
 WHERE a.status=$1 AND (a.parent IS NULL OR p.status='live')
 ORDER BY a.created ${key === "live" || key === "hidden" ? "DESC" : "ASC"},a.id LIMIT 13 OFFSET $2`,
    [key, (page.parse(n) - 1) * 12],
  );
  const {
    rows: [totals],
  } = await db.query(
    `SELECT count(*)::int n FROM lake_letters a LEFT JOIN lake_letters p ON p.id=a.parent
 WHERE a.status=$1 AND (a.parent IS NULL OR p.status='live')`,
    [key],
  );
  return { items: rows.slice(0, 12), more: rows.length > 12, count: totals.n };
}
export async function moderate(raw: unknown) {
  const d = z
    .strictObject({ id: code, version: z.int().positive(), status: z.enum(["live", "hidden"]) })
    .parse(raw);
  return transaction(async (db) => {
    const { root, m } = await lock(db, d.id);
    if (
      (root.id !== d.id && root.status !== "live") ||
      m.version !== d.version ||
      m.status === "withdrawn" ||
      m.status === d.status
    )
      missing();
    await db.query("UPDATE lake_letters SET status=$2, version=version+1 WHERE id=$1", [
      d.id,
      d.status,
    ]);
    return { ok: true };
  });
}
