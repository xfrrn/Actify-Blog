"use client";

import { useEffect } from "react";
import Link from "next/link";
import { House, NotebookText, X, RotateCcw } from "lucide-react";
import { fromPublished, type PublicEntry } from "@/lib/world/engine";
import { freshProgress, type Progress } from "@/lib/world/encounters";
import { parseProgress } from "@/lib/world/progress";
import { languageCookie } from "@/lib/i18n";
import { createPlayer } from "../../../world-lab/player.mjs";

const slot = "actify-starfall:reader:1";
const escapes: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
function xml(text: unknown) {
  return String(text).replace(/[&<>"']/g, (c) => escapes[c]);
}
const paths: Record<string, string> = {
  ArrowRight: "M4 12h16M13 5l7 7-7 7",
  ChevronRight: "M9 5l7 7-7 7",
  Waves: "M2 8q3-3 6 0t6 0t7 0M2 16q3-3 6 0t6 0t7 0",
  Ship: "M12 3v4M6 13V7h12v6M5 19l-3-5 10-4 10 4-3 5M4 21h16",
  Pause: "M6 4h4v16H6zM14 4h4v16h-4z",
  Play: "M6 4v16l14-8z",
  BookOpen: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  ScrollText: "M5 3h14v17H5zM9 9h6M9 13h6",
  Sparkles: "M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z",
  RotateCcw: "M3 10a9 9 0 1 1 2 8M3 4v6h6",
  MapPin: "M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
};
function icon(name: string) {
  return `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}
export function LakeReader({
  entries,
  english,
  name,
}: {
  entries: PublicEntry[];
  english: boolean;
  name: string;
}) {
  const t = (zh: string, en: string) => (english ? en : zh);
  useEffect(() => {
    const notice = document.getElementById("unsaved")!;
    const journal = document.getElementById("logbook") as HTMLDialogElement;
    const question = document.getElementById("question") as HTMLDialogElement;
    let progress = freshProgress(),
      written: string | null = null,
      writable = true;
    try {
      written = localStorage.getItem(slot);
      if (written) progress = parseProgress(JSON.parse(written));
    } catch {
      writable = false;
      notice.hidden = false;
    }
    if (!progress.trail) {
      progress.trail = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
      if (!progress.journey) progress.day = 1 + (progress.trail % 2);
    }
    const player = createPlayer({
      xml,
      icon,
      english,
      reader: true,
      leave: undefined,
      commit(next: Progress) {
        if (!writable) return;
        try {
          if (written !== localStorage.getItem(slot)) {
            writable = false;
            notice.textContent = english
              ? "Progress changed in another tab. Reload to resume."
              : "另一页已更新进度，请刷新后继续。";
            notice.hidden = false;
            return;
          }
          written = JSON.stringify(next);
          localStorage.setItem(slot, written);
          if (next.book?.festival) localStorage.setItem("lake-badge:ferryman", "1");
        } catch {
          writable = false;
          notice.hidden = false;
        }
      },
      confirmChange(message: string, yes: () => void) {
        document.getElementById("confirm-text")!.textContent = message;
        document.getElementById("confirm")!.onclick = () => {
          question.close();
          yes();
        };
        question.showModal();
      },
    });
    player.open(fromPublished(entries), progress);
    return () => {
      player.destroy();
      journal.close();
      question.close();
    };
  }, [entries, english]);
  function close(id: string) {
    (document.getElementById(id) as HTMLDialogElement).close();
  }
  function returnHome(event: { preventDefault: () => void }) {
    // A direct /zh/world visit may have no language preference. A client
    // transition would retain the Chinese layout but request English copy.
    const preference = document.cookie
      .split("; ")
      .find((c) => c.startsWith(languageCookie + "="))
      ?.split("=")[1];
    if ((preference || "en") === (english ? "en" : "zh")) return;
    if (!preference && !english) document.cookie = languageCookie + "=zh; Path=/; SameSite=Lax";
    // Keep any explicit site preference, including when cookies are blocked.
    event.preventDefault();
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Only a full document load replaces the root LanguageProvider on a locale change.
    window.location.assign("/");
  }
  return (
    <>
      <section id="player" aria-label={t("星落湖故事", "Starfall Lake story")}>
        <canvas id="stage" role="img" aria-label={t("摆渡人的小船", "The ferryman’s skiff")} />
        <div className="story-bar">
          <Link href="/" prefetch={false} onNavigate={returnHome} className="wordmark">
            <i className="fire" />
            <em>{name}</em>
            <span>{t("星落湖", "Starfall Lake")}</span>
          </Link>
          <div className="tools">
            <Link href={english ? "/world" : "/zh/world"} prefetch={false} className="back-link">
              {t("自由探索", "Explore")}
            </Link>
            <button id="motion" aria-label={t("减少动态效果", "Reduce motion")} />
            <button id="journal" aria-label={t("旅途记录", "Journal")}>
              <NotebookText />
              <span>{t("旅途记录", "Journal")}</span>
            </button>
            <Link
              className="back-link"
              href="/"
              prefetch={false}
              onNavigate={returnHome}
              aria-label={t("回到首页", "Back home")}
            >
              <House />
              {t("首页", "Home")}
            </Link>
          </div>
        </div>
        <div className="place-tag" id="location" />
        <div className="dialogue" id="dialogue" aria-live="polite" />
        <div id="passage" role="status" hidden />
        <div id="unsaved" role="alert" hidden>
          {t(
            "无法保存，当前航程只在本页有效。",
            "Unable to save. This journey is available in this tab only.",
          )}
        </div>
      </section>
      <dialog id="logbook" aria-labelledby="log-title">
        <div className="dialog-head">
          <h2 id="log-title">{t("旅途记录", "Journal")}</h2>
          <button aria-label={t("关闭", "Close")} onClick={() => close("logbook")}>
            <X />
          </button>
        </div>
        <div className="body" id="pages" />
        <div className="foot">
          <button id="replay">
            <RotateCcw />
            {t("从头体验", "Start over")}
          </button>
          <button className="primary" onClick={() => close("logbook")}>
            {t("回到船上", "Back to boat")}
          </button>
        </div>
      </dialog>
      <dialog id="question" aria-labelledby="question-title">
        <div className="dialog-head">
          <h2 id="question-title">{t("确认重玩", "Start over?")}</h2>
        </div>
        <p id="confirm-text" className="body" />
        <div className="foot">
          <button onClick={() => close("question")}>{t("取消", "Cancel")}</button>
          <button id="confirm" className="primary">
            {t("确定", "Confirm")}
          </button>
        </div>
      </dialog>
    </>
  );
}
