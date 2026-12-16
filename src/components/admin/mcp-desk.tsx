"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Plug, Plus, RefreshCw, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Connections } from "@/lib/mcp-access";
import { adminApi, jsonBody, message } from "./api";

const levels = { read: "只读", drafts: "草稿与上传", manage: "内容管理" };
const descriptions = {
  read: "可读文章草稿、作品、素材、站点设置及漂流瓶审核信息。",
  drafts:
    "包含只读权限，可保存草稿、创建作品和上传公开素材。编辑预约稿可能使预约失效。",
  manage:
    "包含草稿权限，还能发布、撤回、预约、删除未引用素材、改站点设置及管理漂流瓶。仅授予可信设备。",
};
const times = [
  [15, "15 分钟"],
  [60, "1 小时"],
  [1440, "24 小时"],
  [10080, "7 天"],
  [129600, "90 天"],
] as const;
type Scope = keyof typeof levels;
type Action = {
  purpose: "agent";
  label: string;
  scope: Scope;
  minutes: number;
};
type Setup = { id: string; scope: Scope; label: string; grant?: string };
const stamp = (ms: number) =>
  new Date(ms + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ");
const post = <T,>(path: string, data: unknown) =>
  adminApi<T>(path, jsonBody(data, "POST"));

function Instructions({ setup }: { setup: Setup }) {
  const [format, setFormat] = useState("Codex");
  const [path, setPath] = useState("C:/code/SEO/Websites/Actify-Blog");
  const [notice, tell] = useState("");
  const id = setup.id.replaceAll("-", "");
  const variable = "ACTIFY_MCP_" + id.toUpperCase();
  const name = "actify-" + id.slice(0, 8);
  const script =
    path.trim().replaceAll("\\", "/").replace(/\/+$/, "") +
    "/scripts/connect-mcp.mjs";
  const args = ["--use-system-ca", script, id, setup.scope];
  const config =
    format === "Codex"
      ? [
          "[mcp_servers." + name + "]",
          'command = "node"',
          "args = " + JSON.stringify(args),
          "env_vars = " + JSON.stringify([variable]),
        ].join("\n")
      : JSON.stringify(
          { mcpServers: { [name]: { command: "node", args } } },
          null,
          2,
        );
  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      tell(what + "已复制。");
    } catch {
      tell("请选中对应文本手动复制。");
    }
  }
  return (
    <>
      <p>
        {setup.label} · {levels[setup.scope]} · 本机 stdio
      </p>
      {setup.grant ? (
        <div className="mcp-key">
          <strong>密钥仅本次可见，关闭后无法找回</strong>
          <input
            aria-label="本次密钥"
            className="admin-input"
            readOnly
            autoComplete="off"
            value={setup.grant}
            onFocus={(e) => e.target.select()}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => copy(setup.grant!, "密钥")}
          >
            复制密钥
          </Button>
        </div>
      ) : (
        <p>密钥无法回显。遗失时请撤销此连接并重新创建。</p>
      )}
      <p>
        1.
        在可信电脑为客户端进程设置下方环境变量，值填密钥。请勿把密钥写进配置、命令行或聊天。
      </p>
      <code>{variable}</code>
      <button className="mcp-link" onClick={() => copy(variable, "变量名")}>
        复制变量名
      </button>
      <p>
        2. 本机需已安装 Node.js 24
        和博客依赖。确认仓库路径，再将配置合并到客户端。通用客户端需支持传递上方环境变量。
      </p>
      <label>
        本机博客目录
        <input
          className="admin-input"
          value={path}
          onChange={(e) => setPath(e.target.value)}
        />
      </label>
      <label>
        配置格式
        <select
          className="admin-input"
          value={format}
          onChange={(e) => setFormat(e.target.value)}
        >
          <option>Codex</option>
          <option>通用 JSON</option>
        </select>
      </label>
      <pre>{config}</pre>
      <Button
        variant="outline"
        disabled={!path.trim()}
        onClick={() => copy(config, "配置")}
      >
        复制配置
      </Button>
      <p>
        3. 重连后调用 status 核对
        actify.cc、权限和有效期。请勿将工作室网址当作远程 MCP 地址。
      </p>
      <span role="status">{notice}</span>
    </>
  );
}

