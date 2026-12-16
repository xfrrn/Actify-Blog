"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { Mail, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUnsavedChanges } from "./shell";
import { adminApi, jsonBody, message } from "./api";
import type { MailSettings } from "@/lib/reader-mail";

export function ReaderMailSettings({ initial }: { initial: MailSettings }) {
  const [saved, set] = useState(initial),
    [sender, address] = useState(initial.sender),
    [secret, code] = useState("");
  const [enabled, enable] = useState(initial.enabled),
    [busy, wait] = useState(false),
    [confirm, ask] = useState(false);
  const [info, say] = useState(""),
    [error, warn] = useState("");
  const local = saved.mode === "local",
    editable = saved.mode === "qq";
  const dirty = sender !== saved.sender || !!secret || enabled !== saved.enabled;
  const { setDirty } = useUnsavedChanges();
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [setDirty, dirty]);
  const help = {
    environment: "当前由服务端 SMTP 环境变量提供邮件服务。",
    disabled: "服务器已停用邮件。请先取消服务器的停用设置。",
    local: "隔离试玩模式，只向本机测试收件箱发送验证码。请勿在这里输入真实凭据。",
    offline: "启用真实发信需要 HTTPS 网站地址。",
    qq: "",
  }[saved.mode];
  async function submit(action: "save" | "clear" | "verify") {
    if (busy) return;
    wait(true);
    say("");
    warn("");
    try {
      const result = await adminApi<MailSettings | { verified: true }>(
        "reader-mail",
        jsonBody(
          {
            action,
            version: saved.version,
            ...(action === "save" ? { sender, secret, enabled } : {}),
          },
          "POST",
        ),
      );
      if ("verified" in result) {
        say("已通过 QQ SMTP 身份验证，未发送邮件。");
        return;
      }
      set(result);
      address(result.sender);
      code("");
      enable(result.enabled);
      ask(false);
      say(
        action === "clear"
          ? "授权码与发件地址已清除。"
          : result.enabled
            ? "已保存，邮箱验证码登录已启用。"
            : "已保存，邮件发送处于关闭状态。",
      );
    } catch (e) {
      warn(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="admin-page">
      <header className="studio-head">
        <h1 className="admin-title">读者登录与邮件</h1>
        <Link className="inline-flex gap-1 items-center" href="/admin/settings">
          <ArrowLeft size={15} />
          网站设置
        </Link>
      </header>
      <div className="desk">
        <section className="sheet max-w-2xl mx-auto space-y-5">
          <h2 className="flex gap-2 items-center">
            <Mail size={20} />
            QQ 邮箱发信{" "}
            <small className="ml-auto text-sm">
              {local ? "本机代收" : saved.enabled ? "已开启" : "未开启"}
            </small>
          </h2>
          <p className="text-muted-foreground text-sm">
            读者可以用任意常用邮箱接收验证码。首次验证后自动注册，读者书架、云存档和漂流瓶共用账号。登录不会自动订阅周报。
          </p>
          {help && (
            <p role="status" className="rounded-lg border p-3">
              {help}
            </p>
          )}
          <div className="rounded-xl border p-4 space-y-2 text-sm">
            <strong>smtp.qq.com · 465 · TLS</strong>
            <p>
              在个人 QQ 邮箱的账号与安全设置中开启 SMTP，生成客户端授权码。这里只填授权码，请勿输入
              QQ 登录密码。
            </p>
            <p>
              可以先关闭发信保存配置，再点「验证连接」。验证会连接 QQ
              邮箱，不发送邮件。确认后勾选启用并再次保存。
            </p>
          </div>
          {editable && !saved.vault && <p role="alert">服务端缺少加密密钥，暂时无法保存授权码。</p>}
          {saved.stored && !saved.usable && <p role="alert">原授权码无法解密，请重新填写。</p>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit("save");
            }}
            autoComplete="off"
          >
            <fieldset className="space-y-4" disabled={!editable || busy}>
              <label className="block">
                发件邮箱
                <input
                  className="admin-input mt-2 w-full"
                  type="email"
                  autoComplete="off"
                  placeholder="你的邮箱@qq.com"
                  required
                  maxLength={254}
                  value={sender}
                  onChange={(e) => address(e.target.value)}
                />
              </label>
              <label className="block">
                SMTP 授权码
                <input
                  className="admin-input mt-2 w-full"
                  type="password"
                  autoComplete="new-password"
                  value={secret}
                  maxLength={128}
                  required={!saved.stored || sender !== saved.sender}
                  placeholder={
                    saved.stored && sender === saved.sender
                      ? "已加密保存，留空保留"
                      : "输入客户端授权码"
                  }
                  onChange={(e) => code(e.target.value)}
                />
              </label>
              <label className="flex gap-2 items-center">
                <input
                  type="checkbox"
                  disabled={saved.ownerBound}
                  checked={enabled}
                  onChange={(e) => enable(e.target.checked)}
                />
                {saved.ownerBound ? "管理员依赖邮箱登录，发信需保持开启" : "启用邮箱登录与发信"}
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={!dirty || !saved.vault}>
                  保存邮件设置
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={dirty || !saved.usable}
                  onClick={() => void submit("verify")}
                >
                  验证连接
                </Button>
                {saved.stored && !saved.ownerBound && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={dirty}
                    onClick={() => ask(!confirm)}
                  >
                    {confirm ? "取消" : "清除配置"}
                  </Button>
                )}
              </div>
              {confirm && !dirty && (
                <Button type="button" variant="outline" onClick={() => void submit("clear")}>
                  确认停用并清除发件邮箱与授权码
                </Button>
              )}
            </fieldset>
          </form>
          {info && <p role="status">{info}</p>}
          {error && <p role="alert">{error}</p>}
          <div className="flex flex-wrap gap-5 text-sm underline">
            <a href="/zh/reader" target="_blank" rel="noreferrer">
              读者登录 ↗
            </a>
            <Link href="/admin/lake/bottles">漂流瓶管理</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
