import { z } from "zod";

export const localeSchema = z.enum(["zh", "en"]);
const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine((s) => !s.includes("\0"), "不能包含空字符");
export const slugSchema = z
  .string()
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "地址只能包含小写英文、数字和连字符");
const httpsUrl = z.url({ protocol: /^https$/ });
const asset = text(2048).refine(
  (s) => !s || /^\/(?!\/|\\)[^\\\s]*$/.test(s) || httpsUrl.safeParse(s).success,
  "请使用站内路径或有效的 HTTPS 地址",
);
const date = z.union([z.literal(""), z.iso.date()]);
export const translationSchema = z.object({
  title: text(200),
  description: text(1000),
  content: text(300000),
  date,
  category: text(100),
  tags: z.array(text(50).min(1)).max(30),
  seoTitle: text(200).optional(),
  shareImage: asset.optional(),
  series: text(100).optional(),
  seriesIntro: text(1000).optional(),
  chapter: z.int().min(0).max(9999).optional(),
  project: z.union([z.literal(""), slugSchema]).optional(),
  note: z.boolean().optional(),
  hideFromBlog: z.boolean().optional(),
  hideFromFeed: z.boolean().optional(),
  cover: asset,
  coverAlt: text(500),
  author: text(100),
  updatedAt: date,
});
export const postSchema = z.object({
  zh: translationSchema.optional(),
  en: translationSchema.optional(),
});
export const projectSchema = z.object({
  name: text(200),
  description: z.object({ zh: text(5000), en: text(5000) }),
  technologies: z.array(text(60).min(1)).max(30),
  dates: text(100),
  image: asset,
  video: asset,
  github: asset,
  demo: asset,
  status: z.enum(["", "Building", "Live", "Archived"]),
  gallery: z.array(asset).max(24).optional(),
  log: text(10000).optional(),
  archivedReason: text(1000).optional(),
  featured: z.boolean(),
  order: z.number().int().min(-100000).max(100000),
});
export type Translation = z.infer<typeof translationSchema>;
export type PostData = z.infer<typeof postSchema>;
export type ProjectData = z.infer<typeof projectSchema>;
export type Kind = "posts" | "projects";
export type ContentData<K extends Kind> = K extends "posts"
  ? PostData
  : ProjectData;
export type ContentRecord<K extends Kind = Kind> = {
  id: string;
  kind: K;
  slug: string;
  locked: boolean;
  version: number;
  data: ContentData<K>;
  published: ContentData<K> | null;
  firstPublished?: Partial<Record<"zh" | "en" | "project", string>>;
  deletedAt: string | null;
  updatedAt: string;
};
// List cards do not need either full draft or published Markdown.
export type ContentSummary = Pick<
  ContentRecord, "id" | "slug" | "version" | "updatedAt" | "deletedAt"
> & { published: boolean; name: string; image: string | null } & (
  | { kind: "posts"; zh: string; en: string; locale?: "zh" | "en" }
  | { kind: "projects"; featured: boolean }
);
export type Media = {
  uses?: number;
  sources?: string[];
  alt?: string;
  id: string;
  filename: string;
  name: string;
  mime: string;
  size: number;
  width: number;
  height: number;
  created_at: string;
  url: string;
  storage: "local" | "r2";
};
export const emptyTranslation = (): Translation => ({
  title: "",
  description: "",
  content: "",
  date: new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" }),
  category: "",
  tags: [],
  cover: "",
  coverAlt: "",
  author: "",
  updatedAt: "",
});
export const emptyProject = (): ProjectData => ({
  name: "",
  description: { zh: "", en: "" },
  technologies: [],
  dates: "",
  image: "",
  video: "",
  github: "",
  demo: "",
  status: "",
  featured: false,
  order: 100,
});
