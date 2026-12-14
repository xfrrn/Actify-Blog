"use client";
/* eslint-disable @next/next/no-img-element */
import { useRef, useEffect, useState } from "react";
export function ReaderTools({ cn, slug }: { cn: boolean; slug: string }) {
  const [size, set] = useState(17),
    [offset, resume] = useState(0),
    [src, show] = useState(""),
    [copied, say] = useState(false),
    box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const article = document.querySelector("main#blog article") as HTMLElement;
    if (!article) return;
    const key = "reading:" + slug + ":" + article.lang;
    const id = requestAnimationFrame(() => {
      try {
        localStorage.setItem("lake-badge:reader", "1");
        if (!location.hash) resume(Number(localStorage.getItem(key)) || 0);
        set(Number(localStorage.getItem("lake-font")) || 17);
      } catch {}
    });
    let position = scrollY;
    const track = () => {
      position = scrollY;
    };
    addEventListener("scroll", track, { passive: true });
    const save = () => {
      try {
        localStorage.setItem(key, String(Math.round(position)));
      } catch {}
    };
    const click = (e: MouseEvent) => {
      const t = e.target;
      if (t instanceof HTMLAnchorElement && t.hasAttribute("data-paragraph")) {
        void navigator.clipboard
          ?.writeText(t.href)
          .then(() => say(true))
          .catch(() => {});
      }
      if (t instanceof HTMLImageElement && !t.closest("a")) {
        show(t.src);
        box.current?.showModal();
      }
    };
    const anchors = Array.from(article.querySelectorAll("p")).map((p, i) => {
      p.id = "para-" + (i + 1);
      const a = document.createElement("a");
      a.href = "#" + p.id;
      a.textContent = " ¶";
      a.className = "opacity-50";
      a.title = cn ? "复制段落链接" : "Copy paragraph link";
      a.dataset.paragraph = "";
      p.append(a);
      return a;
    });
    if (/^#para-\d+$/.test(location.hash))
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    addEventListener("pagehide", save);
    article.addEventListener("click", click);
    return () => {
      cancelAnimationFrame(id);
      removeEventListener("scroll", track);
      save();
      anchors.forEach((a) => a.remove());
      removeEventListener("pagehide", save);
      article.removeEventListener("click", click);
    };
  }, [slug, cn]);
  useEffect(() => {
    const a = document.querySelector("main#blog article") as HTMLElement;
    if (a) a.style.fontSize = size + "px";
  }, [size]);
  return (
    <>
      <div className="flex flex-wrap gap-5 text-sm my-5">
        {[-1, 1].map((i) => (
          <button
            disabled={size + i < 14 || size + i > 25}
            key={i}
            onClick={() => {
              set(size + i);
              try {
                localStorage.setItem("lake-font", String(size + i));
              } catch {}
            }}
          >
            {i < 0 ? "A−" : "A+"}
          </button>
        ))}
        {offset > 150 && (
          <button
            onClick={() => {
              scrollTo(0, offset);
              resume(0);
            }}
          >
            {cn ? "继续上次阅读" : "Resume reading"}
          </button>
        )}
        {copied && <small>{cn ? "链接已复制" : "Copied"}</small>}
      </div>
      <dialog
        ref={box}
        className="m-auto max-w-[96vw] bg-transparent backdrop:bg-black/80"
        onClick={() => box.current?.close()}
      >
        <button aria-label="Close">
          {src && <img className="max-h-[90vh]" src={src} alt="" />}
        </button>
      </dialog>
    </>
  );
}
