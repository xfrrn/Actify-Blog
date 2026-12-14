import { cache } from "react";
import { z } from "zod";
import { getSiteData, DATA } from "@/data/site";
import { database, transaction } from "./cms-db";
import { CmsError } from "./cms-store";
const label = z.string().trim().min(1).max(120);
const text = z.string().max(5000);
const url = z.url({ protocol: /^https$/ }).max(2048);
const link = z.union([z.literal(""), url]);
const profile = z.object({
  tagline: label,
  description: text,
  summary: text,
  blog: text,
  contact: text,
  now: z.array(z.object({ label, title: label, description: text })).max(12),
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
const schema = z.object({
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
  order: z
    .array(z.enum(["projects", "now", "about", "contact"]))
    .length(4)
    .refine((v) => new Set(v).size === 4),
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
    now: d.now.items.map(({ label, title, description }) => ({
      label,
      title,
      description,
    })),
  };
}
const initial: SiteSettings = {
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
  order: ["projects", "now", "about", "contact"],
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
  return row
    ? { version: row.version, settings: { ...initial, ...row.settings } }
    : { version: 0, settings: initial };
});
export async function saveConfig(value: unknown) {
  const { version, settings } = z
    .object({ version: z.int().nonnegative(), settings: schema })
    .parse(value);
  return transaction(async (db) => {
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
    } = await db.query<Config>(
      "UPDATE site_config SET settings=$1,version=version+1 WHERE id=1 AND version=$2 RETURNING version,settings",
      [settings, version],
    );
    if (!saved)
      throw new CmsError(409, "设置已在另一页面修改，请复制改动并刷新。");
    return saved;
  });
}
