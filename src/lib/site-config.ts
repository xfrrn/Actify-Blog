import { catalogSchema, defaultCategories } from "./categories";
import { cache } from "react";
import { z } from "zod";
import { getSiteData, DATA } from "@/data/site";
import { database, transaction } from "./cms-db";
import { reservePublished } from "./world/published";
import { refreshStories } from "./lake-ai/source";
import { CmsError, lockMediaReferences } from "./cms-store";
import { slugSchema, translationSchema } from "./cms-types";
import { nowPages, type UpdateItem } from "./now-links";
import {
  defaultMenu,
  defaultFooter,
  spotDefaults,
  homeKeys,
  homeLabels,
  homeSections,
  railSections,
  maxCopyLength,
  type HomeKey,
} from "./home-options";
const label = z.string().trim().min(1).max(120);
const text = z.string().max(5000);
const url = z.url({ protocol: /^https$/ }).max(2048);
const link = z.union([z.literal(""), url]);
const destination = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (
      !value ||
      value === "/lab" ||
      /^\/blog\/category\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) ||
      Object.hasOwn(nowPages, value)
    )
      return true;
    const content = /^\/(?:blog|projects)\/(.+)$/.exec(value);
    if (content) return slugSchema.safeParse(content[1]).success;
    if (!/^https:\/\/[^\s\\]+$/.test(value) || !url.safeParse(value).success)
      return false;
    const parsed = URL.parse(value);
    if (!parsed) return false;
    return !parsed.username && !parsed.password;
  }, "请选择已发布的内容、站内栏目或填写完整的 HTTPS 链接");
const profile = z.object({
  tagline: label,
  description: text,
  summary: text,
  blog: text,
  contact: text,
  now: z
    .array(
      z.object({
        label,
        title: label,
        description: text,
        date: translationSchema.shape.date.optional(),
        cover: translationSchema.shape.cover.optional(),
        destination: destination.optional(),
        newTab: z.boolean().optional(),
      }),
    )
    .max(12),
});
const pairs = (pattern: RegExp) =>
  z
    .string()
    .max(8000)
    .refine((value) => {
      const lines = value
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const from = new Set<string>(),
        targets = new Set<string>();
      for (const line of lines) {
        const [a, b, extra] = line.split("=>").map((v) => v.trim());
        if (
          extra !== undefined ||
          !a ||
          !b ||
          !pattern.test(a) ||
          !pattern.test(b) ||
          from.has(a)
        )
          return false;
        from.add(a);
        targets.add(b);
      }
      return [...from].every((k) => !targets.has(k));
    }, "每行填 原值 => 新值，不能重复、连跳或循环");
const path = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (/^\/(?!\/)[^\s\\\p{Cc}]*$/u.test(value)) {
      const u = new URL(value, "https://actify.cc");
      return (
        u.origin === "https://actify.cc" &&
        !/^\/(?:admin|api)(?:\/|$)/i.test(u.pathname)
      );
    }
    if (!/^https:\/\/[^\s\\]+$/.test(value)) return false;
    const u = URL.parse(value);
    return !!u && !u.username && !u.password;
  }, "请填写以 / 开头的前台路径或完整 HTTPS 地址");
const navLink = z.object({
  zh: label.max(36),
  en: label.max(36),
  href: z.union([
    z.enum(["resources", "saved", "map", "search", "settings"]),
    path,
  ]),
  icon: z.int().min(0).max(7),
  visible: z.boolean(),
  newTab: z.boolean(),
});
const copy = z
  .partialRecord(z.enum(homeLabelsEnum()), z.string().trim().max(500))
  .superRefine((v, ctx) => {
    for (const k of homeLabelsEnum())
      if ((v[k]?.length || 0) > maxCopyLength(k))
        ctx.addIssue({ code: "custom", path: [k], message: "文案过长" });
  });
