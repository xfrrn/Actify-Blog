import type { PoolClient } from "pg";
import { z } from "zod";
import { database } from "../cms-db.ts";
import { CmsError } from "../cms-store.ts";
import type { BottleRules, BottleDesk, BottleStats, BottleCheck } from "./contract.ts";
import { initialTerms, matchNote, noteSchema, termsSchema } from "./keywords.ts";

const day = "(now() AT TIME ZONE 'Asia/Shanghai')::date";
async function rules(client?: PoolClient): Promise<BottleRules> {
  const db = client ?? (await database());
  const {
    rows: [saved],
  } = await db.query<BottleRules>(
    "SELECT version,terms FROM lake_bottle_rules WHERE id=1" + (client ? " FOR SHARE" : ""),
  );
  if (!saved?.terms?.length) throw new CmsError(503, "漂流瓶词库暂不可用。");
  return saved;
}
// Hold the rule version until insertion commits. A rejection commits counters only.
export async function screen(db: PoolClient, kind: "cast" | "reply", body: string) {
  const current = await rules(db);
  const hit = matchNote(body, current.terms);
  if (!hit) return { pass: true as const, version: current.version };
  await db.query(
    `INSERT INTO lake_bottle_hits(day,kind,reason,term,total) VALUES (${day},$1,$2,$3,1)
 ON CONFLICT(day,kind,reason,term) DO UPDATE SET total=lake_bottle_hits.total+1`,
    [kind, hit.reason, hit.term],
  );
  return { pass: false as const, reason: hit.reason };
}
export async function testNote(raw: unknown): Promise<BottleCheck> {
  const data = z.strictObject({ text: noteSchema, terms: termsSchema.optional() }).parse(raw);
  const match = matchNote(data.text, data.terms ?? (await rules()).terms);
  return match ? { pass: false, ...match } : { pass: true };
}
export async function saveRules(raw: unknown) {
  const d = z.strictObject({ version: z.int().positive(), terms: termsSchema }).parse(raw);
  const {
    rows: [saved],
  } = await (
    await database()
  ).query<BottleRules>(
    "UPDATE lake_bottle_rules SET version=version+1,terms=$1 WHERE id=1 AND version=$2 RETURNING version,terms",
    [d.terms, d.version],
  );
  if (!saved) throw new CmsError(409, "词库已被修改，请刷新后核对。");
  return saved;
}
export async function bottleDesk(): Promise<BottleDesk> {
  const db = await database();
  const [
    current,
    {
      rows: [counts],
    },
    { rows: hits },
  ] = await Promise.all([
    rules(),
    db.query<Omit<BottleStats, "hits">>(`SELECT
 (SELECT count(*)::int FROM lake_letters WHERE rule_version IS NOT NULL AND created >= (${day}::timestamp AT TIME ZONE 'Asia/Shanghai')) passed,
 (SELECT coalesce(sum(total),0)::int FROM lake_bottle_hits WHERE day=${day}) blocked,
 count(*) FILTER (WHERE a.status='reported')::int reported,count(*) FILTER (WHERE a.status='pending')::int pending
 FROM lake_letters a LEFT JOIN lake_letters p ON p.id=a.parent
 WHERE a.status IN ('reported','pending') AND (a.parent IS NULL OR p.status='live')`),
    db.query<BottleStats["hits"][number]>(`SELECT reason,term,
 sum(CASE WHEN kind='cast' THEN total ELSE 0 END)::int casts,
 sum(CASE WHEN kind='reply' THEN total ELSE 0 END)::int replies
 FROM lake_bottle_hits WHERE day>=${day}-6 GROUP BY reason,term ORDER BY sum(total) DESC,term LIMIT 20`),
  ]);
  return { ...current, defaults: initialTerms, stats: { ...counts, hits } };
}
