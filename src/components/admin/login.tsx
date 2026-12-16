"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminApi, jsonBody, message } from "./api";

export function LoginForm({
  bound,
  passwordRequired,
}: {
  bound: boolean;
  passwordRequired: boolean;
}) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      if (bound) {
        const address = email || String(form.get("email")).trim();
        const action = { purpose: "login", email: address };
        if (!email) {
          await adminApi(
            "access/start",
            jsonBody(
              { action, password: form.get("password") ?? undefined },
              "POST",
            ),
          );
          setEmail(address);
          return;
        }
        await adminApi(
          "access/verify",
          jsonBody({ action, code: form.get("code") }, "POST"),
        );
        window.location.replace("/admin");
        return;
      }
      await adminApi(
        "login",
        jsonBody(
          { username: form.get("username"), password: form.get("password") },
          "POST",
        ),
      );
      router.push("/admin");
      router.refresh();
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="cabin-login-card">
      <h1 className="text-[28px] font-semibold tracking-tight">
        欢迎回到湖畔小屋
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        {bound
          ? email
            ? "如果与管理员账号匹配，验证码将发送到对应的邮箱。5 分钟内有效。"
            : passwordRequired
              ? "使用管理员邮箱和后台密码，再通过邮箱验证码确认。"
              : "用已绑定的邮箱登录工作室。"
          : "写下新的记录，整理作品，看看读者的反馈。"}
      </p>
      <form onSubmit={submit} className="mt-7 space-y-5">
        {bound ? (
          <>
            <label className="admin-field">
              管理员邮箱或 QQ 号
              <input
                name="email"
                required
                readOnly={!!email}
                autoComplete="username"
                autoCapitalize="none"
                placeholder="QQ 号或邮箱地址"
                maxLength={254}
                className="admin-input mt-2"
              />
            </label>
            {passwordRequired && !email && (
              <label className="admin-field">
                管理密码
                <input
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  maxLength={256}
                  className="admin-input mt-2"
                />
              </label>
            )}
            {email && (
              <label className="admin-field">
                管理员验证码
                <input
                  name="code"
                  required
                  autoFocus
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{8}"
                  maxLength={8}
                  className="admin-input mt-2"
                />
              </label>
            )}
          </>
        ) : (
          <>
            <label className="admin-field">
              管理账号
              <input
                name="username"
                required
                maxLength={128}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                className="admin-input mt-2"
              />
            </label>
            <label className="admin-field">
              管理密码
              <input
                name="password"
                type="password"
                required
                maxLength={256}
                autoComplete="current-password"
                className="admin-input mt-2"
              />
            </label>
          </>
        )}
        <Button type="submit" className="h-11 w-full gap-2" disabled={busy}>
          {busy ? "处理中…" : bound && !email ? "发送验证码" : "进入后台"}
          <ArrowRight className="size-4" />
        </Button>
        {email && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setEmail("");
              setError("");
            }}
            className="admin-muted underline"
          >
            更换账号或重新获取
          </button>
        )}
        {error && (
          <p role="alert" className="text-sm leading-relaxed text-destructive">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
