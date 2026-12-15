"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Copy,
  Link2,
  ListTree,
  Minus,
  Plus,
  X,
} from "lucide-react";
import type { PostContentMetadata } from "@/lib/remark-code-meta";
import { savePosition } from "./reading-history";

export function CopyPage({ zh }: { zh: boolean }) {
  const [copied, set] = useState(false),
    fallback = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => set(false), 2100);
      return () => clearTimeout(timer);
    }
  }, [copied]);
  return (
    <div className="read-share">
      <button
        type="button"
        onClick={async () => {
          const url = location.origin + location.pathname;
          try {
            await navigator.clipboard.writeText(url);
            set(true);
          } catch {
            const input = fallback.current;
            if (input) {
              input.hidden = false;
              input.value = url;
              input.select();
            }
          }
        }}
        aria-label={copied ? (zh ? "已复制" : "Copied") : zh ? "复制链接" : "Copy link"}
      >
        {copied ? <Check size={16} /> : <Link2 size={16} />}
        <span aria-live="polite">
          {copied ? (zh ? "已复制" : "Copied") : zh ? "复制链接" : "Copy link"}
        </span>
      </button>
      <input
        hidden
        readOnly
        aria-label={zh ? "手动复制网址" : "Copy URL manually"}
        onBlur={(e) => (e.currentTarget.hidden = true)}
        ref={fallback}
      />
    </div>
  );
}

