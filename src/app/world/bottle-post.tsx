"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Feather, Waves, RefreshCw } from "lucide-react";
import type { Lake } from "@/lib/world/open/simulation";
import { onPier } from "@/lib/world/open/geography";
import { count } from "@/lib/world/open/save";
import {
  colors,
  maxHops,
  maxLength,
  seals,
  shores,
  states,
  type Box,
  type Move,
  type Page,
  type Seal,
  type Shore,
  type Slip,
} from "@/lib/drift/contract";
import "./bottle-post.css";
import { EmailSignIn, signOut, watchReader } from "@/components/lake/email-signin";

function LakeStamp({ seal, casting }: { seal: Seal; casting: boolean }) {
  return (
    <svg className="drift-stamp" aria-hidden="true" viewBox="0 0 300 68" shapeRendering="crispEdges">
      <defs>
        <linearGradient id="drift-sky" x2="0" y2="1">
          <stop stopColor="#27274b" />
          <stop offset="1" stopColor="#a56a8c" />
        </linearGradient>
      </defs>
      <path fill="url(#drift-sky)" d="M0 0H300V44H0Z" />
      {Array.from({ length: 39 }, (_, i) => (
        <path
          key={i}
          fill={i % 5 ? "#aaa5d4" : "#ffe1aa"}
          d={`M${(i * 79 + 3) % 298} ${(i * 41 + 7) % 36}h${i % 5 ? 1 : 2}v1h-1Z`}
        />
      ))}
      <path fill="#ffe4aa" d="M233 9h8v2h3v3h2v8h-2v3h-3v2h-8v-2h-3v-3h-2v-8h2v-3h3z" />
      <path fill="#57476c" d="M0 29h48v6h29v-3h13v4h23v3h67v-5h16v-3h16v5h15v4h30v-8h22v-7h21v21H0Z" />
      <path fill="#382f55" d="M0 42h300v26H0z" />
      {Array.from({ length: 69 }, (_, i) => (
        <path
          key={i}
          fill={Math.abs(((i * 67) % 287) - 234) < 13 ? "#e39f87" : i % 4 ? "#524a78" : "#766692"}
          d={`M${(i * 67) % 287} ${44 + ((i * 7) % 23)}h${4 + (i % 11)}v1h-8Z`}
        />
      ))}
      {[0, 300].map((x, i) => (
        <g key={i} transform={`translate(${x} 0) scale(${i ? -1 : 1} 1)`}>
          <path fill="#211f3b" d="M0 39h41v4h19v4h15v3H0z" />
          {[3, 16, 31, 42].map((x, i) => (
            <path
              key={x}
              fill={i === 1 ? "#191931" : "#211f3b"}
              transform={`translate(${x} ${i * 4 + 4})`}
              d="M0 0h3v5h2v5h3v4H5v2h4v5h3v3H7v3h5v4h3v5H-11v-5h3v-4h4v-3h-6v-3h3v-5h4v-2h-3v-4h3V5h3Z"
            />
          ))}
        </g>
      ))}
      <g fill="#16182e">
        <path d="M0 45h91v4H0zM70 44h4v19h-4zM84 43h4v20h-4z" />
        <path fill="#b37360" d="M0 44h91v2H0zM68 41h7v4h-7zM83 41h6v4h-6z" />
        <path fill="#ffce80" d="M69 33h5v7h-5z" />
        <path d="M67 31h9v2h-9z" />
      </g>
      <path fill="#80a8b6" d="M121 51h12v1h-12zM166 51h12v1h-12zM138 54h24v1h-24z" />
      <g className={casting ? "drift-away" : "drift-bob"}>
        <path fill="#201d3b" d="M144 14h12v10h-1v3h4v3h3v16h-3v3h-18v-3h-3V30h3v-3h4v-3h-1z" />
        <path fill="#cb8467" d="M146 15h8v6h-8z" />
        <path fill={colors[seal]} d="M144 21h12v2h-3v6h4v3h3v12h-3v3h-14v-3h-3V32h3v-3h4v-6h-3z" />
        <path fill="#39748a" d="M143 34h14v9h-14z" />
        <path fill="#ffe8b5" d="M144 33h12v9h-12z" />
        <path fill="#c76453" d="M148 36h4v3h-4z" />
        <path fill="#fff4cf" d="M142 32h2v5h-2zM163 20h2v3h3v2h-3v3h-2v-3h-3v-2h3z" />
      </g>
    </svg>
  );
}
const initial: Page = { view: "caught", page: 1 };
const endpoint = "/api/world/bottles";
type Inbox = Box & { account: string | null; marker: string; canSignIn: boolean };
const payload = (data: object, signal: AbortSignal, marker?: string) =>
  fetch(endpoint, {
    method: "POST",
    cache: "no-store",
    headers: { "content-type": "application/json", ...(marker ? { "x-bottle-context": marker } : {}) },
    body: JSON.stringify(data),
    signal,
  });
