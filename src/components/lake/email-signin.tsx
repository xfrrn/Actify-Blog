"use client";

import { useEffect, useState } from "react";
import { Mail, ArrowRight } from "lucide-react";
import "./email-signin.css";

let source: string | undefined;
const tabId = () => (source ??= crypto.randomUUID());
export function watchReader(change: () => void) {
  const resume = (event: PageTransitionEvent) => {
    if (event.persisted) change();
  };
  window.addEventListener("pageshow", resume);
  const channel =
    typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("actify-reader-state") : null;
  if (channel)
    channel.onmessage = (event) => {
      if (event.data !== tabId()) change();
    };
  return () => {
    window.removeEventListener("pageshow", resume);
    channel?.close();
  };
}
export function notifyReader() {
  window.dispatchEvent(new Event("reader-change"));
  if (typeof BroadcastChannel !== "undefined") {
    const out = new BroadcastChannel("actify-reader-state");
    out.postMessage(tabId());
    out.close();
  }
}
export async function signOut() {
  const r = await fetch("/api/reader", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "logout" }),
  });
  if (!r.ok) throw Error("Sign out failed");
  notifyReader();
}

export type MailStep = { email: string; sentAt: number };
function remaining(step?: MailStep) {
  return step ? Math.max(0, Math.ceil((step.sentAt + 60000 - Date.now()) / 1000)) : 0;
}

export function EmailSignIn({
  cn,
  done,
  resume,
  remember,
  focusEmail,
}: {
  cn: boolean;
  done: () => void;
  resume?: MailStep;
  remember?: (step?: MailStep) => void;
  focusEmail?: boolean;
}) {
  const [draft, address] = useState(""),
    [code, digits] = useState(""),
    [local, setLocal] = useState<MailStep>();
  const sent = remember ? resume : local;
  const step = remember ?? setLocal;
  const email = sent?.email ?? draft;
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [seconds, tick] = useState(() => remaining(sent));
  const t = (zh: string, en: string) => (cn ? zh : en);
  useEffect(() => {
    if (!sent) return;
    const handle = setInterval(() => {
      const left = remaining(sent);
      tick(left);
      if (!left) clearInterval(handle);
    }, 1000);
    return () => clearInterval(handle);
  }, [sent]);
  async function submit(verify: boolean) {
    if (busy) return;
    const target = email.trim().toLowerCase();
    wait(true);
    warn("");
    try {
      const res = await fetch("/api/reader", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          verify
            ? { action: "verify", email: target, code }
            : { action: "code", email: target, locale: cn ? "zh" : "en" },
        ),
        signal: AbortSignal.timeout(32000),
      });
      if (!res.ok) {
        if (res.status === 429) {
          const seconds = Number(res.headers.get("retry-after")) || 60;
          warn(
            t(
              "操作频繁，请约 " + Math.ceil(seconds / 60) + " 分钟后再试。",
              "Try again in about " + Math.ceil(seconds / 60) + " min.",
            ),
          );
        } else if (res.status === 400)
          warn(
            verify
              ? t(
                  "验证码不正确或已失效，请用申请验证码的浏览器重试。",
                  "Invalid or expired code. Use the browser that requested it.",
                )
              : t("请检查邮箱格式。", "Check your email address."),
          );
        else if (res.status === 503)
          warn(t("暂时无法发送验证码，请稍后再试。", "Email sign-in is currently unavailable."));
        else throw Error();
        return;
      }
      if (verify) {
        step(undefined);
        notifyReader();
        digits("");
        done();
      } else {
        address(target);
        step({ email: target, sentAt: Date.now() });
        tick(60);
        digits("");
      }
    } catch {
      warn(t("网络连接中断，请稍后重试。", "Connection interrupted. Please retry."));
    } finally {
      wait(false);
    }
  }
  return (
    <form
      className="reader-signin"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(!!sent);
      }}
    >
      <div className="reader-label">
        <Mail size={18} />
        <strong>
          {sent ? t("查收验证码", "Check your email") : t("邮箱登录 / 注册", "Sign in or register")}
        </strong>
      </div>
      <p>
        {sent
          ? t(
              "验证码已发往 " + email + "，10 分钟内有效。",
              "Code sent to " + email + ". It expires in 10 minutes.",
            )
          : t(
              "第一次验证会自动注册。已有账号直接登录，不会自动订阅周报。",
              "First time? Verification creates an account. Existing readers sign in. No automatic newsletter.",
            )}
      </p>
      <fieldset disabled={busy}>
        {!sent ? (
          <label>
            {t("邮箱地址", "Email address")}
            <input
              name="email"
              type="email"
              autoFocus={focusEmail}
              autoComplete="email"
              spellCheck={false}
              required
              value={email}
              placeholder="name@example.com"
              maxLength={254}
              onChange={(e) => address(e.target.value)}
            />
          </label>
        ) : (
          <label>
            {t("六位验证码", "Six-digit code")}
            <input
              key="otp"
              className="reader-otp"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="······"
              value={code}
              onChange={(e) => digits(e.target.value.replace(/[^0-9]/g, ""))}
              required
            />
          </label>
        )}
        {error && <span role="alert">{error}</span>}
        <button type="submit" className="reader-submit" disabled={sent && code.length !== 6}>
          {busy
            ? t("处理中…", "Please wait…")
            : sent
              ? t("验证并登录", "Verify and sign in")
              : t("发送验证码", "Send code")}
          <ArrowRight size={16} />
        </button>
        {sent && (
          <div className="reader-row">
            <button
              type="button"
              onClick={() => {
                address(email);
                step(undefined);
                warn("");
                digits("");
              }}
            >
              {t("更换邮箱", "Change email")}
            </button>
            <button type="button" disabled={seconds > 0} onClick={() => void submit(false)}>
              {t("重新发送", "Resend")}
              {seconds > 0 && " · " + seconds + "s"}
            </button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
