import type { PoolClient } from "pg";
import { database, transaction } from "../cms-db.ts";
import { CmsError } from "../cms-store.ts";
import { command, episode, initial, type Desk, type Preferences, type State } from "./contract.ts";
import { recoveryOf, validateStory } from "./recovery.ts";
import { compose, endpoint, hasVault, localModel, onDevice, seal, unseal } from "./model.ts";
import { categories, precedents, readSource, syncStory } from "./source.ts";
import { categoryOf, isPublicCategory } from "../categories.ts";

export const monthSQL = "to_char(now() AT TIME ZONE 'Asia/Shanghai','YYYY-MM')";
export async function budget(db: PoolClient) {
  const {
    rows: [summary],
  } = await db.query(`SELECT ${monthSQL} as month,
    count(*) FILTER(WHERE reserved=0)::int AS local_requests,
    coalesce(sum(cost),0)::float8 AS spent,
    coalesce(sum(reserved) FILTER(WHERE cost IS NULL),0)::float8 AS held
    FROM lake_ai_usage WHERE month=${monthSQL}`);
  return summary as { month: string; local_requests: number; spent: number; held: number };
}
type Config = { prefs: Preferences; version: number; secret: string };
export async function config(db: PoolClient): Promise<Config> {
  return (
    (await db.query("SELECT version,prefs,secret FROM lake_ai_config WHERE id=1")).rows[0] ?? {
      version: 0,
      prefs: initial,
      secret: "",
    }
  );
}
export async function desk(page = 1): Promise<Desk> {
  const db = await (await database()).connect();
  try {
    const c = await config(db),
      bill = await budget(db);
    const list = await categories(db);
    const allowed = (value: string | null) => {
      const c = categoryOf(value ?? "", list);
      return !c || isPublicCategory(c, list);
    };
    const sources = (
      await db.query(`SELECT id,kind,version,published->>'name' as name,
      published->'zh'->>'title' AS zh,published->'en'->>'title' AS en,
      published->'zh'->>'category' as zc,published->'en'->>'category' as ec,
      published->'zh'->>'hideFromBlog' as zh_hidden,published->'en'->>'hideFromBlog' as en_hidden
      FROM content WHERE published IS NOT NULL AND deleted_at IS NULL ORDER BY updated_at DESC`)
    ).rows.flatMap(({ id, kind, version, name, zh, en, zc, ec, zh_hidden, en_hidden }) => {
      const title =
        kind === "projects"
          ? name
          : zh && zh_hidden !== "true" && allowed(zc)
            ? zh
            : en && en_hidden !== "true" && allowed(ec)
              ? en
              : null;
      return title ? [{ id, kind, version, title }] : [];
    });
    const total = Number((await db.query("SELECT count(*) FROM lake_stories")).rows[0].count);
    page = Math.min(page, Math.max(1, Math.ceil(total / 16)));
    const jobs = (
      await db.query(
        `SELECT id,ref,title,status,version,active AS current,result,
      message,model,locale,zone, (SELECT count(*)::int FROM lake_ai_usage WHERE story_id=j.id) AS requests, (SELECT coalesce(sum(coalesce(cost,reserved)),0)::float8/1000000
      FROM lake_ai_usage WHERE story_id=j.id) AS cost FROM lake_stories j
      ORDER BY active DESC, updated_at DESC,id DESC LIMIT 16 OFFSET $1`,
        [(page - 1) * 16],
      )
    ).rows.map((row) => {
      const recovery = recoveryOf(row.result);
      if (!recovery) return { ...row, repair: null };
      const { faults, round, draft, previous } = recovery;
      return { ...row, result: null, repair: { faults, round, draft, previous } };
    });
    return {
      settings: c.prefs,
      version: c.version,
      vault: hasVault(),
      hasKey: !!c.secret,
      compatible: !!endpoint("compatible"),
      local: endpoint("compatible").startsWith("http://127.0.0.1:"),
      localModel: localModel(),
      localRequests: bill.local_requests,
      sources,
      jobs,
      total,
      page,
      month: bill.month,
      spent: bill.spent / 1e6,
      held: bill.held / 1e6,
    };
  } finally {
    db.release();
  }
}
const conflict = () => new CmsError(409, "内容或生成任务已更新，请先刷新。");
export async function editStories(input: unknown) {
  const cmd = command.parse(input);
  return transaction(async (db) => {
    // All configuration and queue decisions serialize with cost reservations.
    await db.query("SELECT pg_advisory_xact_lock(816274,4)");
    const c = await config(db);
    if (cmd.action === "configure") {
      if (cmd.version !== c.version) throw conflict();
      const p = cmd.settings;
      if (endpoint("compatible").startsWith("http://127.0.0.1:") && p.provider !== "compatible")
        throw new CmsError(400, "本机环境仅允许回环地址。");
      if (localModel() && (!onDevice(p) || !p.review || p.monthly || p.input || p.output))
        throw new CmsError(400, "此本机环境锁定模型和人工审核，不使用云端计费。");
      let secret = cmd.clear || p.provider !== c.prefs.provider ? "" : c.secret;
      if (cmd.secret) {
        if (!hasVault() || !endpoint(p.provider))
          throw new CmsError(400, "请先配置服务端加密密钥和模型服务地址。");
        secret = seal(cmd.secret, p);
      }
      if (p.enabled) {
        if (!secret || !p.model || (!onDevice(p) && (!p.monthly || !p.input || !p.output)))
          throw new CmsError(400, "启用前请填写模型、密钥、月预算和输入输出单价。");
        try {
          unseal(secret, p);
        } catch {
          throw new CmsError(400, "密钥不可用，请检查服务端配置或重新输入。");
        }
      }
      await db.query(
        `INSERT INTO lake_ai_config VALUES(1,1,$1,$2)
        ON CONFLICT(id) DO UPDATE SET version=lake_ai_config.version+1,prefs=$1,secret=$2`,
        [p, secret],
      );
      if (p.enabled)
        await db.query(`UPDATE lake_stories SET status='queued',version=version+1,message=''
        WHERE active AND status='budget'`);
      return;
    }
    if (cmd.action === "generate") {
      if (!c.prefs.enabled) throw new CmsError(400, "请先启用生成。");
      const row = await db.query("SELECT version FROM content WHERE id=$1 FOR UPDATE", [cmd.source]);
      if (row.rows[0]?.version !== cmd.version) throw conflict();
      if (!(await syncStory(db, cmd.source, "manual")))
        throw new CmsError(409, "该公开版本已有任务，或原文已隐藏。请在列表中检查。");
      return;
    }
    const {
      rows: [job],
    } = await db.query("SELECT * FROM lake_stories WHERE id=$1 AND active FOR UPDATE", [cmd.id]);
    if (!job || job.version !== cmd.version) throw conflict();
    const source = await readSource(db, job.content_id);
    if (!source || source.digest !== job.digest) throw conflict();
    if (cmd.action === "repair") {
      if (!["failed", "rejected"].includes(job.status) || !recoveryOf(job.result)?.draft)
        throw conflict();
      const prior = await precedents(db, job.content_id, source);
      const { title, excerpt } = JSON.parse(compose(source, prior, c.prefs).messages[1].content);
      const { story, faults } = validateStory(cmd.draft, title + "\n" + excerpt, prior, source.zone);
      if (!story) throw new CmsError(400, faults.join(" "));
      await db.query(
        `UPDATE lake_stories SET result=$2,status='review',message='',version=version+1,updated_at=now()
         WHERE id=$1`,
        [cmd.id, story],
      );
      return;
    }
    if (cmd.action === "revise") {
      if (job.status !== "review" || !job.result) throw conflict();
      const result = episode.parse({
        ...job.result,
        [cmd.locale]: { ...job.result[cmd.locale], ...cmd.text },
      });
      await db.query(
        `UPDATE lake_stories SET result=$2,updated_at=now(),version=version+1
        WHERE id=$1`,
        [cmd.id, result],
      );
      return;
    }
    const from: Record<typeof cmd.action, State[]> = {
      approve: ["review"],
      reject: ["review", "queued", "budget"],
      withdraw: ["live"],
      retry: ["failed", "budget", "rejected"],
    };
    if (!from[cmd.action].includes(job.status)) throw conflict();
    if (cmd.action === "retry" && !c.prefs.enabled) throw new CmsError(400, "生成已暂停。");
    if (cmd.action === "approve" && !job.result) throw conflict();
    const status = { approve: "live", reject: "rejected", withdraw: "review", retry: "queued" }[
      cmd.action
    ];
    await db.query(
      `UPDATE lake_stories SET status=$2,updated_at=now(),version=version+1,message='',
        ref=CASE WHEN $2='queued' THEN gen_random_uuid() ELSE ref END,
        result=CASE WHEN $2='queued' THEN NULL ELSE result END WHERE id=$1`,
      [cmd.id, status],
    );
  });
}
