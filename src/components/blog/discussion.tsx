"use client";
import { ReaderActions } from "@/components/lake/discover";
import { CopyPage } from "./reader-tools";
import { Portrait } from "./portrait";
import { ReaderEntry } from "@/components/lake/reader-account";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  BadgeCheck,
  CornerDownRight,
  Flag,
  Heart,
  MessageCircle,
  Reply,
  Send,
  X,
} from "lucide-react";
import type {
  DiscussionTarget,
  DiscussionPage,
  EventType,
  Message,
  Thread,
} from "@/lib/discussion";

async function send(
  target: DiscussionTarget,
  action: EventType,
  extra: object = {},
) {
  try {
    const r = await fetch("/api/discussion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...target, action, website: "", ...extra }),
      keepalive: true,
      signal: AbortSignal.timeout(16000),
    });
    return r.status;
  } catch {
    return 0;
  }
}
async function load<T>(
  target: DiscussionTarget,
  query: Record<string, string>,
): Promise<T> {
  const r = await fetch(
    "/api/discussion?" + new URLSearchParams({ ...target, ...query }),
    {
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!r.ok) throw Error();
  return r.json();
}
const cacheKey = (t: DiscussionTarget) => [t.kind, t.slug, t.locale].join(":");

function Compose({
  target,
  reply,
  close,
}: {
  target: DiscussionTarget;
  reply?: Message;
  close?: () => void;
}) {
  const zh = target.locale === "zh";
  const [text, setText] = useState(""),
    [name, setName] = useState(""),
    [status, say] = useState(""),
    [busy, lock] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const key = "lake:comment:" + cacheKey(target) + ":" + (reply?.id || 0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        setText(sessionStorage.getItem(key) || "");
        setName(sessionStorage.getItem("lake:nickname") || "");
      } catch {}
      if (reply) field.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [key, reply]);
  return (
    <form
      className="talk-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !text.trim() || !name.trim()) return;
        const data = new FormData(e.currentTarget);
        lock(true);
        say("");
        const result = await send(target, "comment", {
          author: name,
          body: text,
          website: data.get("website"),
          parent: reply?.id,
        });
        lock(false);
        if (result === 200) {
          setText("");
          try {
            sessionStorage.removeItem(key);
            sessionStorage.setItem("lake:nickname", name.trim());
          } catch {}
          say(zh ? "已提交，审核通过后公开。" : "Submitted for review.");
        } else if (result === 429)
          say(
            zh
              ? "操作太频繁，请稍后再试。"
              : "Please wait before trying again.",
          );
        else if (result === 409 || result === 404)
          say(
            zh
              ? "内容已变化，请刷新后重试。"
              : "The discussion changed. Refresh and try again.",
          );
        else
          say(
            zh
              ? "提交失败，已保留填写的内容。"
              : "Could not send. Your draft is still here.",
          );
      }}
    >
      {reply && (
        <div className="talk-to">
          <CornerDownRight size={15} />
          {zh ? "回复 " : "Reply to "}
          {reply.author}
          <button
            type="button"
            onClick={close}
            aria-label={zh ? "取消回复" : "Cancel reply"}
          >
            <X size={15} />
          </button>
        </div>
      )}
      <input name="website" hidden tabIndex={-1} autoComplete="off" />
      <textarea
        ref={field}
        id={reply ? undefined : "comment-body"}
        name="body"
        required
        disabled={busy}
        maxLength={1500}
        rows={reply ? 2 : 3}
        value={text}
        aria-label={zh ? "评论内容" : "Comment"}
        placeholder={
          zh
            ? reply
              ? "写下你的回复…"
              : "读到这里，你有什么想法？"
            : reply
              ? "Write a reply…"
              : "What are your thoughts?"
        }
        onChange={(e) => {
          setText(e.target.value);
          say("");
          try {
            sessionStorage.setItem(key, e.target.value);
          } catch {}
        }}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            (e.ctrlKey || e.metaKey) &&
            !e.nativeEvent.isComposing
          )
            e.currentTarget.form?.requestSubmit();
        }}
      />
      <div className="talk-controls">
        <input
          name="author"
          autoComplete="nickname"
          maxLength={60}
          aria-label={zh ? "昵称" : "Name"}
          placeholder={zh ? "你的昵称" : "Your name"}
          required
          disabled={busy}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <small>{text.length} / 1500</small>
        <button
          className="talk-send"
          disabled={busy || !name.trim() || !text.trim()}
        >
          <Send size={15} />
          {busy
            ? zh
              ? "提交中…"
              : "Sending…"
            : reply
              ? zh
                ? "提交回复"
                : "Reply"
              : zh
                ? "提交评论"
                : "Post"}
        </button>
      </div>
      <p role="status" className={status ? "talk-status" : ""}>
        {status}
      </p>
    </form>
  );
}

