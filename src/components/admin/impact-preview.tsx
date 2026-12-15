"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, HandCoins, Link2, Sparkles, X } from "lucide-react";
import type { Impact } from "@/lib/world/impact";
import { regions, rng } from "@/lib/world/engine";
import { hall, landmark } from "@/app/world/settlement-art";
import { rect, oval, cream, ray, props, walker } from "@/app/world/sprites";
import { adminApi, jsonBody, message } from "./api";
import type { PreviewInput } from "./impact-button";
import { afterDialogClose } from "@/components/layout/motion";

type Shore = NonNullable<Impact["end"]>;
function Panorama({ data: d }: { data: Shore }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g) return;
    const r = rng(d.style),
      color = regions[d.zone].color,
      prop = props();
    const sky = g.createLinearGradient(0, 0, 0, 82);
    sky.addColorStop(0, "#171a3e");
    sky.addColorStop(0.64, "#654979");
    sky.addColorStop(1, "#e39177");
    rect(g, 0, 0, 360, 110, sky);
    for (let j = 0; j < 83; j++) rect(g, r() * 360, r() * 55, 1, 1, j % 3 ? cream : "#c7b4d0");
    ray(g, 70, 36, 45, "#ffc684");
    oval(g, 70, 36, 14, 14, cream);
    for (let x = 0; x < 360; x += 2) {
      const h = 15 + 10 * Math.sin(x / 22) + 7 * Math.cos(x / 17) + r() * 5;
      rect(g, x, 78 - h, 2, h + 2, "#382e5b");
    }
    rect(g, 0, 79, 360, 31, "#263758");
    for (let i = 0; i < 70; i++) rect(g, r() * 360, 80 + r() * 30, 2 + r() * 7, 1, "#54668e");
    for (let j = 0; j < 14; j++) rect(g, 65 + r() * 10, 80 + j * 2, r() * 14, 1, "#e8ad86");
    oval(g, 192, 91, 128, 11, "#151f39");
    oval(g, 192, 86, 125, 10, "#654f59");
    oval(g, 192, 83, 125, 10, "#446055");
    g.save();
    g.scale(0.65, 0.65);
    for (const x of [128, 151, 181, 396, 433, 458]) prop(g, "pine", x, 125, d.style + x, 1);
    prop(g, d.zone, 273, 128, d.style, 1, true);
    g.restore();
    if (d.hall) hall(g, 120, 85, d.hall, color, 0);
    walker(g, 209, 88, 1.5, 0, color);
    g.save();
    g.translate(242, 89);
    g.scale(1.6, 1.6);
    landmark(g, d.store, 1, 0, false, false, !!d.yield);
    g.restore();
    ray(g, 242, 44, 14, color);
    rect(g, 240, 39, 5, 5, cream);
    rect(g, 241, 44, 3, 2, cream);
    rect(g, 242, 46, 1, 2, cream);
  }, [d]);
  return (
    <canvas
      ref={ref}
      width={360}
      height={110}
      aria-label={d.island + " · " + d.label + "示意图"}
      role="img"
    />
  );
}
function Report({ data }: { data: Impact }) {
  const { start, end: d, changes, connections, story, notes, prior } = data,
    current = data.mode === "current";
  return (
    <>
      {d && <Panorama data={d} />}
      <div className="impact-details">
        <div className="impact-eyebrow">
          {current ? "已发布内容" : "发布后预计"} · {d ? d.island + " / " + d.label : "地图上不可见"}
        </div>
        <h3>{d?.title ?? (start ? "原地标将从地图移除" : "不会新增地标")}</h3>
        {!d && <p>当前没有可展示的公开版本。请检查「从博客隐藏」和文章分类的显示设置。</p>}
        {notes.map((n) => (
          <p key={n} className="impact-warn">
            {n}
          </p>
        ))}
        {!current && (start || d) && (
          <div className="impact-diff">
            {[start, d].map((v, i) => (
              <div key={i}>
                <small>{i ? "发布后" : "现在"}</small>
                <strong>{v ? v.island + " · " + v.label : "无地标"}</strong>
                {v && (
                  <span>
                    {v.phase} · 第 {v.position} 位{v.series ? " · " + v.series.stage : ""}
                  </span>
                )}
                {i === 0 && <ArrowRight size={17} />}
              </div>
            ))}
          </div>
        )}
        {d && (
          <>
            <section>
              <h4>
                <BookOpen /> {d.person}的
                {d.series ? "书架" : d.store.kind === "project" ? "工坊" : "来信"}
              </h4>
              {current && (
                <p>
                  {d.island} · {d.phase} · 第 {d.position} 位
                </p>
              )}
              {d.district && <p>同时收录于「{d.district}」分馆。</p>}
              {d.favor && <blockquote>“{d.favor.request}”</blockquote>}
              {changes.map((c) => (
                <p key={c}>{c}</p>
              ))}
              {d.series && (
                <p>
                  《{d.series.name}》在本区共 {d.series.size} 卷，已解锁{d.series.stage}。
                  {d.series.next
                    ? "第 " + d.series.next + " 卷将解锁" + d.series.nextStage + "。"
                    : "灯会期间每日出品翻倍。"}
                </p>
              )}
            </section>
            <section>
              <h4>
                <HandCoins /> 玩家能做什么
              </h4>
              <p>
                首次查看可得 {d.reward}。
                {d.favor && "给" + d.person + "送去" + d.favor.need + " × 1，可得铜币 × 2 和好感 +1。"}
              </p>
              {d.yield && <p>每个湖日可在工坊领取 {d.yield} × 1。</p>}
              {d.series?.supply && (
                <p>
                  本区系列每个湖日共享 {d.series.supply}，可在{d.series.onsite ? "楼旁的铺子或" : ""}
                  任一卷领取。
                </p>
              )}
            </section>
            {connections.length > 0 && (
              <section>
                <h4>
                  <Link2 /> 两岛之间 · {data.count} 条联系
                </h4>
                <p>从两边任一地标接下口信，亲自送到对方的地标。首次送达后两家挂起蓝旗。</p>
                {connections.map((link, i) => (
                  <div className="impact-route" key={i}>
                    <div>
                      <strong>
                        {d.person} → {link.name} · {link.island}
                      </strong>
                      <p>{link.title}</p>
                    </div>
                    <small>
                      {link.new ? "新增 · " : ""}
                      {link.why}
                    </small>
                  </div>
                ))}
                {data.count > connections.length && (
                  <p>另有 {data.count - connections.length} 条联系，游戏内可查看全部。</p>
                )}
              </section>
            )}
          </>
        )}
        {!d && changes.map((c) => <p key={c}>{c}</p>)}
        <section>
          <h4>
            <Sparkles /> 湖上奇遇
          </h4>
          <p>{story}</p>
          {prior.length > 0 && <p>可能延续的同系列故事（生成时再确定） · {prior.join("、")}</p>}
        </section>
        <small>
          仅按当前公开目录试算。预览不会发布、生成或扣费。
          {!current && "其他内容先发布时，位置和关系可能变化。"}
        </small>
      </div>
    </>
  );
}

export default function Preview({ input, close }: { input: PreviewInput; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, load] = useState(input),
    [data, set] = useState<Impact>(),
    [error, warn] = useState("");
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      warn("预览超时，请重试。");
    }, 20000);
    adminApi<Impact>("lake/impact", { ...jsonBody(query, "POST"), signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) set(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) warn(message(e));
      })
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  return (
    <dialog
      className="lake-impact"
      ref={ref}
      onClose={(event) => afterDialogClose(event.currentTarget, close)}
      aria-label="世界影响预览"
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close();
      }}
    >
      <div className="impact-inner">
        <header>
          <h2>世界影响预览</h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label="关闭世界影响预览">
            <X size={18} />
          </button>
        </header>
        {error ? (
          <div className="impact-details" role="alert">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => {
                warn("");
                load({ ...input });
              }}
            >
              重新预览
            </button>
          </div>
        ) : data ? (
          <Report data={data} />
        ) : (
          <p role="status" className="impact-details">
            正在核对地图和公开版本…
          </p>
        )}
      </div>
    </dialog>
  );
}
