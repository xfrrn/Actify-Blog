import { z } from "zod";

// Model responses are data. Routes, cost, effects, and save mutations stay in the game.
export const islands = ["seo", "indie", "study", "ai", "life", "startup"] as const;
export const tools = ["lens", "compass", "lantern"] as const;
export const materials = ["wood", "herb", "shell", "ore", "berry"] as const;
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (s) => !/[\p{Cc}\p{Cf}<>]|https?:|www\.|javascript:|data:|[\w.+-]+@[\w.-]+|\[[^\]]*\]\(/iu.test(s),
    );
const lines = z
  .strictObject({
    title: line(55),
    npc: line(32),
    request: line(280),
    item: line(40),
    discovery: line(180),
    question: line(105),
    answer: line(45),
    other: line(45),
    ending: line(280),
    thread: line(140),
  })
  .refine((w) => w.answer.toLowerCase() !== w.other.toLowerCase());
export const episode = z
  .strictObject({
    destination: z.enum(islands),
    material: z.enum(materials),
    tool: z.enum(tools),
    previous: z.string().uuid().nullable(),
    zh: lines,
    en: lines,
  })
  .refine((e) => /\p{Script=Han}/u.test(e.zh.request) && /[a-z]/i.test(e.en.request));
export type Episode = z.infer<typeof episode>;
// Editorial corrections must leave navigation, mechanics and both puzzle choices intact.
const { title, npc, request, ending, thread } = lines.shape;
const wording = z.strictObject({ title, npc, request, ending, thread });
export type Wording = z.infer<typeof wording>;
export type Legend = Episode & { ref: string };
export const providers = {
  deepseek: "DeepSeek",
  dashscope: "阿里云百炼",
  openai: "OpenAI",
  compatible: "自定义兼容服务",
};
export const preferences = z.strictObject({
  enabled: z.boolean(),
  auto: z.boolean(),
  review: z.boolean(),
  creativity: z.enum(["close", "balanced", "wild"]),
  provider: z.enum(["deepseek", "dashscope", "openai", "compatible"]),
  model: z
    .string()
    .trim()
    .max(120)
    .regex(/^[a-zA-Z0-9_.:/-]*$/),
  monthly: z.number().min(0).max(100000),
  input: z.number().min(0).max(100000),
  output: z.number().min(0).max(100000),
});
export type Preferences = z.infer<typeof preferences>;
export const initial: Preferences = {
  enabled: false,
  auto: true,
  review: true,
  creativity: "balanced",
  provider: "deepseek",
  model: "",
  monthly: 0,
  input: 0,
  output: 0,
};
export const states = ["queued", "working", "review", "live", "rejected", "failed", "budget"] as const;
export type State = (typeof states)[number];
export const maxCorrections = 2;
export type Candidate = {
  detail: string;
  previous: string | null;
  tool: string;
  destination: string;
  material: string;
  mark: string;
  zh: Wording & { item: string };
  en: Wording & { item: string };
};
export type Desk = {
  settings: Preferences;
  version: number;
  hasKey: boolean;
  vault: boolean;
  compatible: boolean;
  local: boolean;
  localModel: string;
  localRequests: number;
  month: string;
  spent: number;
  held: number;
  jobs: {
    id: number;
    ref: string;
    title: string;
    status: State;
    version: number;
    current: boolean;
    result: Episode | null;
    repair: {
      faults: string[];
      round: number;
      draft: Candidate | null;
      previous: { ref: string; subject: string }[];
    } | null;
    requests: number;
    message: string;
    model: string;
    locale: string;
    zone: string;
    cost: number;
  }[];
  sources: { id: string; title: string; kind: string; version: number }[];
  total: number;
  page: number;
};
export const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("repair"),
    id: z.int().positive(),
    version: z.int().positive(),
    draft: z.record(z.string(), z.unknown()),
  }),
  z.strictObject({
    action: z.literal("revise"),
    id: z.int().positive(),
    version: z.int().positive(),
    locale: z.enum(["zh", "en"]),
    text: wording,
  }),
  z.strictObject({
    action: z.literal("configure"),
    version: z.int().nonnegative(),
    settings: preferences,
    secret: z
      .string()
      .trim()
      .regex(/^[\x21-\x7e]{8,512}$/)
      .optional(),
    clear: z.boolean().optional(),
  }),
  z.strictObject({
    action: z.literal("generate"),
    source: z.string().min(1).max(128),
    version: z.int().positive(),
  }),
  z.strictObject({
    action: z.enum(["approve", "reject", "retry", "withdraw"]),
    id: z.int().positive(),
    version: z.int().positive(),
  }),
]);
