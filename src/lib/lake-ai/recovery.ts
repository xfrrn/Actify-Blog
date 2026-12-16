import { z } from "zod";
import { finishStory } from "./blueprint.ts";
import { tools, type Candidate, type Episode } from "./contract.ts";
import type { Precedent } from "./model.ts";

// This private, tagged value occupies result ONLY while the story has no playable episode.
export type Recovery = {
  kind: "repair";
  round: number;
  config: number;
  faults: string[];
  draft: Candidate | null;
  previous: { ref: string; subject: string }[];
};
export function recoveryOf(value: unknown): Recovery | null {
  return value && typeof value === "object" && "kind" in value && value.kind === "repair"
    ? (value as Recovery)
    : null;
}
export function availableTools(prior: Precedent[]) {
  const last = prior.find((p) => p.sameSeries);
  return tools.filter((t) => t !== last?.tool);
}

// Keep only bounded, editable plain text. Never echo raw JSON, unknown fields,
// validation input values, provider errors or credentials into logs or repair prompts.
function plain(v: unknown, max = 500) {
  if (
    typeof v !== "string" ||
    v.length > max ||
    /[\p{Cc}\p{Cf}\p{Cs}<>]|https?:|www\.|javascript:|data:|@|sk-|ghp_|github_pat_|\]\(/iu.test(v)
  )
    return "";
  return v.trim();
}
export function salvage(value: unknown): Candidate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const lines = (key: string) => {
    const o = raw[key] as Record<string, unknown> | undefined;
    return {
      title: plain(o?.title),
      npc: plain(o?.npc),
      request: plain(o?.request),
      ending: plain(o?.ending),
      thread: plain(o?.thread),
      item: plain(o?.item),
    };
  };
  const zh = lines("zh"),
    en = lines("en");
  if (![...Object.values(zh), ...Object.values(en)].some(Boolean)) return null;
  return {
    detail: plain(raw.detail, 100),
    previous: plain(raw.previous, 36) || null,
    destination: plain(raw.destination, 20),
    material: plain(raw.material, 20),
    tool: plain(raw.tool, 20),
    mark: plain(raw.mark, 20),
    zh,
    en,
  };
}
const labels = new Map(
  Object.entries({
    title: "标题",
    npc: "居民姓名",
    request: "居民请求",
    item: "道具名",
    ending: "结局",
    thread: "后续线索",
    zh: "中文",
    en: "英文",
    previous: "前篇",
    detail: "原文细节",
    tool: "工具",
    material: "材料",
    mark: "图案",
    destination: "制作地点",
  }),
);
function describe(issue: z.core.$ZodIssue) {
  const path = issue.path.map((key) => labels.get(String(key)) || "字段").join(" · ") || "故事";
  switch (issue.code) {
    case "too_big":
      return path + "超过 " + issue.maximum + " 个字符。";
    case "too_small":
      return path + "至少需要 " + issue.minimum + " 个字符。";
    case "invalid_value":
      return path + "只能选 " + issue.values.join(" / ") + "。";
    case "unrecognized_keys":
      return path + "包含额外字段，请仅保留要求的字段。";
    case "invalid_format":
      return path + "格式错误，请使用有效编号或 null。";
    case "custom":
      return issue.path.length
        ? path + "含链接、邮箱、换行或不可用字符。"
        : "中文请求须含汉字，英文请求须含英文字母。";
    default:
      return path + "缺失或类型有误。";
  }
}
export function validateStory(
  value: unknown,
  article: string,
  prior: Precedent[],
  origin: string,
): { story: Episode; faults: [] } | { story: null; faults: string[] } {
  try {
    const story = finishStory(value, article);
    const previous = prior.find((p) => p.ref === story.previous);
    const faults: string[] = [];
    if (story.destination === origin)
      faults.push("制作地点不能是出发岛 " + origin + "，请选择另一座岛。");
    if (!availableTools(prior).includes(story.tool))
      faults.push("工具与同系列前篇重复，请选 " + availableTools(prior).join(" / ") + "。");
    if (prior.some((p) => p.sameSeries) && !previous?.sameSeries)
      faults.push("前篇必须选择同系列故事的 ref。");
    else if (story.previous && !previous) faults.push("前篇编号无效，请从候选中选择或填 null。");
    return faults.length ? { story: null, faults } : { story, faults: [] };
  } catch (error) {
    if (error instanceof z.ZodError)
      return { story: null, faults: [...new Set(error.issues.map(describe))].slice(0, 8) };
    if (error instanceof Error && error.message === "Missing source detail")
      return {
        story: null,
        faults: ["原文细节不匹配。请从原文照抄连续 2 至 8 个字，同时放进 detail 和对应语言的居民请求。"],
      };
    throw error;
  }
}
