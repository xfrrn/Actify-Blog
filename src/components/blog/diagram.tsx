"use client";
import { useEffect, useState } from "react";
export function Diagram({ text }: { text: string }) {
  const [url, set] = useState("");
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        if (text.length > 16000 || /%%\s*\{|^\s*---/m.test(text)) return;
        const { default: mermaid } = await import("mermaid");
        if (!active) return;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          suppressErrorRendering: true,
          htmlLabels: false,
          maxEdges: 300,
        });
        const { svg } = await mermaid.render(
          "diagram" + crypto.randomUUID().replaceAll("-", ""),
          text,
        );
        if (active)
          set("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
      } catch {
        /* Invalid or incomplete diagrams retain the original text. */
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [text]);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={text.slice(0, 150)}
      className="w-full bg-white rounded-xl p-4"
      src={url}
    />
  ) : (
    <pre>{text}</pre>
  );
}
