import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkCodeMeta } from "@/lib/remark-code-meta";
import { mdxComponents } from "@/mdx-components";

type HtmlNode = {
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HtmlNode[];
};

// Number rendered paragraphs, not Markdown paragraphs (tight lists omit <p>).
// Keep fragment IDs stable without appending links after the first layout.
function paragraphIds() {
  return (root: HtmlNode) => {
    let count = 0;
    function visit(node: HtmlNode) {
      if (node.tagName === "p" && node.properties) node.properties.id = "para-" + ++count;
      node.children?.forEach(visit);
    }
    visit(root);
  };
}

export function MarkdownBody({
  content,
  images,
  paragraphLabel,
}: {
  content: string;
  images?: ReadonlyMap<string, { width: number; height: number }>;
  paragraphLabel?: string;
}) {
  return (
    <Markdown
      skipHtml
      remarkPlugins={[remarkGfm, remarkMath, remarkCodeMeta]}
      rehypePlugins={[
        ...(paragraphLabel ? [paragraphIds] : []),
        [rehypeKatex, { trust: false, maxExpand: 500, maxSize: 20 }],
      ]}
      components={{
        ...mdxComponents,
        img: (props) =>
          mdxComponents.img({
            ...props,
            ...images?.get(typeof props.src === "string" ? props.src : ""),
          }),
        p: ({ id, children, className }) => (
          <p className={className} id={id}>
            {children}
            {paragraphLabel && id && (
              <a data-paragraph="" href={"#" + id} title={paragraphLabel} aria-label={paragraphLabel}>
                ¶
              </a>
            )}
          </p>
        ),
      }}
    >
      {content}
    </Markdown>
  );
}
