import { z } from "zod";
import type { Locale } from "./i18n";

const name = z
  .string()
  .trim()
  .min(1)
  .max(36)
  .refine((v) => !v.startsWith("@"), "名称不能以 @ 开头");
const category = z.object({
  slug: z
    .string()
    .max(60)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "网址标识仅支持小写字母、数字和中间的连字符",
    ),
  zh: name,
  en: name,
  icon: z.string().trim().min(1).max(12),
  description: z.string().trim().max(240),
  descriptionEn: z.string().trim().max(240),
  visible: z.boolean(),
  island: z.enum(["seo", "indie", "study", "life", "ai", "startup"]).optional(),
});
export type Category = z.infer<typeof category>;
const normalize = (value: string) => value.trim().toLowerCase();
export const catalogSchema = z
  .array(category)
  .max(60)
  .superRefine((list, ctx) => {
    const seen = new Set<string>(),
      labels = new Map<string, string>();
    for (const [i, c] of list.entries()) {
      if (seen.has(c.slug))
        ctx.addIssue({
          code: "custom",
          path: [i, "slug"],
          message: "网址标识已存在",
        });
      seen.add(c.slug);
      for (const field of ["zh", "en"] as const) {
        const label = normalize(c[field]);
        if (labels.has(label) && labels.get(label) !== c.slug)
          ctx.addIssue({
            code: "custom",
            path: [i, field],
            message: "分类名称重复",
          });
        labels.set(label, c.slug);
      }
    }
  });
export function blankCategory(
  slug = "",
  zh = "",
  en = "",
  icon = "✦",
): Category {
  return {
    slug,
    zh,
    en,
    icon,
    description: "",
    descriptionEn: "",
    visible: true,
  };
}
export const defaultCategories = [
  blankCategory("seo", "出海 SEO", "Global SEO", "🧭"),
  blankCategory("indie", "独立开发", "Indie development", "🛠️"),
  blankCategory("ai", "AI 技术", "AI technology", "⚡"),
  blankCategory("startup", "创业记录", "Startup journal", "🚀"),
  blankCategory("study", "学习笔记", "Study notes", "📚"),
  blankCategory("life", "生活随笔", "Life", "🌙"),
];
export function categoryPath(slug: string, locale: Locale = "en") {
  return (
    (locale === "zh" ? "/zh/blog" : "/blog") + (slug ? "/category/" + slug : "")
  );
}
// New assignments store a stable key. Resolve older text without rewriting published snapshots.
export function categoryOf(value: string, list: Category[]) {
  if (value.startsWith("@")) return list.find((c) => c.slug === value.slice(1));
  const key = normalize(value);
  if (!key) return;
  const match = list.find(
    (c) => normalize(c.zh) === key || normalize(c.en) === key,
  );
  if (match) return match;
  const legacy = ["seo", "seo 实验", "seo lab"].includes(key)
    ? "seo"
    : defaultCategories.find((c) =>
        [normalize(c.zh), normalize(c.en)].includes(key),
      )?.slug;
  return legacy ? list.find((c) => c.slug === legacy) : undefined;
}
export function postCategory(
  value: string,
  list: Category[],
  locale: Locale,
  admin = false,
) {
  const c = categoryOf(value, list);
  if (c && (admin || c.visible))
    return { category: c[locale], categorySlug: c.slug };
  return {
    category: c || value.startsWith("@") ? "" : value,
    categorySlug: "",
  };
}
