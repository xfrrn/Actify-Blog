"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, CircleHelp, RefreshCw, Settings2, Ship, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  providers,
  type Desk,
  type Preferences,
  type State,
  type Wording,
} from "@/lib/lake-ai/contract";
import { adminApi, jsonBody, message } from "./api";
import { useUnsavedChanges } from "./shell";
import { StoryRepair, StorySteps } from "./story-repair";
import { Scenery } from "./scenery";
import { ImpactButton } from "./impact-button";
import { swapLayout } from "@/components/layout/motion";

type Job = Desk["jobs"][number];
const stateText: Record<State, string> = {
  queued: "排队中",
  working: "生成中",
  review: "待审核",
  live: "已入湖",
  rejected: "已搁置",
  failed: "生成失败",
  budget: "等待预算",
};
const ports: Record<string, string> = {
  study: "藏书林",
  ai: "观星台",
  life: "花信屿",
  indie: "晶石工坊",
  seo: "远灯港",
  startup: "风帆集市",
};
const finish = {
  lens: "沉钟遗迹 · 解读碑文",
  lantern: "雾中信标 · 点灯",
  compass: "月牙浅滩 · 找回沉箱",
};
const materials = { wood: "松枝", herb: "薄荷", ore: "铜矿", berry: "野莓", shell: "彩贝" };
const money = (n: number) =>
  "¥" + Number(n.toFixed(6)).toLocaleString("zh-CN", { maximumFractionDigits: 6 });
