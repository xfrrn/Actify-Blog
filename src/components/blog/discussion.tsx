"use client";
import { useEffect, useState } from "react";
type Comment = {
  id: number;
  parent: number | null;
  body: string;
  author: string;
};
export function Discussion({
  slug,
  locale,
  items,
}: {
  slug: string;
  locale: string;
  items: Comment[];
}) {
  const cn = locale === "zh",
    [reply, to] = useState<Comment>(),
    [status, say] = useState(""),
    [busy, lock] = useState(false),
    [voted, vote] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (document.visibilityState === "visible")
        void send(slug, locale, "read");
    }, 4000);
    const target = document.querySelector("#article-project");
    const click = () => void send(slug, locale, "project");
    target?.addEventListener("click", click);
    return () => {
      clearTimeout(timer);
      target?.removeEventListener("click", click);
    };
  }, [slug, locale]);
  const fail = cn ? "请求失败，请稍后重试" : "Try again later";
  return (
    <section className="mt-10 border-t pt-6">
      <button
        className="lake-button"
        disabled={voted}
        onClick={async () => {
          vote(true);
          if (!(await send(slug, locale, "helpful"))) {
            vote(false);
            say(fail);
          }
        }}
      >
        {voted ? "✓ " : "♡ "}
        {cn ? "这篇有帮助" : "Helpful"}
      </button>
      <h2 className="my-5 font-semibold">{cn ? "讨论" : "Discussion"}</h2>
      {items.map((c) => (
        <div
          key={c.id}
          className={"mb-4 break-words " + (c.parent ? "pl-6" : "")}
        >
          <b>{c.author}</b>
          <p className="whitespace-pre-wrap">{c.body}</p>
          <div className="flex gap-4 text-xs opacity-75">
            {!c.parent && (
              <button onClick={() => to(c)}>{cn ? "回复" : "Reply"}</button>
            )}
            <button
              onClick={async () =>
                say(
                  (await send(slug, locale, "report", { parent: c.id }))
                    ? cn
                      ? "已举报"
                      : "Reported"
                    : fail,
                )
              }
            >
              {cn ? "举报" : "Report"}
            </button>
          </div>
        </div>
      ))}
      {reply && (
        <button onClick={() => to(undefined)}>↩ {reply.author} ×</button>
      )}
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          lock(true);
          const ok = await send(slug, locale, "comment", {
            ...Object.fromEntries(new FormData(form)),
            parent: reply?.id,
          });
          if (ok) {
            form.reset();
            to(undefined);
          }
          say(
            ok
              ? cn
                ? "已提交，审核通过后显示"
                : "Submitted for moderation"
              : fail,
          );
          lock(false);
        }}
      >
        <input
          name="website"
          className="hidden"
          tabIndex={-1}
          autoComplete="off"
        />
        <input
          name="author"
          maxLength={60}
          required
          aria-label="Name"
          className="admin-input"
          placeholder={cn ? "昵称" : "Name"}
        />
        <textarea
          name="body"
          maxLength={1500}
          required
          aria-label="Comment"
          className="admin-input"
          placeholder={
            cn
              ? "写下你的想法，审核后公开"
              : "Comment · published after moderation"
          }
        />
        <button className="lake-button" disabled={busy}>
          {cn ? "提交评论" : "Submit"}
        </button>
        <p role="status">{status}</p>
      </form>
    </section>
  );
}
async function send(
  slug: string,
  locale: string,
  action: string,
  extra: object = {},
) {
  try {
    return (
      await fetch("/api/discussion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, locale, action, website: "", ...extra }),
        keepalive: true,
      })
    ).ok;
  } catch {
    return false;
  }
}