function homeLabelsEnum() {
  return Object.keys(homeLabels) as (keyof typeof homeLabels)[];
}
const homeSchema = z.object({
  hidden: z
    .array(z.enum(Object.keys(homeKeys) as HomeKey[]))
    .max(Object.keys(homeKeys).length),
  menu: z.array(navLink).max(24),
  footer: z.array(navLink).max(12),
  rail: z
    .array(z.enum(Object.keys(railSections) as (keyof typeof railSections)[]))
    .length(5)
    .refine((a) => new Set(a).size === 5),
  zh: copy,
  en: copy,
  startDate: z.iso.date(),
  postLimit: z.int().min(1).max(12),
  newsLimit: z.int().min(1).max(8),
  tagLimit: z.int().min(1).max(24),
  logo: translationSchema.shape.cover,
  heroImage: translationSchema.shape.cover,
  shoreImage: translationSchema.shape.cover,
  tone: z.enum(["normal", "amber", "indigo", "mist"]),
  spots: z.object({ hotHome: path, hotWork: path, hotPost: path }),
});
export type HomeConfig = z.infer<typeof homeSchema>;
const initialHome: HomeConfig = {
  hidden: [],
  menu: defaultMenu,
  footer: defaultFooter,
  rail: ["profile", "stats", "news", "tags", "contact"],
  zh: {},
  en: {},
  startDate: "2026-12-14",
  postLimit: 3,
  newsLimit: 3,
  tagLimit: 8,
  logo: "",
  heroImage: "",
  shoreImage: "",
  tone: "normal",
  spots: spotDefaults,
};
const mainOrder = z
  .array(z.enum(Object.keys(homeSections) as (keyof typeof homeSections)[]))
  .transform((order) =>
    order.length === 4 &&
    !order.includes("writing") &&
    !order.includes("feedback")
      ? ["writing" as const, ...order, "feedback" as const]
      : order,
  )
  .refine(
    (order) => order.length === 6 && new Set(order).size === 6,
    "首页各模块必须且只能出现一次",
  );
