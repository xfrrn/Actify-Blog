"use client";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ShieldCheck, Users, KeyRound, Search, Mail, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UsersPage } from "@/lib/studio-owner";
import { adminApi, jsonBody, message } from "./api";
import { Pagination } from "./content-list";

type Member = UsersPage["items"][number];
type Intent = { purpose: "bind"; user: Member };
const post = <T,>(path: string, data: unknown) =>
  adminApi<T>(path, jsonBody(data, "POST"));
const date = (value: string | number) =>
  new Date(value).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" });

export function UserDesk({ initial }: { initial: UsersPage }) {
  const [data, set] = useState(initial);
  const [filter, select] = useState("all"),
    [q, search] = useState(""),
    [page, turn] = useState(1);
  const [busy, wait] = useState(false),
    [notice, say] = useState(""),
    [error, warn] = useState("");
  const [intent, choose] = useState<Intent | null>(null),
    [sent, step] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const query = useRef<HTMLInputElement>(null);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    wait(true);
    warn("");
    say("");
    try {
      await work();
    } catch (e) {
      warn(message(e));
    } finally {
      wait(false);
    }
  }
  async function load(nextPage = page, nextFilter = filter, text = q) {
    const value = await post<UsersPage>("users", {
      action: "list",
      q: text,
      page: nextPage,
      filter: nextFilter,
    });
    if (!value.items.length && nextPage > 1) return load(1, nextFilter, text);
    set(value);
    select(nextFilter);
    search(text);
    turn(nextPage);
  }
  function manage(action: "suspend" | "resume" | "revoke", user: Member) {
    const detail =
      action === "suspend"
        ? "暂停登录并退出全部设备，保留内容和收藏。"
        : action === "resume"
          ? "恢复登录，用户需重新验证邮箱。"
          : "退出该用户的所有设备。";
    if (
      !confirm(
        (user ? user.email + " · #" + user.id + "\n" : "") +
          detail +
          "确定继续吗？",
      )
    )
      return;
    void run(async () => {
      await post("users", { action, id: user?.id });
      await load();
      say("已更新。");
    });
  }
  function open(next: Intent) {
    warn("");
    say("");
    choose(next);
    step(false);

    dialog.current?.showModal();
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!intent || busy) return;
    const form = new FormData(e.currentTarget);
    const action = { purpose: "bind", id: intent.user.id };
    await run(async () => {
      if (!sent) {
        await post("access/start", {
          action,
          ...(!data.owner
            ? { username: form.get("username"), password: form.get("password") }
            : {}),
        });
        step(true);
        return;
      }
      await post("access/verify", {
        action,
        code: form.get("code"),
        current: form.get("current") || undefined,
      });
      window.location.replace("/admin/login");
    });
  }
  return (
    <div className="admin-page user-desk">
      <header className="studio-head">
        <h1 className="admin-title">用户管理</h1>
        <Link href="/admin/settings/email">
          <Mail size={15} /> 邮件设置
        </Link>
      </header>
      <div className="user-overview">
        <section className="sheet">
          <h2>
            <ShieldCheck /> 唯一管理员
          </h2>
          <strong>
            {data.owner ? data.owner + " · #" + data.ownerId : "初始账号登录"}
          </strong>
          <p>
            {data.owner
              ? "登录后台需验证管理员邮箱。更换管理员需验证双方邮箱。"
              : "从下方选择你已注册的邮箱。验证成功后，原密码和全部后台会话立即失效。"}
          </p>
          {!data.mail && <p role="alert">请先在邮件设置中开启发信。</p>}
        </section>
        <section className="sheet">
          <h2>
            <KeyRound /> MCP 连接
          </h2>
          <p>临时授权、连接权限和密钥撤销已集中到独立面板。</p>
          <div className="user-actions">
            <Link href="/admin/mcp">管理 MCP 连接 →</Link>
          </div>
        </section>
      </div>
      <section className="sheet members">
        <h2>
          <Users /> 已注册用户{" "}
          <small>
            {data.registered} 人 · 暂停 {data.suspended} 人
          </small>
        </h2>
        <form
          className="user-search"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => load(1, filter, query.current?.value.trim() || ""));
          }}
        >
          <input
            ref={query}
            className="admin-input"
            aria-label="搜索用户"
            placeholder="输入 QQ 号、邮箱或用户 ID"
            type="search"
            autoComplete="off"
            maxLength={254}
          />
          <select
            aria-label="用户状态"
            className="admin-input"
            disabled={busy}
            value={filter}
            onChange={(e) =>
              void run(() =>
                load(1, e.target.value, query.current?.value.trim() || ""),
              )
            }
          >
            <option value="all">全部用户</option>
            <option value="active">正常</option>
            <option value="suspended">已暂停</option>
            <option value="owner">管理员</option>
          </select>
          <Button disabled={busy} type="submit">
            <Search size={16} />
            查询
          </Button>
        </form>
        {notice && <p role="status">{notice}</p>}
        {!intent && error && <p role="alert">{error}</p>}
        <fieldset disabled={busy} aria-busy={busy}>
          {data.items.map((user) => (
            <div className="user-line" key={user.id}>
              <div>
                <b>{user.email}</b> <small>#{user.id}</small>
                <p>
                  {user.registered_at
                    ? date(user.registered_at) + " 注册"
                    : "早期用户"}{" "}
                  · {user.locale === "zh" ? "中文" : "English"} ·{" "}
                  {user.subscribed ? "已订阅" : "未订阅"}
                </p>
              </div>
              <span data-active={user.owner}>
                {user.owner ? "管理员" : user.suspended_at ? "已暂停" : "读者"}
              </span>
              {!user.owner && (
                <div className="user-actions">
                  {!user.suspended_at && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!data.mail}
                      onClick={() => open({ purpose: "bind", user })}
                    >
                      {data.owner ? "转交管理员" : "绑定管理员"}
                    </Button>
                  )}
                  {!user.suspended_at && (
                    <button onClick={() => manage("revoke", user)}>
                      退出所有设备
                    </button>
                  )}
                  <button
                    onClick={() =>
                      manage(user.suspended_at ? "resume" : "suspend", user)
                    }
                  >
                    {user.suspended_at ? "恢复登录" : "暂停登录"}
                  </button>
                </div>
              )}
            </div>
          ))}
          {!data.items.length && (
            <p className="studio-empty">
              {data.registered
                ? "未找到匹配账号。"
                : "还没有已验证的读者。请先在前台用自己的邮箱注册。"}
            </p>
          )}
          <Pagination
            page={page}
            total={data.total}
            onChange={(n) => void run(() => load(n))}
          />
        </fieldset>
      </section>
      <dialog
        ref={dialog}
        aria-labelledby="identity-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          choose(null);

          warn("");
        }}
      >
        {intent && (
          <form key={String(sent)} onSubmit={submit}>
            <h2 id="identity-title">
              确认唯一管理员
              <button
                type="button"
                aria-label="关闭"
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                <X size={18} />
              </button>
            </h2>

            <>
              <strong>
                {intent.user.email} · #{intent.user.id}
              </strong>
              <p>
                仅绑定你本人控制的邮箱。确认后旧管理员、全部后台会话与 Agent
                密钥立即失效，需用新邮箱重新登录。
              </p>
            </>
            {!sent && !data.owner && (
              <>
                <label>
                  当前管理账号
                  <input
                    className="admin-input"
                    required
                    name="username"
                    autoComplete="username"
                  />
                </label>
                <label>
                  当前管理密码
                  <input
                    className="admin-input"
                    required
                    type="password"
                    name="password"
                    autoComplete="current-password"
                  />
                </label>
              </>
            )}
            {sent && (
              <>
                <p>请输入 5 分钟内收到的 8 位验证码。</p>
                {data.owner && (
                  <label>
                    原管理员验证码 · {data.owner}
                    <input
                      className="admin-input"
                      inputMode="numeric"
                      name="current"
                      required
                      pattern="[0-9]{8}"
                      maxLength={8}
                    />
                  </label>
                )}
                <label>
                  新管理员验证码
                  <input
                    name="code"
                    autoComplete="one-time-code"
                    className="admin-input"
                    inputMode="numeric"
                    required
                    pattern="[0-9]{8}"
                    maxLength={8}
                  />
                </label>
              </>
            )}
            <Button disabled={busy}>
              {busy ? "处理中…" : sent ? "确认绑定并退出" : "发送验证码"}
            </Button>
            {error && <p role="alert">{error}</p>}
          </form>
        )}
      </dialog>
    </div>
  );
}