type Revision = { id: number; locale: "en" | "zh"; version: number };
const editFields = [
  ["title", "奇遇名称", 55],
  ["npc", "居民姓名", 32],
  ["request", "居民的请求", 280],
  ["ending", "结局", 280],
  ["thread", "后续线索", 140],
] as const satisfies ReadonlyArray<readonly [keyof Wording, string, number]>;
function Preview({ job, edit, blocked }: { job: Job; edit: (r: Revision) => void; blocked: boolean }) {
  const [en, setEn] = useState(false);
  const r = job.result;
  if (!r) return null;
  const w = en ? r.en : r.zh;
  return (
    <div className="tale-preview">
      <div className="lake-row">
        <strong>{w.title}</strong>
        {job.current && job.status === "review" && (
          <Button
            size="sm"
            variant="outline"
            disabled={blocked}
            onClick={() => edit({ id: job.id, locale: en ? "en" : "zh", version: job.version })}
          >
            {en ? "修订英文" : "修订中文"}
          </Button>
        )}
        <button onClick={() => swapLayout("preview", () => setEn(!en))}>{en ? "中文" : "English"}</button>
      </div>
      <ol>
        <li>
          <b>
            {ports[job.zone]} · {w.npc}
          </b>
          <p>{w.request}</p>
        </li>
        <li>
          <b>
            {ports[r.destination]} · {materials[r.material]} × 1 → {w.item}
          </b>
          <p>{w.discovery}</p>
        </li>
        <li>
          <b>{finish[r.tool]}</b>
          <p>{w.question}</p>
          <small>
            ✓ {w.answer}　·　✗ {w.other}
          </small>
          <p>{w.ending}</p>
        </li>
      </ol>
      <p>后续线索 · {w.thread}</p>
      {r.previous && <small>从此前的湖上奇遇延续</small>}
    </div>
  );
}
export function LakeDesk({ initial }: { initial: Desk }) {
  const [data, setData] = useState(initial),
    [draft, setDraft] = useState(initial.settings);
  const [key, setKey] = useState(""),
    [clear, setClear] = useState(false);
  const [busy, setBusy] = useState(false),
    [notice, say] = useState(""),
    [error, warn] = useState("");
  const [form, show] = useState(!initial.version),
    [source, choose] = useState("");
  const { setDirty } = useUnsavedChanges();
  const [revision, edit] = useState<Revision>();
  const [repairId, setRepairId] = useState<number>();
  const dirty = !!(repairId || revision || key || clear || JSON.stringify(draft) !== JSON.stringify(data.settings));
  const pending = data.jobs.some((j) => j.current && (j.status === "working" || j.status === "queued"));
  const gen = useRef(0);
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
  useEffect(() => {
    if (!pending || busy || dirty || !data.settings.enabled) return;
    const ctl = new AbortController();
    const timer = window.setInterval(async () => {
      if (document.hidden) return;
      const stamp = ++gen.current;
      try {
        const next = await adminApi<Desk>("lake?page=" + data.page, { signal: ctl.signal });
        if (!ctl.signal.aborted && stamp === gen.current && next.version === data.version) setData(next);
      } catch {
        if (!ctl.signal.aborted) warn("刷新中断，稍后请手动刷新。");
      }
    }, 5000);
    return () => {
      ctl.abort();
      clearInterval(timer);
    };
  }, [pending, busy, dirty, data.page, data.version, data.settings.enabled]);
  const update = (value: Partial<Preferences>) => {
    setDraft((p) => ({ ...p, ...value }));
    say("");
    warn("");
  };
  const reset = () => {
    setDraft(data.settings);
    setKey("");
    setClear(false);
    warn("");
    show(false);
  };
  async function send(action?: object, info = "", page = data.page) {
    if (busy) return;
    ++gen.current;
    setBusy(true);
    warn("");
    say("");
    let stored = false;
    try {
      if (action) {
        await adminApi("lake", jsonBody(action, "POST"));
        stored = true;
        edit(undefined);
        setRepairId(undefined);
        setKey("");
        setClear(false);
      }
      const next = await adminApi<Desk>("lake?page=" + page);
      setData(next);
      setDraft(next.settings);
      say(info);
      if (action && "settings" in action) show(false);
    } catch (e) {
      warn(stored ? "已保存，但列表刷新失败。请刷新页面核对。" : message(e));
    } finally {
      setBusy(false);
    }
  }
  const p = data.settings,
    changing = draft.provider !== p.provider;
  const sum = data.spent + data.held,
    percent = p.monthly ? Math.min(100, (100 * sum) / p.monthly) : 0;
  const selected = data.sources.find((s) => s.id === source);
  const offline = Boolean(data.localModel);
  function controls(j: Job) {
    const action = (name: string, label: string, strong = false) => {
      const question: Record<string, string> = {
        approve: "将这段剧情公开给所有玩家？",
        withdraw: "从玩家地图暂时撤下这段剧情？原文不受影响。",
        retry: offline ? "重新在这台电脑上生成故事？" : "将替换现有失败稿并重新请求模型，校验失败时最多再纠错两次，均占用预算。确定继续？",
        reject: offline ? "搁置这项任务？" : "搁置这项任务？已发生的模型费用不会退回。",
      };
      return (
        <Button
          key={name}
          type="button"
          size="sm"
          variant={strong ? "default" : "outline"}
          disabled={busy || dirty || (name === "retry" && !p.enabled)}
          onClick={() => {
            if (window.confirm(question[name]))
              void send({ action: name, id: j.id, version: j.version }, "已更新任务。");
          }}
        >
          {label}
        </Button>
      );
    };
    if (!j.current) return null;
    if (j.status === "review")
      return (
        <>
          {action("approve", "审核通过并入湖", true)}
          {action("reject", "搁置")}
        </>
      );
    if (j.status === "live") return action("withdraw", "撤回到审核");
    if (j.status === "working") return null;
    return (
      <>
        {j.status !== "queued" && action("retry", j.status === "budget" ? "重新检查预算" : "重新生成")}
        {["queued", "budget"].includes(j.status) && action("reject", "取消任务")}
      </>
    );
  }
  return (
    <div className="admin-page lake-desk">
      <header className="studio-head">
        <h1 className="admin-title">星落湖</h1>
        <Link href="/admin/lake/bottles">漂流瓶管理</Link>
        <a href="/zh/world" target="_blank" rel="noreferrer">
          进入游戏 <ArrowUpRight size={15} />
        </a>
        <Button variant="outline" disabled={busy || dirty} onClick={() => void send()}>
          <RefreshCw size={14} />
          刷新
        </Button>
      </header>
      {data.local && (
        <p className="tale-info">
          {offline
            ? "本机推理 · 文章只在这台电脑上处理。通过审核后，故事才会出现在本机地图上。"
            : "本机演示 · 兼容服务连接本地模拟模型，费用为测试数据。请勿在演示环境填写真实密钥。"}
        </p>
      )}
      <section className="studio-welcome lake-banner">
        <Scenery lit />
        <div className="lake-row">
          <Ship size={19} />
          <span>星落湖 · 故事工坊</span>
        </div>
        <h2>
          {!p.enabled ? "自动创作已暂停" : p.auto ? "新内容发布后，湖上会有新来信" : "手动选择公开内容"}
        </h2>
        <p>
          {p.enabled
            ? (offline ? "本机模型" : providers[p.provider]) +
              " · " +
              p.model +
              "　/　" +
              (p.review ? "审核后入湖" : "验证通过后自动入湖")
            : "原有地图和主线照常运行。开启后，模型可以为公开文章和作品创作支线。"}
        </p>
        <Button variant="outline" onClick={() => swapLayout("settings", () => show(true))} disabled={form || !!revision}>
          <Settings2 size={15} />
          生成设置
        </Button>
        {offline ? (
          <aside>
            <div className="lake-row">{data.month} 本机推理</div>
            <div>
              <strong>{data.localRequests}</strong> 次请求
            </div>
            <small>使用本机算力，无云端调用费</small>
          </aside>
        ) : (
          <aside>
            <div className="lake-row">
              <span>{data.month} 生成预算</span>
              <span>人民币</span>
            </div>
            <div>
              <strong>{money(sum)}</strong> / {money(p.monthly)}
            </div>
            <progress value={percent} max={100} aria-label="已占预算" />
            <small>
              已计费 {money(data.spent)}　预留 {money(data.held)}
            </small>
          </aside>
        )}
      </section>
      <div role="status" className={error ? "tale-error" : "tale-notice"}>
        {error || notice}
      </div>
      {form && (
        <form
          className="sheet lake-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              draft.enabled &&
              (!p.enabled || changing || (p.review && !draft.review) || (!p.auto && draft.auto)) &&
              !window.confirm(
                (offline
                  ? "允许在本机处理公开内容和前作线索？"
                  : "允许将已公开内容的节选和前作线索发送到所选模型，按服务商实际用量付费？") +
                  (!draft.review ? " 验证通过的新剧情会直接公开。" : ""),
              )
            )
              return;
            void send(
              {
                action: "configure",
                version: data.version,
                settings: draft,
                secret: key.trim() || undefined,
                clear,
              },
              "生成设置已保存。",
            );
          }}
        >
          <fieldset disabled={busy}>
            <div className="lake-row">
              <h2>生成设置</h2>
              <button type="button" aria-label="取消设置" onClick={() => swapLayout("settings", reset)}>
                <X size={18} />
              </button>
            </div>
            <div className="tale-toggles">
              {(
                [
                  ["enabled", "启用模型", "关闭后暂停新请求，已入湖的故事仍可玩。"],
                  ["auto", "发布后自动生成", "含定时发布。校验失败最多自动纠错两次，每次请求单独计费。"],
                  ["review", "先由我审核", "关闭后，校验通过的新故事直接对玩家可见。"],
                ] as const
              ).map(([name, label, note]) => (
                <label key={name}>
                  <input
                    type="checkbox"
                    checked={draft[name]}
                    disabled={offline && name === "review"}
                    onChange={(e) => update({ [name]: e.target.checked })}
                  />
                  <b>{label}</b>
                  <small>{offline && name === "review" ? "本次试用始终保留人工审核。" : note}</small>
                </label>
              ))}
            </div>
            <div className="tale-fields">
              <label>
                模型服务
                <select
                  className="admin-input"
                  disabled={offline}
                  value={draft.provider}
                  onChange={(e) => {
                    setKey("");
                    setClear(false);
                    update({
                      provider: e.target.value as Preferences["provider"],
                      model: "",
                      input: 0,
                      output: 0,
                    });
                  }}
                >
                  {Object.entries(providers).map(([id, name]) => (
                    <option
                      key={id}
                      value={id}
                      disabled={
                        (id === "compatible" && !data.compatible) || (data.local && id !== "compatible")
                      }
                    >
                      {offline && id === "compatible" ? "本机模型" : name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                模型 ID
                <input
                  className="admin-input"
                  required={draft.enabled}
                  placeholder="使用服务商提供的模型名称"
                  readOnly={offline}
                  maxLength={120}
                  value={draft.model}
                  onChange={(e) => update({ model: e.target.value })}
                />
              </label>
              <label>
                创作自由度
                <select
                  className="admin-input"
                  value={draft.creativity}
                  onChange={(e) => update({ creativity: e.target.value as Preferences["creativity"] })}
                >
                  <option value="close">贴近原文</option>
                  <option value="balanced">故事与原文兼顾</option>
                  <option value="wild">奇幻演绎</option>
                </select>
              </label>
              {!offline &&
                (
                  [
                    ["monthly", "月预算（元）"],
                    ["input", "输入单价（元 / 百万 Token）"],
                    ["output", "输出单价（元 / 百万 Token）"],
                  ] as const
                ).map(([name, label]) => (
                  <label key={name}>
                    {label}
                    <input
                      type="number"
                      required={draft.enabled}
                      className="admin-input"
                      min={draft.enabled ? 0.000001 : 0}
                      max="100000"
                      step="any"
                      value={draft[name] || ""}
                      placeholder="0"
                      onChange={(e) => update({ [name]: Number(e.target.value) })}
                    />
                  </label>
                ))}
            </div>
            {!offline && (
              <label className="tale-key">
                API Key
                <input
                  className="admin-input"
                  type="password"
                  autoComplete="new-password"
                  maxLength={512}
                  minLength={8}
                  value={key}
                  disabled={clear || !data.vault || data.local}
                  placeholder={data.hasKey && !changing ? "已加密保存 · 留空保留" : "输入当前服务商密钥"}
                  onChange={(e) => setKey(e.target.value)}
                />
              </label>
            )}
            {data.hasKey && !changing && !data.local && (
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={clear}
                  onChange={(e) => {
                    setClear(e.target.checked);
                    setKey("");
                    if (e.target.checked) update({ enabled: false });
                  }}
                />
                清除已保存的密钥并暂停请求
              </label>
            )}
            {!data.vault && (
              <p className="tale-error">服务器尚未配置 LAKE_AI_MASTER_KEY，暂不能保存密钥。</p>
            )}
            {!offline && (
              <p className="tale-help">
                <CircleHelp size={16} />
                仅支持兼容 Chat Completions
                的文本模型。请填服务商的最高适用单价，切换服务商需重新填密钥。请求前按输入字节数和输出上限预留，超时或未返回用量时保留预留额。每月按北京时间重置，费用为估算值。
              </p>
            )}
            <div className="lake-row">
              <Button type="submit" disabled={!dirty}>
                保存设置
              </Button>
              <Button variant="outline" type="button" onClick={() => swapLayout("settings", reset)}>
                取消
              </Button>
            </div>
          </fieldset>
        </form>
      )}
      <section className="sheet tale-list">
        <div className="lake-row">
          <h2>故事记录 · {data.total}</h2>
          <select
            aria-label="选择已发布内容"
            className="admin-input"
            value={source}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">选择已发布内容</option>
            {data.sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.kind === "posts" ? "文章" : "作品"} · {s.title}
              </option>
            ))}
          </select>
          <ImpactButton input={{kind:"current",id:source}} disabled={busy||!selected}/>
          <Button
            disabled={busy || dirty || !p.enabled || !selected}
            onClick={() => {
              if (
                selected &&
                window.confirm(
                  offline
                    ? "使用本机模型为这篇内容生成故事？"
                    : "使用已保存的模型生成支线？含自动纠错最多请求三次，均占用本月预算。",
                )
              )
                void send(
                  { action: "generate", source: selected.id, version: selected.version },
                  "任务已排队。",
                  1,
                );
            }}
          >
            <Sparkles size={15} />
            生成故事
          </Button>
        </div>
        <p className="story-policy">校验失败时最多自动纠错两次，每次单独核算预算。超时或用量不明时停止重试。手动修订不调用模型。</p>
        {!data.jobs.length && (
          <div className="studio-empty">
            暂无故事。开启模型后发布一篇文章，或选择已有的公开内容生成。
          </div>
        )}
        {data.jobs.map((j) => (
          <details key={j.id} className="tale-job">
            <summary>
              <span data-state={j.current ? j.status : "past"}>
                {!j.current ? "历史版本" : j.status === "failed" && j.repair?.draft ? "待修订" : j.repair?.faults.length && ["queued", "working"].includes(j.status) ? "纠错中" : stateText[j.status]}
              </span>
              <strong>{j.result?.zh.title || j.title}</strong>
              <small>
                {j.result?.zh.npc || ports[j.zone]} · {offline ? "本机" : money(j.cost)}
              </small>
            </summary>
            <div className="tale-details">
              <p>
                原作 · {j.title}　{j.model}
              </p>
              {j.current && <StorySteps job={j} />}
              {j.message && <p className="tale-error">{j.message}</p>}
              {repairId === j.id ? (
                <StoryRepair job={j} ports={ports} materials={materials} busy={busy} error={error}
                  cancel={() => { setRepairId(undefined); warn(""); }}
                  save={(draft) => void send({ action: "repair", id: j.id, version: j.version, draft }, "校验通过，已送审。未调用模型。")} />
              ) : revision?.id === j.id && j.result ? (
                <form
                  className="tale-preview"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const text = Object.fromEntries(new FormData(e.currentTarget));
                    void send({ action: "revise", ...revision, text }, "修订已保存，仍需审核后入湖。");
                  }}
                >
                  <fieldset disabled={busy} className="tale-revision">
                    <div className="lake-row">
                      <strong>{revision.locale === "zh" ? "修订中文" : "修订英文"}</strong>
                      <small>只保存本语言的文字，保留道具和谜题。无需再次调用模型。</small>
                    </div>
                    {editFields.map(([name, label, maxLength]) => (
                      <label key={name}>
                        {label}
                        <textarea
                          className="admin-input"
                          name={name}
                          rows={maxLength <= 55 ? 1 : 3}
                          required
                          maxLength={maxLength}
                          defaultValue={j.result![revision.locale][name]}
                        />
                      </label>
                    ))}
                    {error && <p className="tale-error">{error}</p>}
                    <div className="lake-row">
                      <Button type="submit">保存修订</Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          edit(undefined);
                          warn("");
                        }}
                      >
                        取消修订
                      </Button>
                    </div>
                  </fieldset>
                </form>
              ) : (
                <>
                  <Preview
                    job={j}
                    edit={(r) => {
                      say("");
                      warn("");
                      edit(r);
                    }}
                    blocked={busy || dirty || form}
                  />
                  <div className="lake-row">
                    {j.current && j.repair?.draft && ["failed", "rejected"].includes(j.status) && (
                      <Button size="sm" disabled={busy || dirty || form}
                        onClick={() => { setRepairId(j.id); warn(""); say(""); }}>
                        查看并修订失败稿
                      </Button>
                    )}
                    {controls(j)}
                  </div>
                </>
              )}
            </div>
          </details>
        ))}
        {data.total > 16 && (
          <div className="lake-row">
            <Button
              disabled={dirty || busy || data.page <= 1}
              onClick={() => void send(undefined, "", data.page - 1)}
            >
              上一页
            </Button>
            {data.page} / {Math.ceil(data.total / 16)}
            <Button
              disabled={dirty || busy || data.page * 16 >= data.total}
              onClick={() => void send(undefined, "", data.page + 1)}
            >
              下一页
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
