import { z } from "zod";
import { transaction } from "../cms-db.ts";
import { CmsError } from "../cms-store.ts";
import {
  localeSchema,
  projectSchema,
  translationSchema,
  slugSchema,
  type ProjectData,
  type PostData,
} from "../cms-types.ts";
import type { Episode, Preferences, State } from "../lake-ai/contract.ts";
import { storySource, precedents } from "../lake-ai/source.ts";
import { fromPublished, regions, phases, levels, type Entry } from "./engine.ts";
import { lakeSnapshot, projectLake, place, type LakeRow } from "./published.ts";
import {
  neighborhood,
  appearance,
  product,
  favor,
  customs,
  other,
  reason,
  hallName,
  thresholds,
} from "./open/growth.ts";
import { people, text } from "./open/climate.ts";
import { goods, power, ability } from "./open/supplies.ts";

const id = z.string().min(1).max(100);
const edit = { id, version: z.int().positive(), slug: slugSchema };
const request = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("current"), id }),
  z.strictObject({ ...edit, kind: z.literal("posts"), locale: localeSchema, draft: translationSchema }),
  z.strictObject({ ...edit, kind: z.literal("projects"), draft: projectSchema }),
]);
const zh = text(false);
const statuses: Record<State, string> = {
  queued: "已排队",
  working: "正在生成",
  budget: "等待预算",
  failed: "生成失败",
  review: "待审核",
  live: "已入湖",
  rejected: "已搁置",
};
function view(rows: LakeRow[], catalog: Parameters<typeof projectLake>[1]) {
  const world = fromPublished(projectLake(rows, catalog));
  return { world, ...neighborhood(world), islands: new Map(world.islands.map((i) => [i.key, i])) };
}
type View = ReturnType<typeof view>;
function summary(v: View, e?: Entry) {
  if (!e) return null;
  const island = v.islands.get(e.island)!;
  const c = v.chapters.get(e.id),
    f = favor(e),
    output = product(e);
  return {
    title: e.title,
    zone: e.zone,
    island: island.name,
    style: island.style,
    position: e.index + 1,
    person: people[e.zone][0],
    label: appearance(e, zh),
    size: island.items.length,
    phase: phases[island.tier - 1],
    district: e.district?.name,
    store: { kind: e.kind, status: e.status, workshop: e.workshop },
    hall: v.halls.get(e.island)?.level ?? 0,
    series: c
      ? {
          name: c.name,
          stage: hallName(c, zh),
          size: c.size,
          next: thresholds[c.level] ?? null,
          nextStage: c.level < 3 ? hallName({ ...c, level: c.level + 1 }, zh) : null,
          onsite: v.halls.get(e.island) === c,
          supply:
            c.level >= 2 ? goods[customs[c.zone].supply][0] + " × " + (c.level === 3 ? 2 : 1) : null,
        }
      : null,
    favor: f ? { request: f.request[0], need: goods[f.need][0] } : null,
    yield: output ? goods[output][0] : null,
    reward: output
      ? ability[power(e)][0]
      : e.kind === "note"
        ? "花瓣 × 2"
        : e.kind === "project"
          ? "铜矿 × 1"
          : "铜币 × " + (e.series ? 3 : 1),
  };
}