export function McpDesk({ initial }: { initial: Connections }) {
  const [data, setData] = useState(initial);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [scope, setScope] = useState<Scope>("read");
  const [pending, setPending] = useState<Action | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [now, tick] = useState(initial.now);
  useEffect(() => {
    const base = Date.now();
    tick(data.now);
    const timer = setInterval(() => tick(data.now + Date.now() - base), 10000);
    return () => clearInterval(timer);
  }, [data]);
  const active = data.items.filter((item) => item.expires > now);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(message(e));
    } finally {
      wait(false);
    }
  }
  async function load(
    action: "list" | "revoke" | "disconnect" = "list",
    id?: string,
  ) {
    setData(await post<Connections>("mcp", { action, id }));
  }
  function open(info: Setup | null) {
    setScope("read");
    setPending(null);
    setSetup(info);
    warn("");
    dialog.current?.showModal();
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      if (!pending) {
        const action: Action = {
          purpose: "agent",
          label: String(form.get("label")).trim(),
          scope,
          minutes: Number(form.get("minutes")),
        };
        await post("access/start", { action });
        setPending(action);
      } else {
        const result = await post<{ grant: string; id: string }>(
          "access/verify",
          { action: pending, code: form.get("code") },
        );
        setSetup({ ...pending, ...result });
        await load();
      }
    });
  }
  return (
    <div className="admin-page mcp-desk">
      <header className="studio-head">
        <h1 className="admin-title">MCP 连接</h1>
        <Button
          disabled={busy || !data.bound || !data.mail || active.length >= 12}
          onClick={() => open(null)}
        >
          <Plus size={16} />
          新建连接
        </Button>
      </header>
      <section className="sheet mcp-intro">
        <ShieldCheck size={24} />
        <div>
          <h2>每台设备单独授权</h2>
          <p>
            默认只读 1
            小时。到期自动失效，可提前撤销。所有连接都无法管理用户、邮箱或管理员身份。
          </p>
          {!data.bound ? (
            <p>
              请先在<Link href="/admin/users">用户管理</Link>
              绑定邮箱。初始账号建立的旧连接会在绑定时退出。
            </p>
          ) : !data.mail ? (
            <Link href="/admin/settings/email">请先检查发信配置</Link>
          ) : null}
        </div>
      </section>
      <section className="sheet">
        <div className="mcp-row">
          <h2>有效授权 · {active.length} / 12</h2>
          <button
            className="mcp-link"
            disabled={busy}
            onClick={() => run(() => load())}
          >
            <RefreshCw size={14} />
            刷新
          </button>
          {active.length > 0 && (
            <button
              className="mcp-danger"
              disabled={busy}
              onClick={() => {
                if (confirm("撤销所有 MCP 密钥？全部客户端将失去访问权限。"))
                  void run(() => load("disconnect"));
              }}
            >
              全部撤销
            </button>
          )}
        </div>
        <p>北京时间 · 最近使用时间按分钟记录，授权有效不代表客户端在线。</p>
        {!active.length && (
          <div className="mcp-empty">
            <Plug size={28} />
            <strong>暂无有效密钥</strong>
            <p>为临时任务或常用设备新建连接。已有授权互不影响。</p>
          </div>
        )}
        {active.map((item) => (
          <article key={item.id}>
            <div>
              <h3>{item.label}</h3>
              <p>
                {levels[item.scope]} · {item.id.slice(0, 8)}
              </p>
            </div>
            <div>
              <small>最近使用</small>
              <p>{item.last ? stamp(item.last) : "尚未使用"}</p>
            </div>
            <div>
              <small>到期时间</small>
              <p>{stamp(item.expires)}</p>
            </div>
            <div className="mcp-row">
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => open(item)}
              >
                查看配置
              </Button>
              <button
                className="mcp-danger"
                disabled={busy}
                onClick={() => {
                  if (confirm("撤销「" + item.label + "」的访问权限？"))
                    void run(() => load("revoke", item.id));
                }}
              >
                撤销
              </button>
            </div>
          </article>
        ))}
      </section>
      {error && <p role="alert">{error}</p>}
      <dialog
        ref={dialog}
        aria-labelledby="mcp-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          setSetup(null);
          setPending(null);
          warn("");
        }}
      >
        <div className="mcp-row">
          <h2 id="mcp-title">
            {setup ? "连接配置" : pending ? "验证管理员邮箱" : "新建 MCP 连接"}
          </h2>
          <button
            disabled={busy}
            aria-label="关闭"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {setup ? (
          <Instructions setup={setup} />
        ) : (
          <form onSubmit={submit} key={String(!!pending)}>
            {pending ? (
              <>
                <strong>
                  {pending.label} · {levels[pending.scope]} ·{" "}
                  {times.find((t) => t[0] === pending.minutes)?.[1]}
                </strong>
                <label>
                  管理员验证码
                  <input
                    className="admin-input"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    name="code"
                    required
                    pattern="[0-9]{8}"
                    maxLength={8}
                    placeholder="5 分钟内输入 8 位验证码"
                  />
                </label>
              </>
            ) : (
              <>
                <label>
                  连接名称
                  <input
                    className="admin-input"
                    name="label"
                    required
                    pattern=".*\S.*"
                    maxLength={48}
                    placeholder="例如 临时笔记本"
                  />
                </label>
                <label>
                  访问权限
                  <select
                    className="admin-input"
                    value={scope}
                    onChange={(e) => setScope(e.target.value as Scope)}
                  >
                    {Object.entries(levels).map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <p>{descriptions[scope]}</p>
                <label>
                  有效期
                  <select
                    className="admin-input"
                    name="minutes"
                    defaultValue={60}
                  >
                    {times.map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <Button disabled={busy}>
              {busy ? "处理中…" : pending ? "确认创建" : "发送验证码"}
            </Button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </div>
  );
}