type Props = { slug: string; cn: boolean; toc: PostContentMetadata["toc"]; preview?: boolean };
type Photo = { src: string; alt: string };
export function ReaderTools({ cn, slug, toc, preview = false }: Props) {
  const [size, set] = useState(17),
    [offset, resume] = useState(0),
    [active, select] = useState(""),
    [status, say] = useState(""),
    [slides, images] = useState<Photo[]>([]),
    [index, slide] = useState(0);
  const box = useRef<HTMLDialogElement>(null),
    tools = useRef<HTMLDivElement>(null),
    outline = useRef<HTMLDetailsElement>(null);
  const wide = toc.length >= 2;

  useEffect(() => {
    const root = tools.current?.closest<HTMLElement>(".reading");
    const article = root?.querySelector<HTMLElement>("[data-prose]");
    if (!root || !article) return;
    const key = "reading:" + slug + ":" + article.lang;
    let restore = 0;
    const frame = requestAnimationFrame(() => {
      if (!preview)
        try {
          if (!root.hasAttribute("data-project")) localStorage.setItem("lake-badge:reader", "1");
          const last = Number(localStorage.getItem(key)) || 0;
          const jump = location.hash === "#resume" && last > 150;
          resume(location.hash ? 0 : last);
          const font = Number(localStorage.getItem("lake-font")) || 17;
          set(Math.min(25, Math.max(14, font)));
          if (jump) restore = requestAnimationFrame(() => scrollTo(0, last));
        } catch {}
    });
    let position = scrollY;
    let moved = false;
    const track = () => {
      position = scrollY;
      moved = true;
    };
    const save = () => {
      if (preview || !moved) return;
      moved = false;
      savePosition(key, Math.round(position));
    };
    const pics = Array.from(
      root.querySelectorAll<HTMLImageElement>("img[data-zoom], [data-prose] img:not(a img)"),
    );
    const zoom = (t: HTMLImageElement) => {
      images(pics.map((p) => ({ src: p.currentSrc || p.src, alt: p.alt })));
      slide(pics.indexOf(t));
      box.current?.showModal();
    };
    const click = (e: MouseEvent) => {
      const t = e.target;
      if (t instanceof HTMLAnchorElement && t.hasAttribute("data-paragraph")) {
        navigator.clipboard
          ?.writeText(t.href)
          .then(() => say(cn ? "段落链接已复制" : "Paragraph link copied"))
          .catch(() => {});
      }
      if (t instanceof HTMLImageElement && pics.includes(t)) zoom(t);
    };
    const keydown = (e: KeyboardEvent) => {
      const t = e.target;
      if (
        t instanceof HTMLImageElement &&
        pics.includes(t) &&
        (e.key === "Enter" || e.key === " ")
      ) {
        e.preventDefault();
        zoom(t);
      }
    };
    for (const p of pics) {
      p.tabIndex = 0;
      p.setAttribute("role", "button");
      p.setAttribute("aria-label", (cn ? "放大图片 " : "Enlarge image ") + p.alt);
    }
    const anchors = preview
      ? []
      : Array.from(article.querySelectorAll("p")).map((p, i) => {
          p.id = "para-" + (i + 1);
          const a = document.createElement("a");
          a.href = "#" + p.id;
          a.textContent = "¶";
          a.title = cn ? "复制段落链接" : "Copy paragraph link";
          a.setAttribute("aria-label", a.title);
          a.dataset.paragraph = "";
          p.append(a);
          return a;
        });
    if (/^#para-\d+$/.test(location.hash))
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    if (!preview) {
      addEventListener("scroll", track, { passive: true });
      addEventListener("pagehide", save);
    }
    root.addEventListener("click", click);
    root.addEventListener("keydown", keydown);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(restore);
      removeEventListener("scroll", track);
      removeEventListener("pagehide", save);
      save();
      anchors.forEach((a) => a.remove());
      for (const p of pics) {
        p.removeAttribute("tabindex");
        p.removeAttribute("role");
        p.removeAttribute("aria-label");
      }
      root.removeEventListener("click", click);
      root.removeEventListener("keydown", keydown);
    };
  }, [slug, cn, preview]);

  useEffect(() => {
    const root = tools.current?.closest<HTMLElement>(".reading");
    const article = root?.querySelector<HTMLElement>("[data-prose]");
    if (!article || !root) return;
    article.style.fontSize = size + "px";
  }, [size, slug]);

  useEffect(() => {
    const root = tools.current?.closest<HTMLElement>(".reading");
    const article = root?.querySelector<HTMLElement>("[data-prose]");
    if (!root || !article) return;
    if (!wide) return;
    const list = outline.current;
    if (!list) return;
    let wasWide: boolean | undefined;
    const adapt = () => {
      // Opening the outline changes the container height. Do not undo that user choice.
      const next = root.clientWidth >= 890;
      if (next !== wasWide) list.open = next;
      wasWide = next;
    };
    const heads = Array.from(article.querySelectorAll<HTMLElement>("h2[id],h3[id]"));
    // Update the active heading on crossings only. No measuring on every scroll event.
    const mark = () => {
      if (!list.open) return;
      // Section headings follow document order. Only inspect log2(n) boundaries.
      const line = innerHeight * 0.24 + 1;
      let low = 0,
        high = heads.length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (heads[mid].getBoundingClientRect().top <= line) low = mid + 1;
        else high = mid;
      }
      select(heads[Math.max(0, low - 1)]?.id || "");
    };
    let observer: IntersectionObserver | undefined;
    let height = 0;
    const watch = () => {
      // On small screens the table of contents stays collapsed while reading.
      if (!list.open) {
        observer?.disconnect();
        observer = undefined;
        return;
      }
      if (height === innerHeight && observer) return;
      height = innerHeight;
      observer?.disconnect();
      mark();
      observer = new IntersectionObserver(mark, {
        rootMargin: "0px 0px -" + Math.round(innerHeight * 0.76) + "px 0px",
      });
      for (const heading of heads) observer.observe(heading);
    };
    list.addEventListener("toggle", watch);
    adapt();
    watch();
    window.addEventListener("resize", watch);
    const resize = new ResizeObserver(adapt);
    resize.observe(root);

    return () => {
      resize.disconnect();
      list.removeEventListener("toggle", watch);
      window.removeEventListener("resize", watch);
      observer?.disconnect();
    };
  }, [slug, wide]);
  useEffect(() => {
    const panel = outline.current;
    const link = panel?.querySelector<HTMLElement>("[aria-current]");
    if (!panel?.open || !link) return;
    const y = link.offsetTop - panel.scrollTop;
    if (y < 0 || y + link.offsetHeight > panel.clientHeight)
      panel.scrollTop = link.offsetTop - panel.clientHeight / 2;
  }, [active]);
  useEffect(() => {
    if (status) {
      const timer = setTimeout(() => say(""), 1800);
      return () => clearTimeout(timer);
    }
  }, [status]);

  function resize(font: number) {
    set(font);
    if (!preview)
      try {
        localStorage.setItem("lake-font", String(font));
      } catch {}
  }
  const move = (n: number) => slide((i) => (i + n + slides.length) % slides.length);
  const current = slides[index];
  return (
    <aside className="read-rail">
      <div ref={tools} className="read-tools">
        {wide && (
          <details className="read-outline" ref={outline}>
            <summary>
              <ListTree size={16} />
              {cn ? "本文目录" : "On this page"}
              <ChevronDown size={14} />
            </summary>
            <nav aria-label={cn ? "本文目录" : "On this page"}>
              {toc.map((h) => (
                <a
                  key={h.id}
                  href={"#" + h.id}
                  data-sub={h.depth === 3 || undefined}
                  onClick={() => {
                    select(h.id);
                    if (outline.current && outline.current.closest(".reading")!.clientWidth < 890)
                      outline.current.open = false;
                  }}
                  aria-current={active === h.id ? "location" : undefined}
                >
                  {h.title}
                </a>
              ))}
            </nav>
          </details>
        )}
        <div className="read-font">
          <button
            disabled={size <= 14}
            aria-label={cn ? "减小字号" : "Smaller text"}
            onClick={() => resize(size - 1)}
          >
            <Minus size={14} />
          </button>
          <button
            aria-label={cn ? "恢复默认字号" : "Reset text size"}
            title={cn ? "恢复默认字号" : "Reset text size"}
            onClick={() => resize(17)}
          >
            Aa <span>{size}</span>
          </button>
          <button
            disabled={size >= 25}
            aria-label={cn ? "增大字号" : "Larger text"}
            onClick={() => resize(size + 1)}
          >
            <Plus size={14} />
          </button>
        </div>
        {wide && !preview && (
          <a className="rail-comments" href="#comments">
            {cn ? "前往评论" : "Jump to comments"} ↓
          </a>
        )}
        {offset > 150 && (
          <button
            className="read-resume"
            onClick={() => {
              scrollTo(0, offset);
              resume(0);
            }}
          >
            {cn ? "继续上次阅读" : "Resume reading"}
          </button>
        )}
      </div>
      {status && (
        <div className="read-toast" role="status">
          <Copy size={14} />
          {status}
        </div>
      )}
      <dialog
        aria-label={cn ? "图片预览" : "Image preview"}
        ref={box}
        className="read-zoom"
        onClose={() => images([])}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") move(-1);
          if (e.key === "ArrowRight") move(1);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget || e.target instanceof HTMLImageElement)
            box.current?.close();
        }}
      >
        <button aria-label={cn ? "关闭" : "Close"} onClick={() => box.current?.close()}>
          <X />
        </button>
        {current && <img src={current.src} alt={current.alt} />}
        {slides.length > 1 && (
          <div>
            <button aria-label={cn ? "上一张" : "Previous"} onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <span>
              {index + 1} / {slides.length}
            </span>
            <button aria-label={cn ? "下一张" : "Next"} onClick={() => move(1)}>
              <ChevronRight />
            </button>
          </div>
        )}
      </dialog>
    </aside>
  );
}
