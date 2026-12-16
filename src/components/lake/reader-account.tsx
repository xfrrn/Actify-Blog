"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  ChevronRight,
  LogOut,
  Rss,
  Sailboat,
  ShieldCheck,
  Settings2,
  UserRound,
  UserRoundCheck,
} from "lucide-react";
import { useLanguage } from "@/components/layout/language-provider";
import { EmailSignIn } from "./email-signin";
import { readerAction, useReader } from "./reader-session";
import "./reader-entry.css";

export function ReaderEntry({
  mode,
  close,
}: {
  mode: "nav" | "map" | "comment";
  close?: () => void;
}) {
  const { current, preview, open } = useReader();
  const cn = useLanguage().locale === "zh";
  const signed = !!current?.profile;
  const onAccountPage = usePathname().endsWith("/reader");
  const label = signed
    ? cn
      ? "我的账号"
      : "My account"
    : cn
      ? "登录 / 注册"
      : "Sign in / Register";
  const Icon = signed ? UserRoundCheck : UserRound;
  return (
    <button
      type="button"
      className={"reader-entry reader-entry-" + mode}
      disabled={preview}
      data-signed={signed}
      data-lang={cn ? "zh" : "en"}
      aria-label={label}
      aria-haspopup={onAccountPage ? undefined : "dialog"}
      onClick={() => {
        if (!onAccountPage) return open("reader");
        // The dedicated page already has the form. Keep its current OTP step.
        close?.();
        const room = document.getElementById("reader-room");
        const target = room?.querySelector<HTMLElement>(
          ".reader-signin input, .reader-links button, .reader-retry button, .reader-primary",
        );
        if (target) target.focus();
        else room?.scrollIntoView({ block: "nearest" });
      }}
    >
      <Icon size={mode === "comment" ? 15 : 17} aria-hidden="true" />
      <span>{label}</span>
      {mode === "nav" && (
        <span aria-hidden="true" className="reader-short">
          {signed ? (cn ? "账号" : "Me") : cn ? "登录" : "Sign in"}
        </span>
      )}
      {mode === "map" && <ChevronRight size={17} aria-hidden="true" />}
    </button>
  );
}