export type Draft = { body: string; seal: Seal; nonce?: string; marker?: string };
export default function BottlePost({ game: g, draft }: { game: Lake; draft: Draft }) {
  const { t, s, english } = g;
  const locale = english ? "en" : "zh";
  const port: Shore | undefined = s.sailing
    ? "water"
    : !s.room && !g.land.wild && onPier(g.land, s.at)
      ? g.land.zone
      : undefined;
  const [box, setBox] = useState<Inbox>();
  const [access, login] = useState<string>();
  const intent = useRef<string | undefined>(undefined);
  const [form, write] = useState<string>();
  const [text, type] = useState(draft.body);
  const [seal, choose] = useState<Seal>(draft.seal);
  const [notice, say] = useState("");
  const [error, warn] = useState("");
  const [waiting, wait] = useState(true);
  const [confirm, ask] = useState<{ id: string; action: "report" | "withdraw" }>();
  const [highlight, focus] = useState("");
  const [sent, fly] = useState(false);
  const [reload, retry] = useState(0);
  const active = useRef<AbortController | null>(null);
  const latest = useRef<{ key: string; nonce: string } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const sentTab = box?.view === "sent";
  const composing = form === "new";
  const at = box?.page ?? 1;
  const valid = !!text.trim() && [...text.trim()].length <= maxLength;
  const local = (labels: readonly [string, string]) => (english ? labels[1] : labels[0]);
  const here = (k: Shore) => local(shores[k]);
  const time = (s: string) =>
    new Date(s).toLocaleDateString(english ? "en-US" : "zh-CN", { month: "short", day: "numeric" });
  const failed = t("暂时连不上湖畔邮局。请稍后再试。", "Bottle post is offline. Try again later.");
  useEffect(() => {
    const c = new AbortController();
    let stopped = false;
    const timeout = setTimeout(() => c.abort(), 12000);
    const next = intent.current;
    const adopt = next && next !== "new" && next !== "sent" && next !== "account" ? next : undefined;
    payload(
      adopt
        ? { action: "adopt", id: adopt }
        : { action: "box", ...initial, ...(next === "sent" ? { view: "sent" } : {}) },
      c.signal,
    )
      .then(async (res) => {
        if (!res.ok) {
          if (adopt && !stopped) {
            intent.current = undefined;
            warn(
              res.status === 429
                ? t(
                    "已登录，账号暂时不能再捞信了。可稍后回到游客瓶簿重试。",
                    "Signed in. Catch limit reached. Try again later from the guest log.",
                  )
                : t(
                    "已登录，这封信无法转入账号，请刷新瓶簿。",
                    "Signed in. This letter cannot be claimed. Refresh your log.",
                  ),
            );
            return;
          }
          throw Error();
        }
        const page: Inbox = await res.json();
        if (!stopped) {
          intent.current = undefined;
          if (draft.marker !== page.marker) {
            draft.body = "";
            draft.seal = "moon";
            draft.marker = page.marker;
            delete draft.nonce;
            type("");
            choose("moon");
          }
          setBox(page);
          if (next === "new" && page.account) write("new");
          if (adopt && page.items.some((m) => m.id === adopt && !m.replies.length)) write(adopt);
          if (adopt) focus(adopt);
        }
      })
      .catch(() => {
        if (!stopped) warn(failed);
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!stopped) wait(false);
      });
    return () => {
      stopped = true;
      c.abort();
      active.current?.abort();
      clearTimeout(timeout);
    };
  }, [failed, reload, english, draft, t]);
  function reloadInbox(next?: string) {
    intent.current = next;
    active.current?.abort();
    active.current = null;
    latest.current = null;
    login(undefined);
    write(undefined);
    ask(undefined);
    focus("");
    say("");
    warn("");
    setBox(undefined);
    wait(true);
    retry((n) => n + 1);
  }
  useEffect(() => {
    return watchReader(() => reloadInbox());
  }, []);
  async function logout() {
    wait(true);
    try {
      await signOut();
      reloadInbox();
    } catch {
      wait(false);
      warn(failed);
    }
  }
  const top = () => {
    const dialog = root.current?.closest("dialog");
    if (dialog) dialog.scrollTop = 0;
  };
  function nonce(key: string) {
    if (latest.current?.key !== key) latest.current = { key, nonce: crypto.randomUUID() };
    return latest.current.nonce;
  }
  function begin(id?: string) {
    ask(undefined);
    say("");
    warn("");
    focus("");
    fly(false);
    write(id);
    type(id === "new" ? draft.body : "");
    top();
  }
  async function send(data: Move, page: Page = { view: box?.view ?? "caught", page: at }) {
    if (waiting || active.current) return;
    const c = new AbortController();
    active.current = c;
    const timer = setTimeout(() => c.abort(), 12000);
    wait(true);
    warn("");
    say("");
    fly(false);
    try {
      const res = await payload("shore" in data ? data : { ...data, ...page }, c.signal, box?.marker);
      if (c.signal.aborted) return;
      if (res.status === 401) {
        reloadInbox();
        return;
      }
      if (res.status === 422) {
        const rejected = await res.json();
        if (c.signal.aborted) return;
        warn(
          rejected.reason === "contact"
            ? t(
                "请移除网址或联系方式后重试。此次不计次数。",
                "Remove links and contact details and try again. This attempt doesn't count.",
              )
            : t(
                "未通过关键词检查。请调整用词后重试，此次不计次数。",
                "Please rephrase the message and try again. This attempt doesn't count.",
              ),
        );
        return;
      }
      if (!res.ok) {
        warn(
          res.status === 400
            ? t(
                "请写 1–180 字，勿包含链接、账号或联系方式。",
                "Use 1–180 characters without links or contact details.",
              )
            : res.status === 409
              ? t("信件已变化，请刷新瓶簿。", "This note has changed. Refresh the log.")
              : res.status === 429
                ? t("操作次数已达上限，稍后再试。", "Limit reached. Please try later.")
                : failed,
        );
        return;
      }
      const updated: Inbox = await res.json();
      if (c.signal.aborted) return;
      latest.current = null;
      setBox(updated);
      begin();
      focus(updated.landed ?? "");
      if (data.action === "cast") {
        draft.body = "";
        delete draft.nonce;
        fly(true);
        say(
          t(
            "瓶子已随水漂走。收到回信后，可以在「我投的」查看。",
            "Your bottle is afloat. Check Sent for replies.",
          ),
        );
      } else if (data.action === "pick") {
        if (updated.landed) {
          count(s.stats, "saw.bottle");
          count(s.stats, "travelerBottles");
          const found = updated.items.find((m) => m.id === updated.landed);
          const key = found && "bottle." + found.seal;
          if (found && key && !s.flags[key]) {
            s.flags[key] = 1;
            say(
              t(
                "捞到一封来信。小屋栈桥亮起一盏" + local(seals[found.seal]) + "灯。",
                "A letter! A " +
                  local(seals[found.seal]).toLowerCase() +
                  " lantern now glows on your home pier.",
              ),
            );
          } else say(t("捞到一封来信，已收进瓶簿。", "A note for you. Saved in your log."));
        } else
          say(t("这片水面暂时没有新信。这次不扣次数。", "No new letters yet. You keep this turn."));
      } else if (data.action === "reply")
        say(t("回信已送达投瓶人的瓶簿。", "Your reply has reached the sender’s log."));
      else if (data.action === "withdraw")
        say(t("已撤回，信件正文已清除。", "Withdrawn. The text has been erased."));
      else if (data.action === "report")
        say(t("已送交复核，信件已暂时隐藏。", "Reported. This note is now hidden pending review."));
    } catch {
      if (root.current && active.current === c)
        warn(
          t(
            "还没收到确认。可重试同一操作，或重新打开瓶簿核对。",
            "No confirmation. Retry this action or reopen the log to check.",
          ),
        );
    } finally {
      clearTimeout(timer);
      if (active.current === c) {
        active.current = null;
        wait(false);
      }
    }
  }
  function submit() {
    if (!valid || !form) return;
    if (composing && port) {
      draft.nonce ??= crypto.randomUUID();
      void send({ action: "cast", body: text, shore: port, locale, seal, nonce: draft.nonce });
    } else if (!composing)
      void send({ action: "reply", body: text, id: form, nonce: nonce(form + text), locale });
  }
  function control(m: Slip, mine: boolean, root = false) {
    const action = mine ? "withdraw" : "report";
    if (m.status === "withdrawn" || (!mine && (m.status !== "live" || m.reported))) return null;
    if (confirm?.id !== m.id)
      return (
        <button type="button" className="drift-link" onClick={() => ask({ id: m.id, action })}>
          {mine ? t("撤回", "Withdraw") : t("举报", "Report")}
        </button>
      );
    return (
      <div className="drift-confirm">
        <span>
          {mine
            ? root
              ? t(
                  "撤回后将清除原信和全部回信，无法恢复。",
                  "Permanently erase this note and all replies?",
                )
              : t("撤回后不能再次回信。", "Withdraw this reply? You cannot write another.")
            : t("暂时隐藏并交给站长复核？", "Hide this message and send it for review?")}
        </span>
        <button onClick={() => ask(undefined)}>{t("取消", "Cancel")}</button>
        <button onClick={() => void send(confirm)}>
          {mine ? t("确认撤回", "Withdraw now") : t("确认举报", "Report now")}
        </button>
      </div>
    );
  }
  const parent = box?.items.find((e) => e.id === form);
  const page = (view: Page["view"], n = 1) => void send({ action: "box" }, { view, page: n });
  const draftName = draft.body ? t("续写纸条", "Continue draft") : t("写信投瓶", "Write a note");

  return (
    <div className="drift" ref={root} aria-busy={waiting}>
      <LakeStamp
        seal={
          composing
            ? seal
            : (parent?.seal ?? box?.items.find((x) => x.id === highlight)?.seal ?? "moon")
        }
        casting={sent}
      />
      {!box && (
        <div role="status">
          {waiting ? t("翻开瓶簿…", "Opening log…") : error}
          {!waiting && (
            <button
              onClick={() => {
                warn("");
                wait(true);
                retry((n) => n + 1);
              }}
            >
              {t("重试", "Retry")}
            </button>
          )}
        </div>
      )}
      {box && access && (
        <div className="drift-login">
          {box.canSignIn && access !== "account" && access !== "new" && access !== "sent" && (
            <small>
              {t(
                "登录后，这一封游客捞到的信将转入你的账号，接着可以写回信。",
                "Signing in moves just this guest letter into your account to reply.",
              )}
            </small>
          )}
          {box.canSignIn ? (
            <EmailSignIn cn={!english} done={() => reloadInbox(access)} />
          ) : (
            <p role="status">
              {t(
                "暂未开放邮箱登录。你仍然可以捞一封旅人的来信。",
                "Email sign-in is unavailable. You can still fish for letters.",
              )}
            </p>
          )}
          <button className="drift-link" onClick={() => login(undefined)}>
            {t("返回瓶簿", "Back to log")}
          </button>
        </div>
      )}
      {box && !access && (
        <fieldset disabled={waiting}>
          {form ? (
            <div className="drift-write">
              <div className="drift-row">
                <strong>
                  {composing
                    ? t("写给下一位旅人", "To the next traveler")
                    : t("给投瓶人回信", "Reply to the sender")}
                </strong>
                <button className="drift-link" onClick={() => begin()}>
                  {composing ? t("暂存并返回", "Keep draft") : t("取消回信", "Cancel")}
                </button>
              </div>
              {parent && <blockquote dir="auto">{parent.body}</blockquote>}
              <textarea
                autoFocus
                rows={5}
                maxLength={maxLength * 2}
                aria-label={t("纸条内容", "Note")}
                value={text}
                placeholder={t(
                  "想象有个人正独自划船经过这里，你想对他说什么？",
                  "What would you tell someone sailing here alone?",
                )}
                onChange={(e) => {
                  const next = e.target.value;
                  if (error) warn("");
                  type(next);
                  if (composing) {
                    draft.body = next;
                    delete draft.nonce;
                  }
                }}
              />
              <div className="drift-row">
                {composing ? (
                  <div className="drift-seals" role="group" aria-label={t("瓶塞印记", "Bottle seal")}>
                    {(Object.keys(seals) as Seal[]).map((k) => (
                      <button
                        key={k}
                        aria-pressed={seal === k}
                        onClick={() => {
                          draft.seal = k;
                          choose(k);
                          delete draft.nonce;
                        }}
                      >
                        <i style={{ backgroundColor: colors[k] }} />
                        {local(seals[k])}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span>{t("只能回信一次", "One reply only")}</span>
                )}
                <small>
                  {[...text.trim()].length} / {maxLength}
                </small>
              </div>
              <small>
                {composing
                  ? t(
                      "通过关键词检查后立即放漂，最多 5 位旅人能读到。草稿仅保留到离开游戏。",
                      "After a keyword check, your bottle goes straight to the lake for up to five travelers. Drafts last until you leave.",
                    )
                  : t(
                      "通过关键词检查后立即送达，其他旅人看不到回信。站长可在后台处理举报。",
                      "Replies are delivered after a keyword check. Other travelers cannot read them. Moderators can review reports.",
                    )}{" "}
                {t(
                  "请勿填写个人信息、联系方式或链接。",
                  "No personal details, contact information or links.",
                )}
              </small>
              {composing && (
                <small>
                  {t(
                    "信件归属当前账号，其他旅人看不到你的邮箱。回信会送回「我投的」。",
                    "Other travelers never see your email address. Replies arrive in Sent.",
                  )}
                </small>
              )}
              {composing && !port ? (
                <button className="drift-primary" onClick={() => begin()}>
                  {t("收好纸条，去栈桥投瓶", "Keep draft and head to a pier")}
                </button>
              ) : (
                <button
                  className="drift-primary"
                  disabled={!valid || (composing && !box.casts)}
                  onClick={submit}
                >
                  {waiting
                    ? t("寄送中…", "Sending…")
                    : composing
                      ? t("封瓶放漂", "Cast bottle")
                      : t("寄出回信", "Send reply")}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="drift-row drift-head">
                <strong>{port ? here(port) : t("随身瓶簿", "Your log")}</strong>
                <small>
                  {box.account && (
                    <>
                      {t("24 小时内还可投 ", "Left in 24h · Cast ")}
                      {box.casts}
                    </>
                  )}
                  {box.account ? t(" · 捞 ", " · Catch ") : t("24 小时内还可捞 ", "Catches left · ")}
                  {box.picks}
                </small>
              </div>
              <div className="drift-row drift-account">
                <small>
                  {box.account ||
                    t(
                      "游客可捞信，登录后可投瓶、收发回信。",
                      "Guests can fish for letters. Sign in to send and reply.",
                    )}
                </small>
                {box.account ? (
                  <button className="drift-link" onClick={() => void logout()}>
                    {t("退出登录", "Sign out")}
                  </button>
                ) : (
                  <button className="drift-link" onClick={() => login("account")}>
                    {t("登录 / 注册", "Sign in / Register")}
                  </button>
                )}
              </div>
              {!port && (
                <small>
                  {t(
                    "去栈桥左侧找青色瓶子，或在船上打开旅志。现在也可以先写好纸条。",
                    "Visit the teal bottle at a pier or open the journal aboard. You can draft a note here.",
                  )}
                </small>
              )}
              <div className="drift-lamps">
                {(Object.keys(seals) as Seal[]).map((k) => (
                  <i
                    key={k}
                    title={local(seals[k])}
                    style={
                      s.flags["bottle." + k]
                        ? { backgroundColor: colors[k], boxShadow: "0 0 8px " + colors[k] }
                        : undefined
                    }
                  />
                ))}
                <small>
                  {t(
                    "每捞到一种新印记，小屋栈桥就亮一盏灯。",
                    "Each new seal lights a lantern at your home pier.",
                  )}
                </small>
              </div>
              <div className="drift-actions">
                <button
                  className="drift-primary"
                  disabled={!port || !box.picks}
                  onClick={() =>
                    port && void send({ action: "pick", shore: port, locale, nonce: nonce("pick") })
                  }
                >
                  <Waves size={17} />
                  {t("捞一只", "Fish one out")}
                </button>
                <button
                  onClick={() => (box.account ? begin("new") : login("new"))}
                  disabled={!box.casts && !draft.body}
                >
                  <Feather size={16} />
                  {draftName}
                </button>
              </div>
              <div className="drift-nav">
                <button aria-pressed={!sentTab} onClick={() => page("caught")}>
                  {t("我捞到的", "Found")}
                </button>
                <button
                  aria-pressed={sentTab}
                  onClick={() => (box.account ? page("sent") : login("sent"))}
                >
                  {t("我投的", "Sent")}
                  {box.answers > 0 && (
                    <span>
                      {" "}
                      · {box.answers}
                      {t(" 封回信", box.answers === 1 ? " reply" : " replies")}
                    </span>
                  )}
                </button>
                <button aria-label={t("刷新瓶簿", "Refresh log")} onClick={() => page(box.view, at)}>
                  <RefreshCw size={15} />
                </button>
              </div>
              {notice && <div role="status">{notice}</div>}
              {waiting && (
                <small role="status">{t("正在查看水上的来信…", "Checking the water…")}</small>
              )}
              {!box.items.length && !notice && !waiting && (
                <div className="drift-empty">
                  {at > 1
                    ? t("本页已空，请回到上一页。", "Nothing left here. Go back a page.")
                    : sentTab
                      ? t(
                          "寄出的瓶子会在这里留下航迹与回信。",
                          "Your bottles and their replies will appear here.",
                        )
                      : t(
                          "还没捞到信。这里会收好你读过的纸条。",
                          "The notes you find will appear here.",
                        )}
                </div>
              )}
              {box.items.map((m) => (
                <article key={m.id} className={m.id === highlight ? "drift-fresh" : ""}>
                  <div className="drift-row">
                    <strong>
                      <i style={{ backgroundColor: colors[m.seal] }} />
                      {local(seals[m.seal])} · {here(m.shore)}
                    </strong>
                    <small>{time(m.at)}</small>
                  </div>
                  {!!m.body && <blockquote dir="auto">{m.body}</blockquote>}
                  <small>
                    {sentTab || m.status !== "live"
                      ? m.status === "live"
                        ? m.journey.length >= maxHops
                          ? t("旅程结束", "Journey complete")
                          : t("漂流中", "Adrift")
                        : local(states[m.status])
                      : t("来自另一位旅人", "From a fellow traveler")}
                    {m.journey.length > 0 && " · " + m.journey.map(here).join(" → ")}
                  </small>
                  <div className="drift-tools">
                    {!sentTab && m.status === "live" && !m.replies.length && (
                      <button onClick={() => (box.account ? begin(m.id) : login(m.id))}>
                        {box.account ? t("写回信", "Reply") : t("登录后回信", "Sign in to reply")}
                      </button>
                    )}
                    {control(m, sentTab, true)}
                  </div>
                  {m.replies.map((r) => (
                    <section key={r.id}>
                      <small>
                        {sentTab
                          ? here(r.shore) + t("的回信", " · Reply")
                          : t("我的回信", "My reply") + " · " + local(states[r.status])}{" "}
                        · {time(r.at)}
                      </small>
                      {r.body && <blockquote dir="auto">{r.body}</blockquote>}
                      {control(r, !sentTab)}
                    </section>
                  ))}
                </article>
              ))}
              {(at > 1 || box.more) && (
                <div className="drift-row">
                  <button disabled={at <= 1} onClick={() => page(box.view, at - 1)}>
                    <ChevronLeft size={14} />
                    {t("上一页", "Back")}
                  </button>
                  <small>{at}</small>
                  <button disabled={!box.more} onClick={() => page(box.view, at + 1)}>
                    {t("下一页", "More")}
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </>
          )}
          {error && <div role="alert">{error}</div>}
        </fieldset>
      )}
    </div>
  );
}
