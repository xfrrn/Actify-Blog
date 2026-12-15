"use client";
import { useEffect, useState } from "react";
import { EmailSignIn, notifyReader, watchReader } from "./email-signin";
import { useLanguage } from "@/components/layout/language-provider";
type Profile = {
  email: string;
  locale: string;
  topic: string;
  subscribed: boolean;
  saved: string[];
};
export async function readerAction(data: object) {
  const res = await fetch("/api/reader", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw Error("Failed");
}
export async function account(): Promise<{
  enabled: boolean;
  profile: Profile | null;
}> {
  const res = await fetch("/api/reader", { cache: "no-store" });
  if (!res.ok) throw Error("Unavailable");
  return res.json();
}
export function ReaderAccount() {
  const { locale } = useLanguage(),
    cn = locale === "zh";
  const [current, set] = useState<Awaited<ReturnType<typeof account>>>(),
    [message, say] = useState(""),
    [busy, lock] = useState(false),
    [link, reset] = useState<{ action: string; token: string }>();
  const failure = cn ? "操作失败，请检查链接有效期或稍后重试。" : "Check the link or try again later.";
  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    const action = params.has("unsubscribe") ? "unsubscribe" : "login",
      token = params.get(action);
    const handle = requestAnimationFrame(() => {
      if (token) {
        reset({ action, token });
        history.replaceState(null, "", location.pathname);
      }
      account()
        .then(set)
        .catch(() => say(failure));
    });
    return () => cancelAnimationFrame(handle);
  }, [failure]);
  useEffect(() => {
    return watchReader(
      () =>
        void account()
          .then(set)
          .catch(() => say(failure)),
    );
  }, [failure]);
  async function submit(input: object, notice: string) {
    lock(true);
    try {
      await readerAction(input);
      reset(undefined);
      set(await account());
      say(notice);
      notifyReader();
    } catch {
      say(failure);
    } finally {
      lock(false);
    }
  }
  const profile = current?.profile;
  return (
    <fieldset disabled={busy} className="space-y-4">
      <h1 className="font-semibold text-3xl">{cn ? "读者书架" : "Reading room"}</h1>
      {link ? (
        <button className="lake-button" onClick={() => submit(link, cn ? "已确认" : "Confirmed")}>
          {link.action === "login"
            ? cn
              ? "确认登录"
              : "Confirm sign in"
            : cn
              ? "确认退订"
              : "Unsubscribe"}
        </button>
      ) : !current ? (
        "…"
      ) : profile ? (
        <>
          <div className="reader-access">
            <div className="reader-account-actions">
              <strong>{profile.email}</strong>
              <button
                type="button"
                className="underline"
                onClick={() => void submit({ action: "logout" }, cn ? "已退出" : "Signed out")}
              >
                {cn ? "退出登录" : "Sign out"}
              </button>
            </div>
            <a className="block mt-3 underline" href={cn ? "/zh/world" : "/world"}>
              {cn
                ? "进入星落湖 · 打开旅志查看回信"
                : "Enter Starfall Lake · Check your journal for replies"}{" "}
              ↗
            </a>
          </div>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              void submit(
                {
                  action: "subscribe",
                  locale: form.get("lang"),
                  topic: form.get("topic"),
                  enabled: form.has("subscribe"),
                },
                cn ? "订阅偏好已更新" : "Preferences saved",
              );
            }}
          >
            <p>
              {cn
                ? "登录后收藏保存在账户中，访客收藏仍留在本机。"
                : "Signed-in bookmarks sync separately from guest bookmarks."}
            </p>
            <label>
              <input type="checkbox" name="subscribe" defaultChecked={profile.subscribed} />{" "}
              {cn ? "订阅每周文章摘要" : "Subscribe to weekly posts"}
            </label>
            <select className="admin-input" name="lang" defaultValue={profile.locale}>
              <option value="en">English</option>
              <option value="zh">中文</option>
            </select>
            <input
              className="admin-input"
              name="topic"
              defaultValue={profile.topic}
              maxLength={100}
              placeholder={cn ? "分类或标签，留空接收全部" : "Category or tag, blank for all"}
            />
            <button className="lake-button">{cn ? "确认订阅偏好" : "Save preferences"}</button>
          </form>
          {profile.saved.map((slug) => (
            <a className="block underline" key={slug} href={"/blog/" + slug}>
              {slug}
            </a>
          ))}
        </>
      ) : current.enabled ? (
        <div className="reader-access">
          <EmailSignIn
            cn={cn}
            done={() =>
              void account()
                .then((v) => {
                  set(v);
                  say(cn ? "已登录" : "Signed in");
                })
                .catch(() => say(failure))
            }
          />
        </div>
      ) : (
        <p>
          {cn
            ? "本站暂未开放邮箱登录与周报，仍可使用本机收藏与 RSS。"
            : "Email sign-in and newsletters are disabled. Local bookmarks and RSS remain available."}
        </p>
      )}
      <a className="block underline" href={"/rss.xml?lang=" + locale}>
        RSS
      </a>
      <p role="status">{message}</p>
    </fieldset>
  );
}
