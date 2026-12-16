import { unified } from "unified";
import type { PostData } from "./cms-types.ts";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import {
  remarkCodeMeta,
  type PostContentMetadata,
} from "./remark-code-meta.ts";

export function markdownMetadata(content: string) {
  const metadata: PostContentMetadata = {
    toc: [],
    readingMinutes: 1,
    wordCount: 0,
  };
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkCodeMeta, metadata);
  processor.runSync(processor.parse(content));
  return metadata;
}

// Compute from the exact published snapshot, including bilingual and scheduled posts.
// Keep editorial data and public URLs independent of these derived numbers.
export function readingStats(published: PostData) {
  return Object.fromEntries(
    Object.entries(published).map(([locale, post]) => {
      const { wordCount, readingMinutes } = markdownMetadata(post.content);
      return [locale, { wordCount, readingMinutes }];
    }),
  );
}

// Only derive missing fields when preparing a short note for preview or release.
// Extract visible text, not Markdown link targets or raw HTML.
export function noteDefaults(
  content: string,
  date: string,
  locale: "zh" | "en",
) {
  const ast = unified().use(remarkParse).use(remarkGfm).parse(content);
  type TextNode = {
    type: string;
    value?: string;
    alt?: string | null;
    children?: TextNode[];
  };
  function text(node: TextNode): string {
    if (node.type === "html") return "";
    if (node.type === "image") return node.alt || "";
    if (node.type === "break") return " ";
    return (
      node.value ??
      (node.children || []).map(text).join(node.type === "paragraph" ? "" : " ")
    );
  }
  const lines = ast.children
    .map((block) => text(block).replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const fallback = (locale === "zh" ? "短记 · " : "Note · ") + date;
  const cut = (value: string, n: number) =>
    Array.from(value).slice(0, n).join("");
  return {
    title: cut(lines[0] || fallback, 36),
    description: cut(lines.join(" ") || fallback, 140),
  };
}