const schema = z.object({
  categories: catalogSchema,
  home: homeSchema.default(initialHome),
  name: label.max(36),
  email: z.union([z.literal(""), z.email()]),
  avatar: z.union([
    link,
    z
      .string()
      .regex(/^\/[\w./-]+$/)
      .refine((v) => !v.startsWith("//")),
  ]),
  github: link,
  x: link,
  updatedAt: z.iso.date(),
  zh: profile,
  en: profile,
  showProjects: z.boolean(),
  showContact: z.boolean(),
  showNow: z.boolean(),
  redirects: pairs(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).default(""),
  tagAliases: pairs(/^[^=<>]{1,50}$/).default(""),
  pinned: z.array(z.string().max(100)).max(3),
  order: mainOrder,
  scene: z.object({
    time: z.int().min(0).max(4),
    season: z.int().min(0).max(4),
    weather: z.int().min(0).max(3),
  }),
  resources: z
    .array(
      z.object({
        name: label,
        url,
        description: z.string().max(300),
        tags: z.string().max(150),
      }),
    )
    .max(80),
});
export type SiteSettings = z.infer<typeof schema>;
export type Config = { version: number; settings: SiteSettings };
// Only attach links to the original starter cards. An explicit empty choice stays empty.
function withStarterLink(item: UpdateItem, locale: "zh" | "en"): UpdateItem {
  if (item.destination === "/lab")
    return { ...item, destination: "/blog/category/seo" };
  if (item.destination !== undefined) return item;
  const starter = getSiteData(locale).now.items.find(
    (x) =>
      x.title === item.title &&
      x.label === item.label &&
      x.description === item.description,
  );
  return starter
    ? {
        ...item,
        destination: starter.destination,
        newTab: starter.destination.startsWith("https://"),
      }
    : item;
}
function defaults(locale: "zh" | "en") {
  const d = getSiteData(locale);
  return {
    description: d.description,
    summary: d.summary,
    contact: d.contact.description,
    blog: d.blog.description,
    tagline:
      locale === "zh"
        ? "写代码，读论文，在互联网上造点小东西。"
        : "Code, papers, and small tools for the web.",
    now: d.now.items.map(({ label, title, description, destination }) => ({
      label,
      title,
      description,
      destination,
      newTab: destination.startsWith("https://"),
    })),
  };
}
const initial: SiteSettings = {
  categories: defaultCategories,
  name: DATA.name,
  avatar: "",
  email: DATA.contact.email,
  github: DATA.contact.social.GitHub.url,
  x: DATA.contact.social.X.url,
  updatedAt: DATA.now.updatedAt,
  zh: defaults("zh"),
  en: defaults("en"),
  showProjects: true,
  showNow: true,
  showContact: true,
  redirects: "",
  tagAliases: "",
  pinned: [],
  home: initialHome,
  order: ["writing", "projects", "now", "about", "contact", "feedback"],
  scene: { time: 2, season: 2, weather: 0 },
  resources: [
    ["Obsidian", "https://obsidian.md/"],
    ["GitHub", "https://github.com/"],
    ["Google Search Console", "https://search.google.com/search-console/"],
  ].map(([name, url]) => ({ name, url, description: "", tags: "" })),
};
export const siteConfig = cache(async (): Promise<Config> => {
  const row = (
    await (
      await database()
    ).query<Config>("SELECT version, settings FROM site_config WHERE id=1")
  ).rows[0];
  if (!row) return { version: 0, settings: initial };
  const settings = { ...initial, ...row.settings };
  settings.order = mainOrder.parse(settings.order);
  settings.home = { ...initialHome, ...row.settings.home };
  const menu = settings.home.menu;
  if (menu.some((item) => item.href === "/lab")) {
    const oldDefault =
      menu.map((item) => item.href).join(",") ===
      "/,/blog,/projects,/notes,/lab,resources,/#feedback,/#about,saved";
    settings.home.menu = menu.filter((item) => item.href !== "/lab");
    if (oldDefault)
      settings.home.menu.splice(
        4,
        0,
        ...settings.home.menu.splice(
          settings.home.menu.findIndex((item) => item.href === "/#about"),
          1,
        ),
      );
  }
  for (const locale of ["zh", "en"] as const) {
    const p = settings[locale];
    settings[locale] = {
      ...p,
      now: p.now.map((item) => withStarterLink(item, locale)),
    };
  }
  return { version: row.version, settings };
});
export async function saveConfig(value: unknown) {
  const { version, settings } = z
    .object({ version: z.int().nonnegative(), settings: schema })
    .parse(value);
  return transaction(async (db) => {
    await lockMediaReferences(db, settings);
    await db.query(
      "INSERT INTO site_config VALUES(1,0,$1) ON CONFLICT DO NOTHING",
      [initial],
    );
    if (settings.redirects) {
      const entries = settings.redirects
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => l.split("=>").map((k) => k.trim()));
      const rows = (
        await db.query(
          "SELECT slug,published IS NOT NULL AND deleted_at IS NULL AS live FROM content WHERE kind='posts' AND slug=ANY($1::text[])",
          [entries.flat()],
        )
      ).rows;
      for (const [from, to] of entries)
        if (
          rows.some((r) => r.slug === from) ||
          !rows.some((r) => r.slug === to && r.live)
        )
          throw new CmsError(400, "原地址必须空闲，目标必须为已发布文章。");
    }
    const {
      rows: [saved],
    } = await db.query<Config & { remap: boolean }>(
      `WITH previous AS (SELECT settings->'categories' AS catalog FROM site_config WHERE id=1)
       UPDATE site_config SET settings=$1,version=version+1 WHERE id=1 AND version=$2
       RETURNING version,settings,(settings->'categories' IS DISTINCT FROM (SELECT catalog FROM previous)) AS remap`,
      [settings, version],
    );
    if (!saved)
      throw new CmsError(409, "设置已在另一页面修改，请复制改动并刷新。");
    if (saved.remap) {
      await reservePublished(db);
      await refreshStories(db);
    }
    return { version: saved.version, settings: saved.settings };
  });
}
