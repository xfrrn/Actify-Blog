import { z } from "zod";
import { maxLength } from "./contract.ts";

// Literal phrases only. No user-provided regular expressions.
export const initialTerms = [
  "加微信",
  "加我微信",
  "加微聊",
  "加我QQ",
  "微信号",
  "加我好友",
  "联系我QQ",
  "加群领取",
  "扫码领取",
  "私信返现",
  "私聊领",
  "扫码进群",
  "付费进群",
  "刷单返利",
  "兼职日结",
  "代办贷款",
  "低息放款",
  "高额返利",
  "刷单赚钱",
  "带你赚钱",
  "赌博网站",
  "博彩平台",
  "代开发票",
  "博彩投注",
  "在线赌场",
  "稳赚不赔",
  "高薪招聘",
  "免费领红包",
  "裸聊",
  "色情直播",
  "成人视频",
  "成人网站",
  "约炮",
  "私发裸照",
  "傻逼",
  "操你妈",
  "去死吧",
  "滚去死",
  "add me on whatsapp",
  "join my telegram",
  "free crypto",
  "get rich quick",
  "double your money",
  "whatsapp me",
  "dm for nudes",
  "fuck you",
  "guaranteed returns",
  "online casino",
  "kill yourself",
];
const fold = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}\p{M}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, "");
export const termsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1)
      .max(40)
      .refine((v) => !/[\p{Cc}\p{Cf}]/u.test(v) && !!fold(v), "每个关键词应包含文字或数字。"),
  )
  .min(1, "请至少保留一个关键词。")
  .max(300, "最多 300 个关键词。")
  .transform((words) => {
    const distinct = new Map<string, string>();
    for (const w of words) if (!distinct.has(fold(w))) distinct.set(fold(w), w);
    return [...distinct.values()];
  });
export const noteSchema = z
  .string()
  .max(maxLength * 2)
  .trim()
  .normalize()
  .refine(
    (s) =>
      s.length > 0 &&
      [...s].length <= maxLength &&
      !/[\p{Cc}\p{Cf}]/u.test(s.replace(/[\n\r\u200d]/g, "")) &&
      /[\p{L}\p{N}\p{S}]/u.test(s),
    "请写 1–180 字的纯文字。",
  );
export type Hit = { reason: "contact" | "keyword"; term: string };
export function matchNote(text: string, terms: string[]): Hit | null {
  const value = text.normalize("NFKC").replace(/[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, "");
  // Contact restrictions remain active when the site's word list changes.
  if (
    /(?:https?\s*:|www\s*[.。]|@|(?:\p{Nd}[\s\p{P}\p{S}]*){9,}|[\w-]+\s*[.。]\s*(?:com|net|org|io|cc|top|cn|me|xyz|info|co|app|vip|club|dev|link)\b)/iu.test(
      value,
    )
  )
    return { reason: "contact", term: "" };
  const flat = fold(value);
  for (const term of terms) if (flat.includes(fold(term))) return { reason: "keyword", term };
  return null;
}
