"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { MapPinned } from "lucide-react";
import type { ProjectData, Translation } from "@/lib/cms-types";
import "./impact.css";
const Preview = dynamic(() => import("./impact-preview"), {
  ssr: false,
  loading: () => (
    <span role="status" className="impact-wait">
      正在展开地图…
    </span>
  ),
});
type Draft = { id: string; slug: string; version: number };
export type PreviewInput =
  | { kind: "current"; id: string }
  | (Draft &
      (
        | { kind: "posts"; locale: "zh" | "en"; draft: Translation }
        | { kind: "projects"; draft: ProjectData }
      ));
export function ImpactButton({ input, disabled }: { input: PreviewInput; disabled?: boolean }) {
  const [open, show] = useState(false);
  return (
    <>
      <button
        type="button"
        className="impact-open"
        aria-label="世界影响预览"
        title="世界影响预览"
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => show(true)}
      >
        <MapPinned size={16} />
        <span>
          世界影响<span>预览</span>
        </span>
      </button>
      {open && <Preview input={input} close={() => show(false)} />}
    </>
  );
}
