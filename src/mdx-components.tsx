/* eslint-disable @next/next/no-img-element */
import { CodeBlock } from "@/components/blog/code-block";
import { ScrollableTable } from "@/components/blog/scrollable-table";
import { MediaContainer } from "@/components/blog/media-container";
import type { ComponentProps } from "react";
import type { ExtraProps } from "react-markdown";

// react-markdown gives each override its full syntax subtree, including
// source positions. Keep it out of both the Flight payload and DOM attributes.
function htmlProps<T extends object>(props: T & ExtraProps) {
  const result = { ...props };
  delete result.node;
  return result;
}

type CodeProps = ComponentProps<"code"> & {
  "data-language"?: string;
};

export const mdxComponents = {
  MediaContainer,
  img: (props: ComponentProps<"img">) => <img {...htmlProps(props)} alt={props.alt || ""} loading="lazy" decoding="async" className="max-w-full h-auto rounded-xl border" />,
  pre: (props: ComponentProps<"pre">) => <CodeBlock {...htmlProps(props)} />,
  hr: (props: ComponentProps<"hr">) => (
    <div className="my-10 flex w-full items-center" {...htmlProps(props)}>
      <div
        className="flex-1 h-px bg-border"
        style={{
          maskImage:
            "linear-gradient(90deg, transparent, black 8%, black 92%, transparent)",
          WebkitMaskImage:
            "linear-gradient(90deg, transparent, black 8%, black 92%, transparent)",
        }}
      />
    </div>
  ),
  table: (props: ComponentProps<"table">) => <ScrollableTable {...htmlProps(props)} />,
  code: (source: CodeProps) => {
    const { children, ...props } = htmlProps(source);
    if (props["data-language"] || props.className?.includes("language-")) {
      return <code {...props}>{children}</code>;
    }
    return (
      <code
        className="px-1.5 py-0.5 rounded-md bg-muted/60 dark:bg-muted/40 text-sm font-mono text-foreground/90"
        {...props}
      >
        {children}
      </code>
    );
  },
} as const;
