// Only fictional locations travel with a note. No coordinates or account information.
export const shores = {
  home: ["湖畔小屋", "Lake Cabin"],
  seo: ["远灯港", "Beacon Bay"],
  indie: ["晶石工坊", "Workshop"],
  startup: ["风帆集市", "Sail Market"],
  ai: ["观星台", "Star Point"],
  study: ["藏书林", "Book Grove"],
  life: ["花信屿", "Bloom Isle"],
  water: ["湖心", "Open water"],
} as const;
export type Shore = keyof typeof shores;
export const seals = {
  moon: ["月亮", "Moon"],
  sprout: ["嫩芽", "Sprout"],
  sun: ["日光", "Sun"],
} as const;
export type Seal = keyof typeof seals;
export const colors = { moon: "#99dee5", sun: "#ffb478", sprout: "#99dda1" } satisfies Record<
  Seal,
  string
>;
export const states = {
  pending: ["待审核", "Awaiting review"],
  live: ["已放行", "Approved"],
  reported: ["举报待审", "Under review"],
  hidden: ["已隐藏", "Hidden"],
  withdrawn: ["已撤回", "Withdrawn"],
} as const;
export type State = keyof typeof states;
export const maxLetters = 3,
  maxCatches = 5,
  maxHops = 5,
  maxLength = 180;
export type Page = { view: "caught" | "sent"; page: number };
export type Slip = {
  reported?: boolean;
  id: string;
  body: string;
  status: State;
  shore: Shore;
  at: string;
};
export type Letter = Slip & { seal: Seal; journey: Shore[]; replies: Slip[] };
export type Box = Page & {
  items: Letter[];
  more: boolean;
  casts: number;
  picks: number;
  answers: number;
  landed?: string;
};
export type Review = Slip & {
  ruleVersion: number | null;
  seal: Seal;
  version: number;
  original: string | null;
  locale: "zh" | "en";
  reports: number;
};
export type Queue = { items: Review[]; more: boolean; count: number };
export type BottleRules = { version: number; terms: string[] };
export type BottleStats = {
  passed: number;
  blocked: number;
  reported: number;
  pending: number;
  hits: { reason: "keyword" | "contact"; term: string; casts: number; replies: number }[];
};
export type BottleDesk = BottleRules & { defaults: string[]; stats: BottleStats };
export type BottleCheck = { pass: boolean; reason?: "contact" | "keyword"; term?: string };
export type Move =
  | { action: "box" }
  | { action: "cast"; body: string; shore: Shore; seal: Seal; nonce: string; locale: "en" | "zh" }
  | { action: "pick"; shore: Shore; nonce: string; locale: "en" | "zh" }
  | { action: "reply"; id: string; body: string; nonce: string; locale: "en" | "zh" }
  | { action: "withdraw" | "report"; id: string };
