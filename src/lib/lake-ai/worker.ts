import { maxCorrections } from "./contract.ts";
import { recoveryOf, type Recovery } from "./recovery.ts";
import { transaction } from "../cms-db.ts";
import { readSource, precedents } from "./source.ts";
import { budget, config, monthSQL } from "./service.ts";
import { compose, localModel, onDevice, reserve, unseal, requestEpisode } from "./model.ts";

async function claim() {
  return transaction(async (db) => {
    const locked = await db.query("SELECT pg_try_advisory_xact_lock(816274,4) AS won");
    if (!locked.rows[0].won) return;
    // An interrupted request might already have been billed. No silent replays.
    await db.query(`UPDATE lake_stories SET status='failed',version=version+1,updated_at=now(),
      message='请求中断。使用付费模型时请先确认服务商账单，再手动重试。'
      WHERE status='working' AND updated_at<now()-interval '3 min'`);
    const c = await config(db),
      p = c.prefs;
    if (!p.enabled) return;
    const {
      rows: [job],
    } = await db.query(`SELECT id,content_id,digest,result FROM lake_stories
      WHERE active AND (status='queued' OR (status='budget' AND
      to_char(updated_at AT TIME ZONE 'Asia/Shanghai','YYYY-MM')<>${monthSQL}))
      ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1`);
    if (!job) return;
    const stop = async (message: string, status = "failed") => {
      await db.query(
        `UPDATE lake_stories SET message=$2,status=$3,version=version+1,updated_at=now() WHERE id=$1`,
        [job.id, message, status],
      );
    };
    const local = onDevice(p);
    if (localModel() && (!local || !p.review)) return stop("本机模型配置已变更，请核对后重试。");
    if (!local && (!p.monthly || !p.input || !p.output)) return stop("生成费用未配置，任务已停止。");
    const source = await readSource(db, job.content_id);
    if (!source || source.digest !== job.digest) return stop("原文已撤回、隐藏或更新。");
    let key;
    try {
      key = unseal(c.secret, p);
    } catch {
      return stop("密钥不可用，请检查密钥和服务商。");
    }
    const prior = await precedents(db, job.content_id, source);
    const previous = recoveryOf(job.result);
    if (previous && previous.config !== c.version)
      return stop("生成设置已变化，已停止自动纠错。可手动修订或重新生成。");
    const body = compose(source, prior, p, previous);
    const hasSeries = prior.some((item) => item.sameSeries);
    const attempt: Recovery = {
      kind: "repair",
      round: (previous?.round ?? 0) + 1,
      config: c.version,
      faults: previous?.faults ?? [],
      draft: previous?.draft ?? null,
      previous: prior
        .filter((item) => item.sameSeries || !hasSeries)
        .map(({ ref, subject }) => ({ ref, subject })),
    };
    const cap = local ? 0 : reserve(p, body);
    const bill = await budget(db);
    if (!local && bill.spent + bill.held + cap > Math.floor(p.monthly * 1e6))
      return stop(
        "可用预算不足，需预留 ¥" +
          (cap / 1e6).toFixed(6) +
          (previous ? "。纠错已停止，可手动修订。" : "。下月自动再检查。"),
        previous ? "failed" : "budget",
      );
    const {
      rows: [usage],
    } = await db.query(
      `INSERT INTO lake_ai_usage(story_id,month,reserved)
      VALUES($1,$2,$3) RETURNING id`,
      [job.id, bill.month, cap],
    );
    const {
      rows: [updated],
    } = await db.query(
      `UPDATE lake_stories SET status='working',message='',result=$3,
      version=version+1,updated_at=now(),model=$2 WHERE id=$1 RETURNING version`,
      [job.id, p.model, attempt],
    );
    return {
      attempt,
      id: job.id,
      content: job.content_id,
      version: updated.version,
      config: c.version,
      p,
      usage: usage.id,
      key,
      body,
      prior,
      origin: source.zone,
      cap,
      digest: source.digest,
    };
  });
}

export async function processStory() {
  const job = await claim();
  if (!job) return false;
  const { cost, result, message, invalid } = await requestEpisode(
    job.p,
    job.key,
    job.body,
    job.prior,
    job.origin,
  );
  await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(816274,4)");
    await db.query("UPDATE lake_ai_usage SET cost=$2 WHERE id=$1", [job.usage, cost]);
    const cfg = await config(db);
    const over = cost !== null && cost > job.cap;
    if (over && cfg.prefs.enabled)
      await db.query(`UPDATE lake_ai_config SET version=version+1,
      prefs=jsonb_set(prefs,'{enabled}','false') WHERE id=1`);
    const current = await readSource(db, job.content);
    const valid = current?.digest === job.digest;
    const review = cfg.version !== job.config || !cfg.prefs.enabled || cfg.prefs.review || over;
    // Only replay a completed, metered validation failure. The next claim rechecks
    // the source, credentials and monthly budget and creates a new usage row.
    const retry =
      valid &&
      invalid &&
      cost !== null &&
      !over &&
      cfg.prefs.enabled &&
      cfg.version === job.config &&
      job.attempt.round <= maxCorrections;
    const recovery: Recovery = invalid
      ? {
          ...job.attempt,
          faults: invalid.faults,
          draft: invalid.draft ?? job.attempt.draft,
        }
      : job.attempt;
    let note = message;
    if (invalid) {
      if (retry) note = "校验未通过，等待自动纠错。";
      else if (cost === null) note = "缺少用量，停止自动纠错。";
      else if (cfg.version !== job.config || !cfg.prefs.enabled) note = "设置已变化，停止自动纠错。";
      else note = "自动纠错已用尽。";
    }
    if (!valid) note = "原文已更新，结果未采用。";
    if (over) note = "服务用量超出预留，已暂停生成，请核对单价。";
    await db.query(
      `UPDATE lake_stories SET result=$3,status=$4,message=$5,version=version+1,updated_at=now()
      WHERE id=$1 AND version=$2 AND status='working' AND active`,
      [
        job.id,
        job.version,
        valid ? (result ?? recovery) : null,
        retry ? "queued" : !valid || !result ? "failed" : review ? "review" : "live",
        note,
      ],
    );
  });
  return true;
}

let running = false;
export async function tickStories() {
  if (running) return;
  running = true;
  try {
    await processStory();
  } catch {
    console.error("Lake generation paused until the next queue check.");
  } finally {
    running = false;
  }
}
