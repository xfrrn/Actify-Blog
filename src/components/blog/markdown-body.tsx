import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkCodeMeta } from "@/lib/remark-code-meta";
import { mdxComponents } from "@/mdx-components";

export function MarkdownBody({
  content,
  images,
}: {
  content: string;
  images?: ReadonlyMap<string, { width: number; height: number }>;
}) {
  return (
    <Markdown
      skipHtml
      remarkPlugins={[remarkGfm, remarkMath, remarkCodeMeta]}
      rehypePlugins={[
        [rehypeKatex, { trust: false, maxExpand: 500, maxSize: 20 }],
      ]}
      components={
        images?.size
          ? {
              ...mdxComponents,
              img: (props) =>
                mdxComponents.img({
                  ...props,
                  ...images.get(typeof props.src === "string" ? props.src : ""),
                }),
            }
          : mdxComponents
      }
    >
      {content}
    </Markdown>
  );
}