export async function impact(raw: unknown) {
  const input = request.parse(raw);
  return transaction(async (db) => {
    await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
    const {
      rows: [original],
    } = await db.query<{
      id: string;
      kind: "projects" | "posts";
      version: number;
      slug: string;
      locked: boolean;
      published: PostData | ProjectData | null;
    }>("SELECT id,kind,version,slug,locked,published FROM content WHERE id=$1 AND deleted_at IS NULL", [
      input.id,
    ]);
    if (!original || (input.kind === "current" && !original.published))
      throw new CmsError(404, "这条内容已撤回或不存在。");
    if (
      input.kind !== "current" &&
      (input.kind !== original.kind || input.version !== original.version)
    )
      throw new CmsError(409, "内容版本已变更，请刷新草稿后再预览。");
    const slug = input.kind === "current" ? original.slug : input.slug;
    if (original.locked && slug !== original.slug) throw new CmsError(400, "已发布地址不能修改。");
    if (
      slug !== original.slug &&
      (
        await db.query("SELECT 1 FROM content WHERE kind=$1 AND slug=$2 AND id<>$3", [
          original.kind,
          slug,
          input.id,
        ])
      ).rowCount
    )
      throw new CmsError(409, "这个地址已被使用，请先更换地址。");
    const notes: string[] = [];
    if (input.kind === "posts") {
      const d = input.draft;
      if (!d.title.trim()) throw new CmsError(400, "先给文章起一个标题，再看它会落在哪里。");
      if (!d.description.trim() || !d.date || !d.content.trim())
        notes.push("当前按草稿试算，正式发布仍需补全摘要、日期和正文。");
    }
    if (input.kind === "projects") {
      if (!input.draft.name.trim()) throw new CmsError(400, "先填写作品名称，再预览世界变化。");
      if (!input.draft.description.zh.trim() || !input.draft.description.en.trim())
        notes.push("正式发布前还要补全中英文简介。");
    }
    const { rows, catalog } = await lakeSnapshot(db);
    const before = view(rows, catalog);
    const old = rows.find((r) => r.id === input.id);
    const published =
      input.kind === "posts"
        ? ({ ...original.published, [input.locale]: input.draft } as PostData)
        : input.kind === "projects"
          ? input.draft
          : original.published!;
    const target = { id: input.id, slug, kind: original.kind, version: original.version, published };
    const candidate = { ...target, berths: { ...old?.berths }, history: old?.history } as LakeRow;
    const normalized = place(candidate, catalog);
    // Include reserved slots left by a withdrawal. Never allocate a berth while previewing.
    if (normalized) {
      const {
        rows: [address],
      } = await db.query(
        `SELECT coalesce(max(slot) FILTER (WHERE content_id=$1),max(slot)+1,0) AS index,
         max(extract(epoch FROM now()-closed_at)/3600) FILTER(WHERE content_id=$1)::float8 AS hours,
         bool_or(reopened) FILTER(WHERE content_id=$1) AS reopened FROM lake_berths WHERE zone=$2`,
        [input.id, normalized.zone],
      );
      candidate.berths = { [normalized.zone]: address.index };
      candidate.history = { hours: address.hours, reopened: !!address.reopened };
    }
    const after =
      input.kind === "current" ? before : view([...rows.filter((r) => r !== old), candidate], catalog);
    const prefix = original.kind === "posts" ? "post-" : "work-";
    const a = before.items.get(prefix + original.slug),
      b = after.items.get(prefix + slug);
    const start = summary(before, a),
      end = summary(after, b);
    const removed = [...before.bonds.keys()].filter((k) => !after.bonds.has(k)).length;
    const connections = (b ? (after.links.get(b.id) ?? []) : []).map((r) => {
      const peer = other(r, b!);
      return {
        new: !before.bonds.has(r.id),
        why: reason(r, zh),
        name: people[peer.zone][0],
        island: after.islands.get(peer.island)!.name,
        title: peer.title,
      };
    });
    const changes: string[] = [];
    for (const [key, c] of before.groups) {
      const current = after.groups.get(key);
      if (c.level > (current?.level ?? 0))
        changes.push(
          `《${c.name}》原区域的${hallName(c, zh)}将回退到${current ? hallName(current, zh) : "未收录"}。`,
        );
    }
    if (a && a.island !== b?.island) {
      const origin = after.islands.get(a.island);
      changes.push(`${start!.island}将移除原件，剩余 ${origin?.items.length ?? 0} 份内容。`);
    }
    if (b && end) {
      const here = before.islands.get(b.island),
        next = levels.find((n) => n > end.size);
      if (!here && after.islands.get(b.island)!.page > 0)
        changes.push("新开外环岛屿，原有地标位置不变。");
      if (b.district && !before.world.items.some((e) => e.district?.key === b.district?.key))
        changes.push(`新开「${b.district.name}」分馆，原件留在本岛。`);
      if (!here || here.items.length !== end.size)
        changes.push(
          `${end.island} · ${here?.items.length ?? 0} → ${end.size} 件，${here ? phases[here.tier - 1] : "空岛"} → ${end.phase}。`,
        );
      if (next)
        changes.push(`再有 ${next - end.size} 件公开内容，聚落将成为${phases[levels.indexOf(next)]}。`);
      if (b.status === "Archived")
        changes.push("归档后停产，满 24 小时藤蔓爬窗，满 7 天成为遗迹。重新上线后原址复燃。");
      if (b.workshop === "relit")
        changes.push("旧工坊重新点火，恢复每日供给。同一天已经领取的物资不重复发放。");
      if (input.kind === "posts" && !b.languages.includes(input.locale))
        notes.push("当前语言已隐藏。保留另一语言的公开地标。");
      else if (input.kind === "posts" && input.locale === "en" && b.languages.includes("zh"))
        notes.push("中英文共用一个地标。位置与故事沿用公开中文版。");
    }
    if (removed) changes.push(`原有 ${removed} 条居民联系将结束，失效的在途口信会退回。`);
    const source = storySource(target, catalog);
    let story = "隐藏内容不会生成故事。",
      prior: string[] = [];
    if (source && b) {
      const {
        rows: [saved],
      } = await db.query<{ status: State; result: Episode | null }>(
        "SELECT status,CASE WHEN status IN ('review','live','rejected') AND result ? 'zh' THEN result END AS result FROM lake_stories WHERE content_id=$1 AND digest=$2",
        [input.id, source.digest],
      );
      const prefs: Preferences | undefined = (
        await db.query("SELECT prefs FROM lake_ai_config WHERE id=1")
      ).rows[0]?.prefs;
      if (saved) {
        story = `${statuses[saved.status]} · 沿用已有记录${saved.result ? "「" + saved.result.zh.title + "」 · " + saved.result.zh.npc : ""}。`;
        if (saved.result && ["live", "review"].includes(saved.status)) {
          const previous =
            saved.result.previous &&
            before.world.items.find((e) => e.legend?.ref === saved.result?.previous);
          if (previous) story += " 接续《" + previous.title + "》。";
          story +=
            " 带上" +
            goods[saved.result.material][0] +
            "去" +
            regions[saved.result.destination].name +
            "，制作" +
            saved.result.zh.item +
            "。";
        }
      } else {
        if (a?.legend) changes.push("原文已变动，当前公开奇遇将退出地图。");
        story = !prefs?.enabled
          ? "模型已暂停。基础玩法照常生效。"
          : (input.kind === "current" || !prefs.auto
              ? "需在故事工坊手动选择生成。"
              : "发布后自动排队。") +
            (prefs.review ? "生成成功后需人工审核。" : "校验通过后将直接入湖。");
        if (prefs?.enabled)
          prior = (await precedents(db, input.id, source))
            .filter((p) => p.sameSeries)
            .slice(0, 3)
            .map((p) => p.subject + " · " + p.npc);
      }
    }
    return {
      mode: input.kind,
      start,
      end,
      changes,
      notes,
      story,
      prior,
      connections: connections.slice(0, 8),
      count: connections.length,
    };
  });
}
export type Impact = Awaited<ReturnType<typeof impact>>;
