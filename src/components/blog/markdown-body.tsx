import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkCodeMeta } from "@/lib/remark-code-meta";
import { mdxComponents } from "@/mdx-components";

export function MarkdownBody({ content }: { content: string }) {
  return (
    <Markdown
      skipHtml
      remarkPlugins={[remarkGfm, remarkMath, remarkCodeMeta]}
      rehypePlugins={[
        [rehypeKatex, { trust: false, maxExpand: 500, maxSize: 20 }],
      ]}
      components={mdxComponents}
    >
      {content}
    </Markdown>
  );
}