function Entry({
  item,
  target,
  onReply,
  onReport,
}: {
  item: Message;
  target: DiscussionTarget;
  onReply?: () => void;
  onReport: () => void;
}) {
  const zh = target.locale === "zh",
    [confirm, setConfirm] = useState(false),
    [busy, lock] = useState(false),
    [failed, fail] = useState(false);
  const date = new Date(Date.parse(item.at) + 28800000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
  return (
    <div className="talk-entry" id={"comment-" + item.id}>
      <Portrait author={item.author} owner={item.owner} />
      <div>
        <div className="talk-meta">
          <strong>{item.author}</strong>
          {item.owner && (
            <span>
              <BadgeCheck size={14} />
              {zh ? "站长" : "Owner"}
            </span>
          )}
          <time dateTime={item.at}>{date}</time>
        </div>
        <p>{item.body}</p>
        <div className="talk-actions">
          {onReply && (
            <button onClick={onReply}>
              <Reply size={14} />
              {zh ? "回复" : "Reply"}
            </button>
          )}
          {!confirm ? (
            <button onClick={() => setConfirm(true)}>
              <Flag size={12} />
              {zh ? "举报" : "Report"}
            </button>
          ) : (
            <>
              <button
                disabled={busy}
                onClick={async () => {
                  lock(true);
                  if (
                    (await send(target, "report", { parent: item.id })) === 200
                  )
                    onReport();
                  else {
                    fail(true);
                    lock(false);
                  }
                }}
              >
                {zh ? "确认举报" : "Confirm report"}
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  setConfirm(false);
                  fail(false);
                }}
              >
                {zh ? "取消" : "Cancel"}
              </button>
            </>
          )}
          {failed && (
            <span role="status">
              {zh ? "暂时无法举报，请稍后再试" : "Please try later"}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReadingActions({
  target,
  helpful,
}: {
  target: DiscussionTarget;
  helpful: number;
}) {
  const { kind, slug, locale } = target;
  const zh = locale === "zh";
  const [voted, vote] = useState(false);
  const [added, add] = useState(0);
  const [error, say] = useState("");
  const voteKey = "lake:helpful:" + kind + ":" + slug;
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        vote(localStorage.getItem(voteKey) === "1");
      } catch {}
    });
    return () => cancelAnimationFrame(frame);
  }, [voteKey]);

  return (
    <>
      <div
        className="read-actions"
        role="group"
        aria-label={zh ? "内容互动" : "Actions"}
        data-project={kind === "projects" || undefined}
      >
        <div className="talk-strip">
          <button
            aria-pressed={voted}
            disabled={voted}
            onClick={async () => {
              say("");
              vote(true);
              if ((await send(target, "helpful")) === 200) {
                add(1);
                try {
                  localStorage.setItem(voteKey, "1");
                } catch {}
              } else {
                vote(false);
                say(
                  zh
                    ? "请求失败，请稍后再试。"
                    : "Could not load. Please try again.",
                );
              }
            }}
          >
            <Heart size={17} fill={voted ? "currentColor" : "none"} />
            <span>
              {zh ? (voted ? "已喜欢" : "喜欢") : voted ? "Liked" : "Like"}{" "}
              <b>{helpful + added}</b>
            </span>
          </button>

          <a className="read-comment" href="#comment-body">
            <MessageCircle size={17} />
            <span>{zh ? "写评论" : "Comment"}</span>
          </a>
        </div>
        <div className="read-commands">
          {kind !== "projects" && <ReaderActions slug={slug} />}
          <CopyPage zh={zh} />
        </div>
      </div>
      {error && (
        <p className="talk-status" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

export function Discussion({
  target,
  page,
}: {
  target: DiscussionTarget;
  page: DiscussionPage;
}) {
  const { kind, slug, locale } = target,
    zh = locale === "zh";
  const [threads, update] = useState(page.threads),
    [more, showMore] = useState(page.more);
  const [reply, respond] = useState<number>();
  const [status, say] = useState(""),
    [busy, setBusy] = useState<number>();
  const router = useRouter();
  useEffect(() => {
    const t = { kind, slug, locale };

    const timer = setTimeout(() => {
      if (document.visibilityState === "visible") void send(t, "read");
    }, 4000);
    const link = document.querySelector("#article-project");
    const click = () => void send(t, "project");
    link?.addEventListener("click", click);
    return () => {
      clearTimeout(timer);
      link?.removeEventListener("click", click);
    };
  }, [kind, slug, locale]);

  const fail = zh
    ? "请求失败，请稍后再试。"
    : "Could not load. Please try again.";
  async function next(thread?: Thread) {
    if (busy !== undefined) return;
    setBusy(thread?.id ?? 0);
    say("");
    try {
      if (thread) {
        const r = await load<Pick<Thread, "replies" | "more">>(target, {
          parent: String(thread.id),
          after: String(thread.replies.at(-1)?.id),
        });
        update((list) =>
          list.map((t) =>
            t.id === thread.id
              ? { ...t, replies: [...t.replies, ...r.replies], more: r.more }
              : t,
          ),
        );
      } else {
        const r = await load<DiscussionPage>(target, {
          before: String(threads.at(-1)?.id),
        });
        update((list) => [...list, ...r.threads]);
        showMore(r.more);
      }
    } catch {
      say(fail);
    } finally {
      setBusy(undefined);
    }
  }
  function reported(id: number) {
    update((list) =>
      list
        .filter((t) => t.id !== id)
        .map((t) => ({ ...t, replies: t.replies.filter((c) => c.id !== id) })),
    );
    say(zh ? "已提交举报，评论进入复审。" : "Reported and sent for review.");
    router.refresh();
  }
  return (
    <section className="talk" id="comments" aria-labelledby="talk-heading">
      <div className="talk-heading">
        <h2 id="talk-heading">
          <MessageCircle size={21} />
          {zh ? "评论" : "Comments"} <span>{page.total}</span>
        </h2>
        <ReaderEntry mode="comment" />
      </div>
      <small className="talk-hint">
        {zh ? "可用昵称留言，审核后公开" : "Guest comments welcome · Moderated"}
      </small>
      <Compose target={target} />
      <p role="status" className={status ? "talk-status" : ""}>
        {status}
      </p>
      {threads.map((t) => (
        <div className="talk-thread" key={t.id}>
          <Entry
            item={t}
            target={target}
            onReply={() => respond(reply === t.id ? undefined : t.id)}
            onReport={() => reported(t.id)}
          />
          {reply === t.id && (
            <Compose
              target={target}
              reply={t}
              close={() => respond(undefined)}
            />
          )}
          {!!t.replies.length && (
            <div className="talk-replies">
              {t.replies.map((c) => (
                <Entry
                  item={c}
                  key={c.id}
                  target={target}
                  onReport={() => reported(c.id)}
                />
              ))}
              {t.more && (
                <button
                  className="talk-load"
                  disabled={busy !== undefined}
                  onClick={() => next(t)}
                >
                  {busy === t.id ? "…" : zh ? "更多回复" : "More replies"}
                </button>
              )}
            </div>
          )}
        </div>
      ))}
      {more && (
        <button
          className="talk-load"
          disabled={busy !== undefined}
          onClick={() => next()}
        >
          {busy === 0 ? "…" : zh ? "加载更多评论" : "More comments"}
        </button>
      )}
      <div className="talk-end">
        <a href="#reading-top">
          {zh ? "回到顶部" : "Back to top"}
          <ArrowUp size={15} />
        </a>
      </div>
    </section>
  );
}