export function ReaderAccount({
  art,
  close,
  onVerified,
}: {
  art: ReactNode;
  close?: () => void;
  onVerified?: () => void;
}) {
  const { locale } = useLanguage(),
    cn = locale === "zh";
  const { current, failed, sync, open, mail, remember } = useReader();
  const [message, say] = useState(""),
    [busy, lock] = useState(false),
    [link, reset] = useState<{ action: string; token: string }>();
  const profile = current?.profile;
  const t = (zh: string, en: string) => (cn ? zh : en);
  useEffect(() => {
    if (close) return;
    const params = new URLSearchParams(location.hash.slice(1));
    const action = params.has("unsubscribe") ? "unsubscribe" : "login",
      token = params.get(action);
    if (!token) return;
    const handle = requestAnimationFrame(() => {
      reset({ action, token });
      history.replaceState(history.state, "", location.pathname);
    });
    return () => cancelAnimationFrame(handle);
  }, [close]);
  async function submit(input: object, notice: string) {
    if (busy) return;
    lock(true);
    say("");
    try {
      await readerAction(input);
      reset(undefined);
      say(notice);
    } catch {
      say(t("操作失败，请检查链接有效期或稍后重试。", "Check the link or try again later."));
    } finally {
      lock(false);
    }
  }
  return (
    <fieldset className="reader-card" disabled={busy}>
      <div className="reader-welcome">
        <div>
          {!close && <h1>{t("读者账号", "Reader account")}</h1>}
          {profile ? (
            <div className="reader-account-actions">
              <strong>{profile.email}</strong>
              <button
                type="button"
                onClick={() => void submit({ action: "logout" }, t("已退出", "Signed out"))}
              >
                <LogOut size={14} />
                {t("退出登录", "Sign out")}
              </button>
            </div>
          ) : (
            <p>
              {t(
                "登录后可跨设备同步收藏，还能去星落湖投递漂流瓶、查收回信。",
                "Keep your bookmarks across devices and exchange messages in bottles at Starfall Lake.",
              )}
            </p>
          )}
        </div>
        {art}
      </div>
      {link ? (
        <button
          className="reader-primary"
          onClick={() => void submit(link, t("已确认", "Confirmed"))}
        >
          {link.action === "login"
            ? t("确认登录", "Confirm sign in")
            : t("确认退订", "Unsubscribe")}
        </button>
      ) : failed ? (
        <div className="reader-retry" role="alert">
          {t("暂时无法读取账号。", "Couldn’t load your account.")}
          <button type="button" onClick={sync}>
            {t("重试", "Retry")}
          </button>
        </div>
      ) : !current ? (
        <p role="status">{t("正在读取账号…", "Loading your account…")}</p>
      ) : profile ? (
        <>
          <div className="reader-links">
            {profile.studio && (
              <Link href="/admin" onClick={close} prefetch={false}>
                <ShieldCheck size={17} />
                {t("进入管理后台", "Open Studio")}
                <ChevronRight size={17} />
              </Link>
            )}
            <button type="button" onClick={() => open("saved")}>
              <Bookmark size={17} />
              {t("我的书架", "My bookmarks")}
              <ChevronRight size={17} />
            </button>
            <Link href={cn ? "/zh/world" : "/world"} onClick={close} prefetch={false}>
              <Sailboat size={17} />
              {t("星落湖 · 去旅志查收回信", "Starfall Lake · Read replies")}
              <ChevronRight size={17} />
            </Link>
            {close && (
              <Link href={cn ? "/zh/reader" : "/reader"} onClick={close} prefetch={false}>
                <Settings2 size={17} />
                {t("账号与订阅设置", "Account and newsletter")}
                <ChevronRight size={17} />
              </Link>
            )}
          </div>
          {!close && (
            <form
              className="reader-options"
              key={JSON.stringify([profile.id, profile.locale, profile.subscribed, profile.topic])}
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
                  t("订阅偏好已更新", "Preferences saved"),
                );
              }}
            >
              <label>
                <input type="checkbox" name="subscribe" defaultChecked={profile.subscribed} />
                {t("订阅每周文章摘要", "Subscribe to weekly posts")}
              </label>
              <div>
                <label>
                  {t("语言", "Language")}
                  <select name="lang" defaultValue={profile.locale}>
                    <option value="en">English</option>
                    <option value="zh">中文</option>
                  </select>
                </label>
                <label>
                  {t("分类或标签", "Category or tag")}
                  <input
                    name="topic"
                    defaultValue={profile.topic}
                    maxLength={100}
                    placeholder={t("留空接收全部", "Blank for all posts")}
                  />
                </label>
              </div>
              <button className="reader-primary">
                {t("确认订阅偏好", "Save preferences")}
                <ArrowRight size={16} />
              </button>
            </form>
          )}
        </>
      ) : current.enabled ? (
        <div className="reader-access">
          <EmailSignIn
            cn={cn}
            resume={mail}
            remember={remember}
            focusEmail={!!close}
            done={onVerified ?? (() => say(t("已登录", "Signed in")))}
          />
        </div>
      ) : (
        <p>
          {t(
            "邮箱登录暂未开放。你仍可阅读、用昵称评论、在本机收藏或订阅 RSS。",
            "Email sign-in is currently disabled. You can still read, comment by nickname, save locally or follow via RSS.",
          )}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <div className="reader-foot">
        {profile ? (
          <span>{t("访客收藏仅保存在原设备。", "Guest bookmarks stay on this device.")}</span>
        ) : (
          <button type="button" onClick={() => open("saved")}>
            <Bookmark size={14} />
            {t("本机收藏", "Local bookmarks")}
          </button>
        )}
        <a href={"/rss.xml?lang=" + locale}>
          <Rss size={14} />
          RSS
        </a>
      </div>
    </fieldset>
  );
}
