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
