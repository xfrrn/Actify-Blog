"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Monitor,
  Tablet,
  Smartphone,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { homeLanguage } from "@/lib/home-language";
import type { SiteSettings } from "@/lib/site-config";
import { HomeView, type HomeContent } from "@/components/home/home-view";
import { LakeFrame } from "@/components/lake/frame";
import { LanguageProvider } from "@/components/layout/language-provider";
import { swapLayout } from "@/components/layout/motion";
import "@/components/lake/lake.css";
import "@/app/(site)/home.css";

export type PreviewData = Pick<HomeContent, "feedback" | "today"> &
  Record<"zh" | "en", Pick<HomeContent, "articles" | "projects">>;
const areas: Record<string, string> = {
  menu: "header.bar",
  hero: "#hero",
  writing: "#writing",
  projects: "#projects",
  now: "#now",
  about: "#about",
  feedback: "#feedback",
  profile: ".profile",
  stats: ".cabin-stats",
  news: ".cabin-news",
  tags: ".cabin-tags",
  contact: "#contact",
  footer: "footer,.shoreline",
};
const selectAll = Object.values(areas).join(",");
function setup(doc: Document) {
  doc.documentElement.className = document.documentElement.className;
  doc.body.className = document.body.className;
  const head = doc.head;
  head.replaceChildren(
    ...Array.from(
      document.querySelectorAll('link[rel="stylesheet"],style'),
      (e) => e.cloneNode(true),
    ),
  );
  const style = doc.createElement("style");
  style.textContent =
    "html{background:#100f23;scrollbar-width:thin;scrollbar-color:#746987 #151329}.lake :is(" +
    selectAll +
    "){cursor:crosshair;scroll-margin:16px}.lake :is(" +
    selectAll +
    "):hover,.lake [data-picked]{outline:2px dashed #ffbf76;outline-offset:-2px}.lake [data-picked]{background-color:#f6c58b08}.lake :is(a,button,input,textarea,summary){cursor:crosshair!important}.lake .world,.lake header{outline-offset:-4px}";
  head.append(style);
}
export function LivePreview({
  s,
  content,
  lang,
  language,
  selection,
  select,
}: {
  s: SiteSettings;
  content: PreviewData;
  lang: "zh" | "en";
  language: (l: "zh" | "en") => void;
  selection: { key: string };
  select: (key: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    [doc, mount] = useState<Document | null>(null),
    [width, size] = useState(1280),
    [space, measure] = useState(0),
    [full, expand] = useState(false);
  const data = homeLanguage(lang, s),
    { home } = s;
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (window.innerWidth < 700) size(390);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    const box = host.current!;
    const r = new ResizeObserver(([e]) => measure(e.contentRect.width));
    r.observe(box);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    window.addEventListener("keydown", escape);
    doc?.addEventListener("keydown", escape);
    return () => {
      r.disconnect();
      window.removeEventListener("keydown", escape);
      doc?.removeEventListener("keydown", escape);
    };
  }, [doc]);
  useEffect(() => {
    if (!doc) return;
    doc.documentElement.setAttribute("lang", lang);
    const click = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      const target = e.target as Element;
      if (!target.closest) return;
      const item = target.closest(selectAll);
      if (!item) return;
      const card = target.closest('[id^="update-"]');
      const key = Object.keys(areas).find((k) => item.matches(areas[k]));
      if (key) {
        expand(false);
        select(card?.id || key);
      }
    };
    const stop = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    doc.addEventListener("click", click, true);
    doc.addEventListener("submit", stop, true);
    doc.addEventListener("auxclick", stop, true);
    return () => {
      doc.removeEventListener("click", click, true);
      doc.removeEventListener("submit", stop, true);
      doc.removeEventListener("auxclick", stop, true);
    };
  }, [doc, lang, select]);
  useEffect(() => {
    if (!doc) return;
    const key = selection.key,
      selector = areas[key] || (/^update-\d+$/.test(key) ? "#" + key : "");
    const el = selector ? doc.querySelector(selector) : null;
    if (el) {
      el.setAttribute("data-picked", "");
      const id = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        if (r.top < 0 || r.bottom > doc.documentElement.clientHeight)
          doc.defaultView?.scrollTo(
            0,
            Math.max(0, r.top + (doc.defaultView.scrollY || 0) - 24),
          );
      });
      return () => {
        cancelAnimationFrame(id);
        el.removeAttribute("data-picked");
      };
    }
  }, [doc, selection, width]);
  const scale = Math.min(1, (space || width) / width);
  return (
    <aside className={"live-preview" + (full ? " preview-full" : "")}>
      <div className="preview-tools">
        <strong>实时预览</strong>
        {(
          [
            [1280, "桌面", Monitor],
            [820, "平板", Tablet],
            [390, "手机", Smartphone],
          ] as const
        ).map(([w, label, Icon]) => (
          <button
            key={w}
            title={label}
            aria-label={label}
            aria-pressed={w === width}
            onClick={() => width !== w && swapLayout("preview", () => size(w))}
          >
            <Icon size={16} />
            <span>{label}</span>
          </button>
        ))}
        <select
          aria-label="预览及编辑语言"
          value={lang}
          onChange={(e) => language(e.target.value as typeof lang)}
        >
          <option value="zh">中文</option>
          <option value="en">EN</option>
        </select>
        <button
          aria-label={full ? "退出大图" : "放大预览"}
          onClick={() => swapLayout("preview", () => expand(!full))}
        >
          {full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
      <div className="preview-viewport" ref={host}>
        {space > 0 && (
          <iframe
            title="首页实时预览"
            sandbox="allow-same-origin"
            srcDoc="<!doctype html><html><head></head><body></body></html>"
            style={{
              width,
              height: 100 / scale + "%",
              transform: "scale(" + scale + ")",
            }}
            onLoad={(e) => {
              const d = e.currentTarget.contentDocument;
              if (d && d !== doc) {
                setup(d);
                mount(d);
              }
            }}
          />
        )}
      </div>
      <small>
        点选预览中的区域可编辑 · {width}px · {Math.round(scale * 100)}%
      </small>
      {doc &&
        createPortal(
          <LanguageProvider locale={lang}>
            <LakeFrame
              preview
              name={s.name}
              scene={s.scene}
              resources={s.resources}
              navigation={{
                logo: home.logo,
                menu: home.menu,
                footer: home.footer,
                copy: data.copy,
                hidden: data.hidden,
                custom: !!home.heroImage,
              }}
            >
              <HomeView
                language={data}
                content={{
                  ...content[lang],
                  feedback: content.feedback,
                  today: content.today,
                }}
              />
            </LakeFrame>
          </LanguageProvider>,
          doc.body,
        )}
    </aside>
  );
}
